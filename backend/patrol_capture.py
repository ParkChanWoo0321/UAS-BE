import json
import logging
import math
import os
from pathlib import Path
import sqlite3
import subprocess
import time

from .detection_settings import DETECTIONS_NAME


LOG = logging.getLogger(__name__)
CAMERA = Path(__file__).with_name("patrol_camera.py").resolve()
CAMERA_FRAME_TIMEOUT = 5
MODEL_WARMUP_TIMEOUT = 60
CAPTURE_CHECKS = ("camera_ready", "model_ready", "capture_storage_ready")


class CapturePreparationError(Exception):
    def __init__(self, step):
        self.step = step
        super().__init__(step)


def patrol_position(telemetry):
    if telemetry["phase"] != "patrol" or not all(telemetry.get(key) for key in (
        "fresh", "position_valid", "armed", "fixed_wing",
    )) or telemetry.get("transitioning"):
        return None
    position = {axis: telemetry.get(axis) for axis in ("north", "east", "altitude")}
    if not all(isinstance(value, (int, float)) and math.isfinite(value) for value in position.values()):
        return None
    return position


class PatrolCapture:
    def __init__(self, launcher, directory, run_id, log_dir, *, model=None, high_quality=False):
        self.launcher = launcher
        self.directory = directory
        self.run_id = run_id
        self.log_dir = Path(log_dir)
        self.status_file = self.log_dir / "patrol-camera-status.json"
        self.model = model or self._base_weights
        self.high_quality = high_quality
        self.weights = None
        self.process = None
        self.retry_at = 0.0
        self.enabled = True
        self.patrolled = False
        self.worker_error = False

    @staticmethod
    def _base_weights():
        installed = Path.home() / "ChineseFishingVessel_ws/yolov8n.pt"
        bundled = CAMERA.parent.parent / "ChineseFishingVessel_ws/yolov8n.pt"
        return Path(os.environ.get("MARITIME_TRAINING_WEIGHTS") or (bundled if bundled.is_file() else installed)).resolve()

    def _start(self, *, preflight=False):
        args = [self.launcher, "exec"]
        if not self.high_quality:
            args.extend(["env", "OMP_NUM_THREADS=1", "OPENBLAS_NUM_THREADS=1", "MKL_NUM_THREADS=1",
                         "nice", "-n", "8"])
        args.extend(["python3", "-B", CAMERA, str(self.directory), str(self.run_id), str(self.weights),
                     "--status-file", str(self.status_file)])
        if self.high_quality:
            args.append("--high-quality")
        if preflight:
            args.append("--preflight")
        with (self.log_dir / "patrol-camera.log").open("ab") as log:
            self.process = subprocess.Popen(
                args,
                stdin=subprocess.PIPE, stdout=log, stderr=subprocess.STDOUT, bufsize=0,
            )
        os.set_blocking(self.process.stdin.fileno(), False)
        self.worker_error = False

    def _load_weights(self):
        if self.weights is None:
            weights = Path(self.model())
            if not weights.is_file():
                raise OSError("Patrol model file is missing")
            self.weights = weights

    def _status(self):
        try:
            status = json.loads(self.status_file.read_text(encoding="utf-8"))
            return status if isinstance(status, dict) else {}
        except (OSError, ValueError):
            return {}

    def _start_preflight(self):
        if self.process is None:
            try:
                self._load_weights()
            except (OSError, sqlite3.Error) as error:
                raise CapturePreparationError("model_ready") from error
            try:
                self._start(preflight=True)
            except OSError as error:
                raise CapturePreparationError("camera_ready") from error

    def _preflight_status(self):
        status = self._status()
        if self.process.poll() is not None:
            step = status.get("preflight_error")
            self.worker_error = True
            raise CapturePreparationError(step if step in CAPTURE_CHECKS else "camera_ready")
        return status

    def warmup(self, cancelled):
        self._start_preflight()
        deadline = time.monotonic() + MODEL_WARMUP_TIMEOUT
        while not cancelled.wait(0.25):
            if self._preflight_status().get("model_loaded"):
                return
            if time.monotonic() >= deadline:
                raise CapturePreparationError("model_ready")

    def preflight_step(self):
        self._start_preflight()
        status = self._preflight_status()
        frame_at = status.get("frame_at")
        if not isinstance(frame_at, (int, float)) or not 0 <= time.time() - frame_at < CAMERA_FRAME_TIMEOUT:
            return "camera_ready"
        if not status.get("model_ready"):
            return "model_ready"
        if not status.get("storage_ready"):
            return "capture_storage_ready"
        return None

    def diagnostics(self, telemetry=None, enabled=None, *, final=False):
        if enabled is not None:
            self.enabled = enabled
        position = patrol_position(telemetry) if telemetry else None
        self.patrolled |= self.enabled and position is not None
        status = self._status()
        stage = status.get("stage")
        if final:
            if status.get("videos"):
                stage = "saved"
            elif status.get("save_errors"):
                stage = "storage_error"
            elif self.worker_error:
                stage = "camera_error"
            elif status.get("detections"):
                stage = "detected"
            elif status.get("analyses"):
                stage = "no_detection"
            elif status.get("frames"):
                stage = "analysis_incomplete"
            elif self.patrolled:
                stage = "no_camera_frames"
            else:
                stage = "patrol_not_reached" if self.enabled else "disabled"
        else:
            if not self.enabled:
                stage = "disabled"
            elif self.worker_error and stage != "storage_error":
                stage = "camera_error"
            elif not position:
                stage = "patrol_ended" if self.patrolled else "patrol_waiting"
        if not stage:
            stage = "camera_waiting" if self.patrolled else "patrol_waiting" if self.enabled else "disabled"
        return {**status, "stage": stage}

    def update(self, telemetry, enabled=True):
        position = patrol_position(telemetry) if enabled else None
        if self.process is None and position is None:
            return
        now = time.monotonic()
        try:
            if self.process is None:
                if position is None or now < self.retry_at:
                    return
                self._load_weights()
                self._start()
            if self.process.poll() is not None:
                raise OSError(f"Patrol camera exited with {self.process.returncode}")
            self.process.stdin.write(
                json.dumps({"position": position, "time": time.time()}, allow_nan=False).encode() + b"\n"
            )
        except BlockingIOError:
            pass
        except (OSError, sqlite3.Error):
            self.close()
            self.worker_error = True
            if now >= self.retry_at:
                LOG.warning("Patrol capture unavailable for run %s (see patrol-camera.log)", self.run_id, exc_info=True)
            self.retry_at = now + 5

    def close(self):
        process, self.process = self.process, None
        if process is None:
            return
        try:
            process.stdin.close()
            if process.poll() is not None:
                return
            try:
                process.wait(timeout=8 if self.high_quality else 2)
            except subprocess.TimeoutExpired:
                process.terminate()
                try:
                    process.wait(timeout=1)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait()
        finally:
            try:
                self.status_file.with_name(DETECTIONS_NAME).unlink(missing_ok=True)
            except OSError:
                LOG.debug("Could not remove patrol detection preview for run %s", self.run_id, exc_info=True)
