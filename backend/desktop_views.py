import logging
import os
from pathlib import Path
import signal
import subprocess
from threading import Thread
import time

from .rendering import hardware_environment
from .runtime_paths import qgroundcontrol_launcher
from .sim_runtime import GAZEBO_LOCAL_IP, VEHICLE


LOG = logging.getLogger(__name__)
LIGHTWEIGHT_GUI = Path(__file__).with_name("gazebo-view.config").resolve()
HARDWARE_GUI = Path(__file__).with_name("gazebo-view-gpu.config").resolve()
STEADY_VIEW = Path(__file__).with_name("gazebo_steady_view").resolve()
SESSION_VARIABLES = {
    "DBUS_SESSION_BUS_ADDRESS", "DISPLAY", "LANG", "WAYLAND_DISPLAY", "XAUTHORITY", "XDG_RUNTIME_DIR",
}


def desktop_environment():
    env = os.environ.copy()
    try:
        session = subprocess.run(["systemctl", "--user", "show-environment"], capture_output=True,
                                 text=True, timeout=3, check=True)
    except (OSError, subprocess.SubprocessError):
        pass
    else:
        for line in session.stdout.splitlines():
            key, _, value = line.partition("=")
            if key in SESSION_VARIABLES and value:
                env[key] = value
    if env.get("DISPLAY") or env.get("WAYLAND_DISPLAY"):
        return env
    return None


def open_ground_control(log_dir, *, lightweight=True):
    env = desktop_environment()
    if env is None:
        return None
    launcher = qgroundcontrol_launcher()
    if launcher is None:
        LOG.info("QGroundControl launcher not found")
        return None

    try:
        running = subprocess.run(["pgrep", "-u", str(os.getuid()), "-x", "QGroundControl"],
                                 stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=2)
        if running.returncode == 0:
            return None

        if not lightweight:
            env = hardware_environment(env)
        env.setdefault("APPIMAGE_EXTRACT_AND_RUN", "1")
        if env.get("LANG"):
            # The web service may inherit the shell's LC_ALL, which overrides the desktop language.
            env["LC_ALL"] = env["LANG"]
        with (Path(log_dir) / "qgroundcontrol.log").open("ab") as log:
            command = ["nice", "-n", "10", str(launcher)] if lightweight else [str(launcher)]
            return subprocess.Popen(command, env=env, stdin=subprocess.DEVNULL,
                                    stdout=log, stderr=subprocess.STDOUT, start_new_session=True)
    except (OSError, subprocess.SubprocessError):
        LOG.warning("Could not open QGroundControl for %s", log_dir, exc_info=True)
        return None


def stop_ground_control(process):
    # The AppImage launcher can exit before the QGroundControl binary.
    group = process.pid
    try:
        os.killpg(group, signal.SIGTERM)
        deadline = time.monotonic() + 3
        while time.monotonic() < deadline:
            process.poll()
            os.killpg(group, 0)
            time.sleep(0.1)
        os.killpg(group, signal.SIGKILL)
    except ProcessLookupError:
        pass
    try:
        process.wait(timeout=2)
    except subprocess.TimeoutExpired:
        LOG.warning("QGroundControl launcher did not exit (PID %s)", process.pid)


def follow_vehicle(launcher, env, log, gui, finished):
    command = [str(launcher), "exec", "env", f"GZ_IP={GAZEBO_LOCAL_IP}", "gz"]
    deadline = time.monotonic() + 95
    while gui.poll() is None and not finished.is_set() and time.monotonic() < deadline:
        try:
            result = subprocess.run(
                [*command, "service", "-s", "/gui/follow",
                 "--reqtype", "gz.msgs.StringMsg", "--reptype", "gz.msgs.Boolean", "--timeout", "1600",
                 "--req", f'data: "{VEHICLE}"'],
                env=env, stdout=subprocess.PIPE, stderr=log, timeout=5,
            )
        except subprocess.TimeoutExpired:
            continue
        if result.returncode == 0 and b"data: true" in result.stdout:
            break
        finished.wait(0.5)
    else:
        return False
    subprocess.run(
        [*command, "topic", "-t", "/gui/track", "-m", "gz.msgs.CameraTrack", "-p",
         f'track_mode: FOLLOW_LOOK_AT follow_target {{name: "{VEHICLE}"}} '
         f'track_target {{name: "{VEHICLE}"}} '
         'follow_offset {x:-15 y:-8 z:7} follow_pgain:0.22 track_pgain:0.18'],
        env=env, stdout=log, stderr=subprocess.STDOUT, timeout=5, check=True,
    )
    return gui.poll() is None and not finished.is_set()


