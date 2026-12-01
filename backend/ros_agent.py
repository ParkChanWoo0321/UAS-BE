"""Send native flight commands to the locally owned PX4 simulator."""

import argparse
import json
import math
import os
from pathlib import Path
import select
import subprocess
import sys
import time

import rclpy
from px4_msgs.msg import FailsafeFlags, PositionSetpoint, PositionSetpointTriplet, VehicleCommand
from px4_msgs.msg import VehicleCommandAck, VehicleLocalPosition, VehicleStatus
from rclpy.parameter import Parameter
from rclpy.qos import qos_profile_sensor_data

from patrol_gimbal import AIM_INTERVAL, PatrolGimbal
from sim_runtime import CAMERA_TRIGGER_TOPIC, WORLD

STATUS_TOPIC = "/fmu/out/vehicle_status"
POSITION_TOPIC = "/fmu/out/vehicle_local_position"
COMMAND_TOPIC = "/fmu/in/vehicle_command"
RTL = VehicleCommand.VEHICLE_CMD_NAV_RETURN_TO_LAUNCH
ARM = VehicleCommand.VEHICLE_CMD_COMPONENT_ARM_DISARM
TAKEOFF = VehicleCommand.VEHICLE_CMD_NAV_VTOL_TAKEOFF
REPOSITION = VehicleCommand.VEHICLE_CMD_DO_REPOSITION
NAV_RTL = VehicleStatus.NAVIGATION_STATE_AUTO_RTL
NAV_LOITER = VehicleStatus.NAVIGATION_STATE_AUTO_LOITER
NAV_OFFBOARD = VehicleStatus.NAVIGATION_STATE_OFFBOARD
POSITION_TIMEOUT = 7
STATUS_TIMEOUT = 25
COMMAND_TIMEOUT = 25
TAKEOFF_HEIGHT = 35
DEFAULT_LOITER_RADIUS = 80
ARM_SAMPLE_TIMEOUT = 2.5
ARM_STABILITY_SECONDS = 5
DISPLAY_POSITION_INTERVAL = 0.1


def emit(kind, **fields):
    print(json.dumps({"type": kind, **fields}, ensure_ascii=True, allow_nan=False), flush=True)


def start_world():
    service = f"/world/{WORLD}/control"
    deadline = time.monotonic() + 120
    while time.monotonic() < deadline:
        try:
            started = subprocess.run(
                ["gz", "service", "-s", service, "--reqtype", "gz.msgs.WorldControl",
                 "--reptype", "gz.msgs.Boolean", "--timeout", "3000", "--req", "pause: false"],
                capture_output=True, text=True, timeout=6,
            )
            if started.returncode == 0 and "data: true" in started.stdout:
                return
        except subprocess.TimeoutExpired:
            pass
        time.sleep(1)
    raise RuntimeError("Gazebo 해안 월드 응답을 받지 못했어요.")


def global_target(position, north, east):
    # PX4's local frame is a tangent plane at the EKF reference.
    radius = 6_371_000.0
    latitude, longitude = map(math.radians, (position.ref_lat, position.ref_lon))
    angle = math.hypot(north, east) / radius
    bearing = math.atan2(east, north)
    target_lat = math.asin(math.sin(latitude) * math.cos(angle)
                          + math.cos(latitude) * math.sin(angle) * math.cos(bearing))
    target_lon = longitude + math.atan2(math.sin(bearing) * math.sin(angle) * math.cos(latitude),
                                       math.cos(angle) - math.sin(latitude) * math.sin(target_lat))
    return math.degrees(target_lat), math.degrees(math.remainder(target_lon, 2 * math.pi))


