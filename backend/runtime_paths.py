"""Locate the runtime already installed for the maritime simulator."""
import os
from pathlib import Path
import shutil

BACKEND = Path(__file__).resolve().parent


def runtime_root():
    return Path(os.environ.get("MARITIME_RUNTIME_ROOT", Path.home() / "maritime-setup")).expanduser()


def resolve_launcher():
    installed = Path.home() / ".local/bin/maritime"
    if installed.is_file() and os.access(installed, os.X_OK):
        return installed
    ros = os.environ.get("AMENT_PREFIX_PATH") or Path("/opt/ros/humble/setup.bash").is_file()
    if ros and shutil.which("systemd-run"):
        return BACKEND / "native-runtime"
    return installed


def qgroundcontrol_launcher():
    for candidate in (
        os.environ.get("MARITIME_QGC"), Path.home() / ".local/bin/qgroundcontrol",
        shutil.which("QGroundControl"), shutil.which("qgroundcontrol"),
        *(folder / name for folder in (BACKEND.parent, Path.home(), Path.home() / "Applications",
          Path.home() / ".local/opt", Path.home() / "Downloads")
          for name in ("QGroundControl-x86_64.AppImage", "QGroundControl.AppImage")),
    ):
        if candidate:
            path = Path(candidate).expanduser()
            if path.is_file() and os.access(path, os.X_OK):
                return path.resolve()
    return None


def default_weights():
    local = BACKEND.parent / "ChineseFishingVessel_ws/yolov8n.pt"
    installed = Path.home() / "ChineseFishingVessel_ws/yolov8n.pt"
    return installed if not local.is_file() and installed.is_file() else local
