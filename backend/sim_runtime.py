"""Start the installed Gazebo world and PX4 binary for a web-owned run.

The web runs use PX4's native navigation and never start the separate Offboard
mission node. That node remains available through the original launcher.
"""

import argparse
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time
from xml.etree import ElementTree

if __package__:
    from .live_camera import HIGH_QUALITY_FPS, preview_path
    from .rendering import hardware_environment
else:
    from live_camera import HIGH_QUALITY_FPS, preview_path
    from rendering import hardware_environment

WORLD = "sea_mission"
CAMERA_TOPIC = "/camera"
CAMERA_TRIGGER_TOPIC = f"{CAMERA_TOPIC}/trigger"
WORLD_CLOCK_TOPIC = f"/world/{WORLD}/clock"
GAZEBO_LOCAL_IP = "127.0.0.1"
VEHICLE = "standard_vtol_gimbal_0"
GIMBAL_COMMAND = f"/model/{VEHICLE}/command"
WORLD_CLOCK_TIMEOUT = 90


def camera_resources(log_dir, project, *, paced=False):
    roots = [project / "models"]
    roots.extend(Path(path) for path in os.environ.get("GZ_SIM_RESOURCE_PATH", "").split(os.pathsep) if path)
    if os.environ.get("PX4_GZ_MODELS"):
        roots.append(Path(os.environ["PX4_GZ_MODELS"]))
    for root in roots:
        original = (root / "gimbal").resolve()
        if (original / "model.sdf").is_file() and (original / "model.config").is_file():
            break
    else:
        raise RuntimeError("Gazebo gimbal 모델을 찾을 수 없어요. 원본 시뮬레이션의 GZ_SIM_RESOURCE_PATH를 확인해 주세요.")
    resources = log_dir / "resources"
    gimbal = resources / "gimbal"
    gimbal.mkdir(parents=True)
    model = ElementTree.parse(original / "model.sdf")
    sensor = model.find(".//sensor[@name='camera']")
    for name, value in {
        "update_rate": "8" if paced else str(HIGH_QUALITY_FPS),
        "camera/image/width": "640" if paced else "3840",
        "camera/image/height": "360" if paced else "2160",
        "camera/horizontal_fov": "0.72", "visualize": "false",
        "camera/clip/far": "2500",
    }.items():
        sensor.find(name).text = value
    camera = sensor.find("camera")
    if paced:
        ElementTree.SubElement(camera, "triggered").text = "true"
        ElementTree.SubElement(camera, "trigger_topic").text = CAMERA_TRIGGER_TOPIC
    image = camera.find("image")
    anti_aliasing = image.find("anti_aliasing")
    if anti_aliasing is None:
        anti_aliasing = ElementTree.SubElement(image, "anti_aliasing")
    anti_aliasing.text = "0" if paced else "8"

    # The Gazebo Harmonic absolute mode follows position commands with a velocity
    # cap in rad/s. This avoids torque PID kicks at discrete aim updates.
    velocity_limits = {"command/gimbal_yaw": "1.7", "command/gimbal_roll": "1.9",
                       "command/gimbal_pitch": "1.35"}
    for controller in model.findall(".//plugin[@filename='gz-sim-joint-position-controller-system']"):
        limit = velocity_limits.get(controller.findtext("sub_topic"))
        if limit is None:
            continue
        for tag, value in (("use_velocity_commands", "true"), ("cmd_max", limit), ("cmd_min", "-" + limit)):
            parameter = controller.find(tag)
            if parameter is None:
                parameter = ElementTree.SubElement(controller, tag)
            parameter.text = value

    imu = model.find(".//sensor[@name='camera_imu']/imu")
    if imu is not None:
        reference = imu.find("orientation_reference_frame")
        if reference is None:
            reference = ElementTree.SubElement(imu, "orientation_reference_frame")
        localization = reference.find("localization")
        if localization is None:
            localization = ElementTree.SubElement(reference, "localization")
        localization.text = "ENU"

    model.write(gimbal / "model.sdf", encoding="utf-8", xml_declaration=True)
    shutil.copyfile(original / "model.config", gimbal / "model.config")
    for source in original.iterdir():
        if source.is_dir():
            (gimbal / source.name).symlink_to(source, target_is_directory=True)
    return resources


def wait_for_world_clock(gazebo, env):
    topic = WORLD_CLOCK_TOPIC
    deadline = time.monotonic() + WORLD_CLOCK_TIMEOUT
    while gazebo.poll() is None and (remaining := deadline - time.monotonic()) > 0:
        try:
            sample = subprocess.run(
                ["gz", "topic", "-e", "-t", topic, "-n", "2"],
                capture_output=True, text=True, timeout=min(8, remaining), env=env,
            )
        except subprocess.TimeoutExpired:
            continue
        if sample.returncode == 0 and sample.stdout.count("sim {") >= 2:
            print(f"Gazebo clock ready on {topic}", flush=True)
            return
        time.sleep(0.5)
    raise RuntimeError(f"Gazebo did not publish its clock on {topic} · gazebo.log 확인")