class Flight:
    def __init__(self, node, args):
        self.node = node
        self.args = args
        self.data = {}
        self.home = (0.0, 0.0, 0.0) if args.observe else None
        self.destination = None
        self.ready_since = None
        self.startup_step = None if args.observe else "px4_ready"
        self.armed_once = False
        self.stage = "observe" if args.observe else "waiting"
        self.sent_at = 0.0
        self.failure = None
        self.rtl_requested = False
        self.rtl_entered = False
        self.rtl_sent_at = 0.0
        self.rtl_ack = None
        self.return_response = False
        self.message = None
        self.command = node.create_publisher(VehicleCommand, COMMAND_TOPIC, 10)
        for kind, topic, callback in (
            (VehicleStatus, STATUS_TOPIC, self._save("status")),
            (VehicleLocalPosition, POSITION_TOPIC, self._save("position")),
            (FailsafeFlags, "/fmu/out/failsafe_flags", self._save("flags")),
            (PositionSetpointTriplet, "/fmu/out/position_setpoint_triplet", self._save("setpoint")),
            (VehicleCommandAck, "/fmu/out/vehicle_command_ack", self._ack),
        ):
            node.create_subscription(kind, topic, callback, qos_profile_sensor_data)

    def _save(self, key):
        def receive(message):
            self.data[key] = (message, time.monotonic())
        return receive

    def _read(self, key, timeout):
        sample = self.data.get(key)
        return sample[0] if sample and time.monotonic() - sample[1] < timeout else None

    def display_position(self, previous):
        position = self._valid_position(self._read("position", 0.6))
        if position is None or position.timestamp == previous:
            return None
        return {
            "sample": position.timestamp, "time": time.time_ns() // 1_000_000,
            "north": round(position.x, 2), "east": round(position.y, 2),
            "altitude": round(self.home[2] - position.z, 2) if self.home else None,
            "home_distance": round(math.hypot(position.x - self.home[0], position.y - self.home[1]), 2)
            if self.home else None,
            "target_distance": round(math.hypot(position.x - self.args.north, position.y - self.args.east), 2),
        }

    def _isolated(self):
        return (
            self.node.count_publishers(STATUS_TOPIC) == 1
            and self.node.count_publishers(POSITION_TOPIC) == 1
            and self.command.get_subscription_count() == 1
        )

    def _send(self, command, status, **params):
        self.command.publish(VehicleCommand(
            command=command, from_external=True, target_system=status.system_id,
            target_component=status.component_id, source_system=1, source_component=191,
            timestamp=self.node.get_clock().now().nanoseconds // 1000, **params,
        ))

    def _can_return(self, status, position):
        return bool(
            status and position and self.home and not self.rtl_requested and not self.rtl_entered
            and status.nav_state != NAV_RTL and status.arming_state == VehicleStatus.ARMING_STATE_ARMED
            and self._isolated()
        )

    @staticmethod
    def _valid_position(position):
        if position and position.xy_valid and position.z_valid and all(
            math.isfinite(x) for x in (position.x, position.y, position.z)
        ):
            return position
        return None

    def _ack(self, ack):
        if ack.target_component != 191:
            return
        result = int(ack.result)
        if self.rtl_requested and ack.command == RTL:
            self.rtl_ack = result
            if result not in (0, 5):
                self.rtl_requested = False
                self.message = f"PX4가 귀환 요청을 거절했어요. 응답 코드 {result}."
        if result not in (0, 5) and (self.stage, ack.command) in {
            ("arming", ARM), ("takeoff", TAKEOFF), ("orbit", REPOSITION),
        }:
            self.failure = f"PX4가 비행 명령을 거절했어요. 명령 {ack.command} · 응답 {result}."

    def request_return(self):
        status = self._read("status", STATUS_TIMEOUT)
        position = self._valid_position(self._read("position", POSITION_TIMEOUT))
        self.return_response = True
        if not self._can_return(status, position):
            self.message = "현재 PX4 위치와 시동 상태로 귀환을 요청할 수 없어요."
            return
        self._send(RTL, status)
        self.rtl_requested = True
        self.rtl_sent_at = time.monotonic()
        self.rtl_ack = None
        self.message = None

    def _advance(self, status, position, armed, fixed, now):
        if self.rtl_requested or self.rtl_entered or self.stage == "observe" or self.failure:
            return
        if self.stage == "waiting":
            blocking = self._startup_blocker()
            if blocking:
                self.ready_since = None
            elif self.ready_since is None:
                self.ready_since = now
            stable = self.ready_since is not None and now - self.ready_since >= ARM_STABILITY_SECONDS
            self.startup_step = blocking or ("ready" if stable else "px4_checks_ready")
            return
        if self.stage == "arming" and now - self.sent_at > COMMAND_TIMEOUT:
            self.failure = ("시동 후 위치와 자세 신호가 안정되지 않아 이륙을 중단했어요." if armed
                            else "PX4 시동 응답을 받지 못했어요.")
            return
        if not (status and position and armed and not status.failsafe and self._isolated()):
            return
        if self.stage == "arming":
            if not self._sensor_health():
                return
            lat, lon, _ = self.destination
            self._send(TAKEOFF, status, param5=lat, param6=lon,
                       param7=position.ref_alt - self.home[2] + TAKEOFF_HEIGHT)
            self.stage, self.sent_at = "takeoff", now
        elif self.stage == "takeoff":
            if fixed and not status.in_transition_mode:
                lat, lon, altitude = self.destination
                self._send(REPOSITION, status, param1=-1.0, param2=1.0, param4=math.nan,
                           param5=lat, param6=lon, param7=altitude)
                self.stage, self.sent_at = "orbit", now
            elif status.nav_state != VehicleStatus.NAVIGATION_STATE_AUTO_VTOL_TAKEOFF and now - self.sent_at > COMMAND_TIMEOUT:
                self.failure = "PX4가 VTOL 이륙 또는 고정익 전환을 완료하지 못했어요."

    @staticmethod
    def _global_position(position):
        return bool(position and position.xy_global and position.z_global
                    and all(math.isfinite(value) for value in (position.ref_lat, position.ref_lon, position.ref_alt))
                    and abs(position.ref_lat) <= 90 and abs(position.ref_lon) <= 180)

    def _sensor_health(self):
        flags = self._read("flags", ARM_SAMPLE_TIMEOUT)
        position = self._valid_position(self._read("position", ARM_SAMPLE_TIMEOUT))
        return self._global_position(position) and flags is not None and not (
            flags.local_position_invalid or flags.global_position_invalid or flags.local_altitude_invalid
            or flags.attitude_invalid or flags.angular_velocity_invalid
        )

    def _startup_blocker(self):
        status = self._read("status", ARM_SAMPLE_TIMEOUT)
        if not status or not self._isolated() or self.node.get_clock().now().nanoseconds == 0:
            return "px4_ready"
        position = self._valid_position(self._read("position", ARM_SAMPLE_TIMEOUT))
        if not self._global_position(position):
            return "position_ready"
        if (status.arming_state == VehicleStatus.ARMING_STATE_ARMED or not status.pre_flight_checks_pass
                or status.failsafe or status.failsafe_and_user_took_over or not self._sensor_health()):
            return "px4_checks_ready"
        if self.args.desktop_ready and not self.args.desktop_ready.is_file():
            return "desktop_ready"
        return None

    def authorize_takeoff(self):
        if self.stage != "waiting":
            return
        now = time.monotonic()
        blocker = self._startup_blocker()
        if blocker or self.ready_since is None or now - self.ready_since < ARM_STABILITY_SECONDS:
            self.ready_since = None
            self.startup_step = blocker or "px4_checks_ready"
            emit("preflight_rejected", step=self.startup_step)
            return
        status = self._read("status", POSITION_TIMEOUT)
        position = self._read("position", POSITION_TIMEOUT)
        if status is None or position is None:
            self.ready_since = None
            self.startup_step = "px4_ready" if status is None else "position_ready"
            emit("preflight_rejected", step=self.startup_step)
            return
        self.home = (position.x, position.y, position.z)
        lat, lon = global_target(position, self.args.north, self.args.east)
        self.destination = (lat, lon, position.ref_alt - position.z + self.args.altitude)
        self._send(ARM, status, param1=1.0)
        self.stage, self.sent_at = "arming", now
        self.startup_step = None

    def _patrol_radius(self, status):
        # The navigator only publishes this command setpoint when it changes.
        sample = self.data.get("setpoint")
        if self.stage not in {"orbit", "observe"} or not sample or not status or status.nav_state != NAV_LOITER:
            return None
        loiter = sample[0].current
        if not (loiter.valid and loiter.type == PositionSetpoint.SETPOINT_TYPE_LOITER):
            return None
        if self.destination:
            lat, lon, alt = self.destination
            if not (abs(loiter.lat - lat) < 0.0002 and abs(loiter.lon - lon) < 0.0002 and abs(loiter.alt - alt) < 2):
                return None
        radius = abs(loiter.loiter_radius)
        return radius if math.isfinite(radius) and radius > 0 else DEFAULT_LOITER_RADIUS

    def sample(self):
        now = time.monotonic()
        position_sample = self._read("position", POSITION_TIMEOUT)
        position = self._valid_position(position_sample)
        status = self._read("status", STATUS_TIMEOUT)
        flags = self._read("flags", STATUS_TIMEOUT)
        armed = bool(status and status.arming_state == VehicleStatus.ARMING_STATE_ARMED)
        fixed = bool(status and status.vehicle_type == VehicleStatus.VEHICLE_TYPE_FIXED_WING)
        transitioning = bool(status and status.in_transition_mode)
        self.armed_once |= armed
        if status and status.nav_state == NAV_RTL:
            self.rtl_entered = True
            self.message = None
        if self.rtl_requested and not self.rtl_entered and now - self.rtl_sent_at > COMMAND_TIMEOUT:
            self.rtl_requested = False
            self.message = "PX4가 귀환 모드 진입을 확인하지 않았어요."
        self._advance(status, position, armed, fixed, now)

        altitude = self.home[2] - position.z if position and self.home else None
        home_distance = (math.hypot(position.x - self.home[0], position.y - self.home[1])
                         if position and self.home else None)
        delta = (position.x - self.args.north, position.y - self.args.east) if position else None
        target_distance = math.hypot(*delta) if delta else None
        radius = self._patrol_radius(status) if fixed and armed and not transitioning else None
        patrolling = bool(radius and delta and target_distance <= radius + 35
                          and altitude is not None and abs(altitude - self.args.altitude) <= 12
                          and not (self.rtl_requested or self.rtl_entered or status.failsafe))

        message = self.failure or self.message
        if self.rtl_entered and status and not armed and altitude is not None and abs(altitude) <= 3 and home_distance <= 10:
            phase = "landed"
        elif not position_sample:
            phase = "signal_lost" if self.armed_once else "waiting"
        elif not status:
            phase = "status_delayed" if self.armed_once else "waiting"
        elif status.failsafe or status.failsafe_and_user_took_over:
            phase = "failsafe"
            if flags and flags.local_position_invalid:
                message = "PX4 페일세이프 · 위치 추정 무효"
            elif flags and flags.offboard_control_signal_lost and status.nav_state_user_intention == NAV_OFFBOARD:
                message = "PX4 페일세이프 · Offboard 신호 끊김"
            else:
                message = "PX4가 페일세이프에 진입했어요."
        elif armed and status.nav_state == NAV_RTL:
            phase = "returning"
        elif self.failure:
            phase = "failed" if not armed else "failsafe"
        elif not armed:
            phase = "disarmed" if self.armed_once else ("arming" if self.stage == "arming" else "waiting")
        elif transitioning:
            phase = "transition"
        elif fixed:
            phase = "patrol" if patrolling else "cruise"
        else:
            phase = "takeoff"
        if phase == "waiting" and status and not status.pre_flight_checks_pass:
            message = "PX4 시동 전 점검이 완료되면 입력한 임무를 전송해요."
        elif phase == "waiting" and position and self.args.desktop_ready and not self.args.desktop_ready.is_file():
            message = "Gazebo 3D 추적 화면을 준비하고 있어요."
        if phase == "status_delayed":
            message = "PX4 위치 신호는 수신 중이에요. 비행 상태를 갱신하고 있어요."

        event = {
            "phase": phase, "fresh": position_sample is not None, "armed": armed,
            "nav": status.nav_state if status else None,
            "offboard": bool(status and status.nav_state == NAV_OFFBOARD),
            "fixed_wing": fixed, "transitioning": transitioning,
            "position_valid": position is not None,
            "position_ready": self._global_position(position),
            "startup_step": self.startup_step,
            "north": round(position.x, 2) if position else None,
            "east": round(position.y, 2) if position else None,
            "altitude": round(altitude, 2) if altitude is not None else None,
            "target_distance": round(target_distance, 2) if target_distance is not None else None,
            "home_distance": round(home_distance, 2) if home_distance is not None else None,
            "can_return": self._can_return(status, position),
            "rtl_requested": self.rtl_requested, "rtl_ack": self.rtl_ack,
            "return_response": self.return_response, "message": message,
        }
        self.return_response = False
        return event