def steady_view_config(launcher, env, log, log_dir):
    plugin_dir = STEADY_VIEW.parent.parent / ".local" / "gazebo-steady-view"
    try:
        subprocess.run(
            [str(launcher), "exec", "bash", str(STEADY_VIEW / "build.sh"), str(plugin_dir)],
            env=env, stdout=log, stderr=subprocess.STDOUT, timeout=30, check=True,
        )
    except (OSError, subprocess.SubprocessError) as error:
        LOG.warning("Steady Gazebo camera could not be built: %s", error)
        return HARDWARE_GUI, None

    config = log_dir / "gazebo-view-steady.config"
    config.write_text(HARDWARE_GUI.read_text(encoding="utf-8") + """
<plugin filename="MaritimeSteadyView" name="Steady Camera">
  <gz-gui>
    <property type="bool" key="showTitleBar">false</property>
    <property type="string" key="state">floating</property>
    <property type="double" key="width">5</property>
    <property type="double" key="height">5</property>
  </gz-gui>
</plugin>
""", encoding="utf-8")
    return config, plugin_dir


def release_default_tracking(launcher, env, log):
    # CameraTracking retains its previous target when a NONE message omits it.
    # Clear those saved names before the world-aligned view takes over.
    inactive = "__maritime_no_tracking_target__"
    subprocess.run(
        [str(launcher), "exec", "env", f"GZ_IP={GAZEBO_LOCAL_IP}", "gz",
         "topic", "-t", "/gui/track", "-m", "gz.msgs.CameraTrack", "-p",
         f'track_mode: NONE follow_target {{name:"{inactive}"}} track_target {{name:"{inactive}"}}'],
        env=env, stdout=log, stderr=subprocess.STDOUT, timeout=5, check=True,
    )


def handoff_steady_view(launcher, env, ready, path, gui, finished):
    deadline = time.monotonic() + 95
    while gui.poll() is None and not finished.is_set() and time.monotonic() < deadline:
        if ready.is_file():
            with path.open("ab") as log:
                try:
                    release_default_tracking(launcher, env, log)
                except (OSError, subprocess.SubprocessError) as error:
                    LOG.warning("Gazebo camera tracking handoff failed: %s", error)
                else:
                    log.write(f"Gazebo view ready · world-aligned tracking {VEHICLE}\n".encode())
            return
        finished.wait(0.25)


def open_gazebo_view(launcher, log_dir, finished, *, lightweight):
    env = desktop_environment()
    if env is None:
        raise OSError("Gazebo 3D view needs a desktop session")

    log_dir = Path(log_dir)
    path = log_dir / "gazebo-launch.log"
    with path.open("ab") as log:
        command = [str(launcher), "exec", "env", f"GZ_IP={GAZEBO_LOCAL_IP}"]
        plugin = None
        ready = log_dir / "gazebo-steady-camera.ready"
        if lightweight:
            config, engine = LIGHTWEIGHT_GUI, "ogre"
            command.extend(["LP_NUM_THREADS=1", "QT_AUTO_SCREEN_SCALE_FACTOR=0", "nice", "-n", "10"])
        else:
            config, plugin = steady_view_config(launcher, env, log, log_dir)
            engine = "ogre2"
            if plugin:
                command.extend([f"GZ_GUI_PLUGIN_PATH={plugin}", f"MARITIME_GAZEBO_CAMERA_READY={ready}"])
            command.extend(["python3", "-B", str(Path(__file__).with_name("rendering.py"))])
        command.extend(["gz", "sim", "-g", "--verbose=3", "--gui-config", str(config),
                        "--render-engine-gui", engine])
        if finished.is_set():
            return None
        gui = subprocess.Popen(command, env=env, stdin=subprocess.DEVNULL,
                               stdout=log, stderr=subprocess.STDOUT)
        if not follow_vehicle(launcher, env, log, gui, finished):
            return None
        log.write(f"Gazebo view ready · tracking {VEHICLE}\n".encode())
        if plugin:
            Thread(target=handoff_steady_view, args=(launcher, env, ready, path, gui, finished),
                   name="gazebo-steady-view", daemon=True).start()
        return gui