def prepare_px4_state(state, etc):
    state.mkdir()
    # PX4's SITL rcS sources this hook after loading the airframe parameters.
    (state / "px4-rc.params").write_text("param set UXRCE_DDS_SYNCT 0\n", encoding="utf-8")

    # This SITL binary prefixes relative MAVLink FTP paths with ".". Expose
    # only its advertised metadata at the resulting run-local path.
    metadata = state / ".etc" / "extras"
    metadata.mkdir(parents=True)
    for name in ("component_general", "parameters", "all_events", "actuators"):
        filename = name + ".json.xz"
        source = etc / "extras" / filename
        if source.is_file():
            shutil.copyfile(source, metadata / filename)


def run(log_dir, *, software_rendering=False):
    home = Path.home()
    project = Path(__file__).resolve().parent.parent
    build = home / "PX4-Autopilot/build/px4_sitl_default"
    state = log_dir / "px4"
    etc = build / "etc"
    binary = build / "bin/px4"
    world = Path(os.environ["PX4_GZ_WORLDS"]) / f"{WORLD}.sdf"
    if not world.is_file() or not binary.is_file():
        raise RuntimeError("설치된 PX4 또는 Gazebo 해안 월드를 찾을 수 없어요.")
    prepare_px4_state(state, etc)
    env = os.environ.copy() if software_rendering else hardware_environment()
    # This Gazebo server and its clients run on the same host. Match the PX4
    # launcher and avoid discovery over the VM and Docker network interfaces.
    env["GZ_IP"] = GAZEBO_LOCAL_IP
    resources = camera_resources(log_dir, project, paced=software_rendering)
    env["GZ_SIM_RESOURCE_PATH"] = str(resources) + os.pathsep + env.get("GZ_SIM_RESOURCE_PATH", "")
    children = {}

    def start(name, args, **options):
        with (log_dir / f"{name}.log").open("ab") as log:
            children[name] = subprocess.Popen(
                args, stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT, **options
            )

    try:
        start("agent", ["MicroXRCEAgent", "udp4", "-p", "8888"])
        if software_rendering:
            print("Gazebo camera uses phase-based rendering (software graphics)", flush=True)
        # At UHD, the default transport queue can retain tens of gigabytes of obsolete frames.
        start("gazebo", ["gz", "sim", "--verbose=1", "-r", "-s", str(world)], env={
            **env, "GZ_TRANSPORT_SNDHWM": "12",
        })
        wait_for_world_clock(children["gazebo"], env)
        start("sitl", [str(binary), "-d", "-w", str(state), str(etc)], cwd=state, env={
            **env, "PX4_GZ_STANDALONE": "1", "PX4_GZ_WORLD": WORLD,
            "PX4_SIM_MODEL": "gz_standard_vtol_gimbal",
            "PATH": str(state) + os.pathsep + env.get("PATH", ""),
        })
        bridge = ["ros2", "run", "ros_gz_bridge", "parameter_bridge"]
        image_topic = f"{CAMERA_TOPIC}@sensor_msgs/msg/Image[gz.msgs.Image"
        clock = [f"{WORLD_CLOCK_TOPIC}@rosgraph_msgs/msg/Clock[gz.msgs.Clock",
                 "--ros-args", "-r", f"{WORLD_CLOCK_TOPIC}:=/clock"]
        if software_rendering:
            start("bridge", [*bridge, image_topic, *clock], env=env)
        else:
            # Uncompressed UHD frames are about 25 MB. Keep time off the image bridge.
            start("bridge", [*bridge, *clock], env=env)
            start("camera-bridge", [*bridge, image_topic, "--ros-args", "-r",
                                    "__node:=maritime_camera_bridge"], env={**env, "GZ_TRANSPORT_RCVHWM": "3"})
        try:
            preview = [sys.executable, "-B", str(Path(__file__).with_name("live_camera.py")),
                       str(preview_path(log_dir)), CAMERA_TOPIC]
            if not software_rendering:
                preview.append("--high-quality")
            start("live-camera", preview, env={**env, "GZ_TRANSPORT_RCVHWM": "2"})
        except OSError as error:
            print(f"Could not start the camera preview: {error}", file=sys.stderr, flush=True)
        while True:
            for name, process in children.items():
                if name != "live-camera" and process.poll() is not None:
                    raise RuntimeError(f"{name} 종료 · {name}.log 확인")
            time.sleep(0.5)
    finally:
        for process in reversed(list(children.values())):
            if process.poll() is None:
                process.terminate()
        for process in children.values():
            try:
                process.wait(timeout=3)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("log_dir", type=Path)
    parser.add_argument("--software-rendering", action="store_true")
    args = parser.parse_args()
    run(args.log_dir, software_rendering=args.software_rendering)
