"""Keep the simulated camera aimed at the target with a level horizon."""

from math import asin, atan2, cos, expm1, hypot, pi, remainder, sin

if __package__:
    from .sim_runtime import GIMBAL_COMMAND, VEHICLE, WORLD
else:
    from sim_runtime import GIMBAL_COMMAND, VEHICLE, WORLD


AIM_INTERVAL = 1 / 30
HOLD_BEARING_DISTANCE = 4.0
RELEASE_BEARING_DISTANCE = 7.0
MOUNT_YAW = 3.14
OPTICAL_YAW = 3.14


def _clamp(value, lower, upper):
    return max(lower, min(upper, value))


def _body_vector(vector, rotation):
    # Rotate a world direction into the aircraft frame using the inverse quaternion.
    u, v, w = -rotation.x, -rotation.y, -rotation.z
    x, y, z = vector
    a, b, c = 2 * (v*z - w*y), 2 * (w*x - u*z), 2 * (u*y - v*x)
    return (x + rotation.w*a + v*c - w*b,
            y + rotation.w*b + w*a - u*c,
            z + rotation.w*c + u*b - v*a)


def _joint_angles(bearing, elevation, rotation):
    east, north = cos(bearing), sin(bearing)
    level, vertical = cos(elevation), sin(elevation)
    forward = _body_vector((east * level, north * level, vertical), rotation)
    left = _body_vector((-north, east, 0), rotation)
    up = _body_vector((-east * vertical, -north * vertical, level), rotation)

    # The SDF rotates about -Z, -X, +Y between the fixed mount and optical yaw.
    # Remove both fixed rotations before extracting the joint angles in Z-X-Y order.
    optical_sine, optical_cosine = sin(OPTICAL_YAW), cos(OPTICAL_YAW)
    left_x, left_y, left_z = (optical_sine*f + optical_cosine*l for f, l in zip(forward, left))
    mount_sine, mount_cosine = sin(MOUNT_YAW), cos(MOUNT_YAW)
    yaw = atan2(mount_cosine * left_x + mount_sine * left_y,
                -mount_sine * left_x + mount_cosine * left_y)
    roll = -asin(_clamp(left_z, -1, 1))
    pitch = atan2(-(optical_cosine * forward[2] - optical_sine * left[2]), up[2])
    return yaw, _clamp(roll, -0.785398, 0.785398), _clamp(pitch, -2.3, 0.75)


class GimbalAim:
    def __init__(self):
        self.bearing = None
        self.holding_bearing = False
        self.angles = (0.0, 0.0, 0.0)

    def update(self, offset, rotation, elapsed):
        east, north, height = offset
        distance = hypot(east, north)
        if self.bearing is None:
            self.bearing = atan2(2 * (rotation.w * rotation.z + rotation.x * rotation.y),
                                 1 - 2 * (rotation.y**2 + rotation.z**2))
        threshold = RELEASE_BEARING_DISTANCE if self.holding_bearing else HOLD_BEARING_DISTANCE
        self.holding_bearing = distance < threshold
        if not self.holding_bearing:
            self.bearing = atan2(north, east)

        # Near straight down, suppress lateral drift in the elevation as well as the bearing.
        horizontal = distance * min(1.0, distance / HOLD_BEARING_DISTANCE)
        desired = _joint_angles(self.bearing, atan2(height, horizontal), rotation)
        elapsed = _clamp(elapsed, 0, 0.10)
        angles = []
        for index, (angle, target, speed, smoothing) in enumerate(zip(
                self.angles, desired, (1.7, 1.9, 1.35), (0.16, 0.09, 0.14))):
            change = target - angle
            if index == 0:
                change = remainder(change, 2 * pi)
            step = change * -expm1(-elapsed / smoothing)
            angles.append(angle + _clamp(step, -speed * elapsed, speed * elapsed))
        self.angles = tuple(angles)
        return self.angles


class PatrolGimbal:
    def __init__(self, north, east):
        from gz.msgs10.double_pb2 import Double
        from gz.msgs10.pose_v_pb2 import Pose_V
        from gz.transport13 import Node

        self.target = east, north, 1.0
        self.pose = None
        self.launch = None
        self.returning = False
        self.last_update = None
        self.aim = GimbalAim()
        self.message = Double
        self.node = Node()
        self.publishers = [self.node.advertise(f"{GIMBAL_COMMAND}/gimbal_{axis}", Double)
                           for axis in ("yaw", "roll", "pitch")]
        self.node.subscribe(Pose_V, f"/world/{WORLD}/pose/info", self._pose)

    def _pose(self, message):
        for pose in message.pose:
            if pose.name == VEHICLE:
                if self.launch is None:
                    self.launch = pose.position.x, pose.position.y, pose.position.z - 0.3
                self.pose = pose
                break

    def update(self, phase, now):
        pose = self.pose
        if pose is None:
            return
        self.returning |= phase in ("returning", "landed")
        target = self.launch if self.returning else self.target
        offset = (target[0] - pose.position.x, target[1] - pose.position.y, target[2] - pose.position.z)
        elapsed = AIM_INTERVAL if self.last_update is None else now - self.last_update
        self.last_update = now
        for publisher, angle in zip(self.publishers, self.aim.update(offset, pose.orientation, elapsed)):
            publisher.publish(self.message(data=angle))