class CameraPacer:
    def __init__(self, node):
        from gz.msgs10.boolean_pb2 import Boolean
        from gz.transport13 import Node

        self.node = node
        self.transport = Node()
        self.publisher = self.transport.advertise(CAMERA_TRIGGER_TOPIC, Boolean)
        self.trigger = Boolean(data=True)
        self.phase = "waiting"
        self.last_frame_ns = None
        # Use the same Gazebo clock as flight control so patrol footage keeps its normal frame rate.
        self.timer = node.create_timer(0.125, self._publish)

    def _publish(self):
        now_ns = self.node.get_clock().now().nanoseconds
        if self.phase != "patrol" and self.last_frame_ns is not None:
            if 0 <= now_ns - self.last_frame_ns < 1_000_000_000:
                return
        self.publisher.publish(self.trigger)
        self.last_frame_ns = now_ns


def main():
    parser = argparse.ArgumentParser()
    for field in ("north", "east", "altitude"):
        parser.add_argument(field, type=float)
    parser.add_argument("--observe", action="store_true")
    parser.add_argument("--desktop-ready", type=Path)
    parser.add_argument("--paced-camera", action="store_true")
    args = parser.parse_args()
    start_world()
    emit("world_ready")
    rclpy.init()
    node = rclpy.create_node("maritime_web_console", parameter_overrides=[Parameter("use_sim_time", value=True)])
    flight = Flight(node, args)
    camera = CameraPacer(node) if args.paced_camera else None
    gimbal = None if args.observe else PatrolGimbal(args.north, args.east)
    next_sample = next_aim = next_display = 0.0
    last_display_sample = None
    phase = "waiting"
    pending = b""
    try:
        while rclpy.ok():
            rclpy.spin_once(node, timeout_sec=AIM_INTERVAL if gimbal else 0.1)
            if select.select([sys.stdin], [], [], 0)[0]:
                chunk = os.read(sys.stdin.fileno(), 4096)
                if not chunk:
                    return
                pending += chunk
                while b"\n" in pending:
                    line, pending = pending.split(b"\n", 1)
                    if line == b'{"action":"return"}':
                        flight.request_return()
                    elif line == b'{"action":"authorize_takeoff"}':
                        flight.authorize_takeoff()
            now = time.monotonic()
            if now >= next_sample:
                telemetry = flight.sample()
                phase = telemetry["phase"]
                if camera is not None:
                    camera.phase = phase
                emit("telemetry", data=telemetry)
                next_sample = now + 0.5
            if gimbal and now >= next_aim:
                gimbal.update(phase, now)
                next_aim = now + AIM_INTERVAL
            if now >= next_display:
                if position := flight.display_position(last_display_sample):
                    last_display_sample = position["sample"]
                    emit("position", data=position)
                next_display = now + DISPLAY_POSITION_INTERVAL
    finally:
        node.destroy_node()
        rclpy.try_shutdown()


if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, OSError, subprocess.SubprocessError) as error:
        emit("error", message=str(error))
        raise
