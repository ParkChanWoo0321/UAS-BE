from collections import deque
from contextlib import nullcontext
from datetime import datetime, timezone
import json
import logging
import math
import os
from pathlib import Path
import select
import subprocess
import tempfile
import threading
import time

import pymysql

from .desktop_views import open_gazebo_view, open_ground_control, stop_ground_control
from .detection_settings import DETECTIONS_NAME
from .live_camera import preview_path, readable_preview_path
from .patrol_capture import CAPTURE_CHECKS, CapturePreparationError, PatrolCapture
from .runtime_paths import resolve_launcher
from .sim_runtime import GAZEBO_LOCAL_IP

LOG = logging.getLogger(__name__)
ROOT = Path(__file__).resolve().parent
TRACK_SAMPLE_SECONDS = 1.0
HISTORY_REFRESH_SECONDS = 4.0
FLIGHT_STEPS = {"takeoff", "cruise", "patrol", "returning", "landed"}
WORLD_TIMEOUT = 220
PREPARATION_TIMEOUT = 120
RENDER_PREPARATION_TIMEOUT = 85
ARMING_TIMEOUT = 35
STOP_TIMEOUT = 75
FLIGHT_CHECKS = ("px4_ready", "position_ready", "px4_checks_ready", "desktop_ready")
CHECK_MESSAGES = {
    "docker_ready": "시뮬레이션 실행 환경을 준비하지 못했어요.",
    "gazebo_ready": "Gazebo 해안 월드의 응답을 확인하지 못했어요.",
    "px4_ready": "이 시뮬레이션의 PX4 연결을 확인하지 못했어요.",
    "position_ready": "PX4 위치 추정이 준비되지 않았어요.",
    "px4_checks_ready": "PX4의 이륙 전 점검이 완료되지 않았어요.",
    "desktop_ready": "Gazebo 3D 창을 열어 기체 추적을 시작하지 못했어요.",
    "camera_ready": "시뮬레이션 카메라 영상을 받을 수 없어요.",
    "model_ready": "선박 감지 모델을 불러오거나 실행하지 못했어요.",
    "capture_storage_ready": "촬영 사진 또는 영상의 시험 저장에 실패했어요.",
    "authorization_saved": "MySQL에 이륙 승인 상태를 저장하지 못했어요.",
}


class ControlError(Exception):
    pass


class PreflightError(ControlError):
    def __init__(self, step, message=None):
        self.step = step
        super().__init__(message or CHECK_MESSAGES[step])


class Simulator:
    def __init__(self, store, launcher=None, setup=None, *, capture_directory=None, capture_enabled=None, capture_weights=None):
        self.store = store
        self.launcher = Path(launcher) if launcher is not None else resolve_launcher()
        self.setup = Path(setup or Path.home() / "maritime-setup")
        self.capture_directory = Path(capture_directory or self.setup / "captures")
        self.capture_enabled = capture_enabled
        self.capture_weights = capture_weights
        self.guard = threading.RLock()
        self.bootstrap_lock = threading.Lock()
        self.history_lock = threading.Lock()
        self.start_lock = threading.Lock()
        self.write_lock = threading.RLock()
        self.history_thread = None
        self.write_thread = None
        self.history = []
        self.database_ready = False
        self.next_history_refresh = 0.0
        self.final_write_pending = False
        self.current = None
        self.thread = None
        self.worker = None
        self.ground_control_thread = None
        self.stop_requested = threading.Event()
        self.bootstrapped = False
        self.last_update = 0.0
        self.display_position = None
        self.last_persisted = 0.0
        self.last_track_sample = 0.0
        self.track_pending = deque(maxlen=120)
        self.return_pending = False

    def snapshot(self):
        with self.guard:
            now = time.monotonic()
            if now >= self.next_history_refresh and not (self.history_thread and self.history_thread.is_alive()):
                self.next_history_refresh = now + HISTORY_REFRESH_SECONDS
                self.history_thread = threading.Thread(target=self.refresh_history, daemon=True)
                self.history_thread.start()
                if self.final_write_pending:
                    self._schedule_write()
            run = dict(self.current) if self.current else None
            if run:
                run["connected"] = self._telemetry_is_current()
                run["can_return"] = self._can_return()
                run["return_pending"] = self.return_pending
            return {
                "database": self.database_ready,
                "launcher": self.launcher.is_file(),
                "external_run": not (run and run["active"]) and bool(self._marker()),
                "run": run,
                "history": self.history,
            }

    def refresh_history(self):
        # A manual refresh and the background thread publish rows in read order.
        with self.history_lock:
            try:
                self._bootstrap()
                history = self.store.recent()
            except pymysql.MySQLError:
                with self.guard:
                    self.database_ready = False
            else:
                with self.guard:
                    self.history = history
                    self.database_ready = True
            with self.guard:
                self.next_history_refresh = time.monotonic() + HISTORY_REFRESH_SECONDS

    def start(self, target):
        with self.start_lock:
            self._bootstrap()
            with self.guard:
                if self.final_write_pending:
                    raise ControlError("이전 실행 이력을 저장하고 있어요. 잠시 후 다시 실행해 주세요.")
                if (self.current and self.current["active"]) or (self.thread and self.thread.is_alive()) or self._marker():
                    raise ControlError("진행 중인 시뮬레이션을 종료한 뒤 다시 실행해 주세요.")
                if not self.launcher.is_file():
                    raise ControlError("시뮬레이션 실행 환경을 찾을 수 없어요. ROS 2 설치 또는 maritime 실행기를 확인해 주세요.")
            preflight = {
                "stage": "checking", "step": "docker_ready",
                "capture_required": self.capture_enabled is None or self.capture_enabled(),
                "desktop_required": os.environ.get("MARITIME_DESKTOP_VIEWS", "1") != "0",
            }
            run = self.store.create(target, telemetry={"preflight": preflight})
            with self.guard:
                self._spawn(run, resume=False)
                return dict(run)

    def camera_preview(self, run_id):
        with self.guard:
            run = self.current
            if not run or run["id"] != run_id or not run["active"] or self.stop_requested.is_set():
                return False, None, False
            preflight = (run.get("telemetry") or {}).get("preflight") or {}
            log_dir = run["log_dir"]
        path = readable_preview_path(log_dir) if log_dir else None
        return True, path, preflight.get("hardware_camera", False)

    def camera_detections(self, run_id):
        with self.guard:
            run = self.current
            if not run or run["id"] != run_id or not run["active"] or self.stop_requested.is_set():
                return False, None
            if run["phase"] != "patrol" or not run["log_dir"]:
                return True, None
            return True, Path(run["log_dir"]) / DETECTIONS_NAME

    def map_position(self, run_id):
        with self.guard:
            run = self.current
            active = bool(run and run["id"] == run_id and run["active"] and not self.stop_requested.is_set())
            return active, self.display_position if active else None

    def return_to_launch(self, run_id):
        with self.guard:
            run = self._owned(run_id)
            if not self._can_return():
                raise ControlError("시동과 위치 상태가 확인되면 귀환을 요청할 수 있어요.")
            if self._marker() != run["log_dir"]:
                raise ControlError("현재 시뮬레이션을 확인할 수 없어요.")
            try:
                self.worker.stdin.write(b'{"action":"return"}\n')
                self.worker.stdin.flush()
            except (BrokenPipeError, OSError, ValueError) as exc:
                raise ControlError("PX4 연결이 끊겼어요. 실행 상태를 확인해 주세요.") from exc
            self.return_pending = True

    def stop(self, run_id):
        with self.guard:
            self._owned(run_id)
            self.stop_requested.set()
            if self.current["phase"] != "landed":
                self.current["phase"] = "stopping"
            self._schedule_write()

    def close(self):
        with self.guard:
            self.stop_requested.set()
            thread = self.thread
        if thread and thread.is_alive():
            thread.join(timeout=STOP_TIMEOUT + 10)

    def _bootstrap(self):
        with self.bootstrap_lock:
            if self.bootstrapped:
                return
            self.store.ensure_table()
            run = self.store.active()
            if run:
                if run["log_dir"] and self._marker() == run["log_dir"]:
                    with self.guard:
                        self._spawn(run, resume=True)
                else:
                    run.update(phase="interrupted", active=False, message="이전 시뮬레이션 연결이 종료됐어요.")
                    self.store.update(run)
            self.bootstrapped = True

    def _owned(self, run_id):
        if not self.current or self.current["id"] != run_id or not self.current["active"]:
            raise ControlError("현재 UI에서 관리 중인 실행을 찾을 수 없어요.")
        return self.current

    def _marker(self):
        try:
            return (self.setup / "active-run").read_text().strip() or None
        except FileNotFoundError:
            return None

    def _spawn(self, run, resume):
        self.current = run
        self.stop_requested = threading.Event()
        self.ground_control_thread = None
        self.last_update = self.last_persisted = self.last_track_sample = 0.0
        self.display_position = None
        self.track_pending.clear()
        self.return_pending = False
        self.thread = threading.Thread(target=self._operate, args=(run, resume), daemon=True)
        self.thread.start()

    def _telemetry_is_current(self):
        return bool(self.current and self.current["active"] and time.monotonic() - self.last_update < 7)

    def _can_return(self):
        telemetry = (self.current or {}).get("telemetry") or {}
        return bool(
            self.worker and self._telemetry_is_current() and telemetry.get("can_return")
            and not self.return_pending and not self.stop_requested.is_set()
        )

    def _schedule_write(self):
        # Called with guard held. At most one routine save can be in flight.
        if self.write_thread and self.write_thread.is_alive():
            return
        self.write_thread = threading.Thread(target=self._write_run, daemon=True)
        self.write_thread.start()

    def _write_run(self, *, required=False):
        # Serialize checkpoints and routine writes. Never wait for MySQL with guard held.
        with self.write_lock:
            with self.guard:
                run = dict(self.current)
                points = tuple(self.track_pending)
            try:
                self.store.update(run, points, require_active=required)
            except (pymysql.MySQLError, LookupError) as error:
                if required:
                    raise PreflightError("authorization_saved") from error
                LOG.exception("Could not persist simulator run %s.", run["id"])
            else:
                saved_points = set(points)
                with self.guard:
                    if self.current["id"] == run["id"]:
                        while self.track_pending and self.track_pending[0] in saved_points:
                            self.track_pending.popleft()
                        self.last_persisted = time.monotonic()
                        if not run["active"]:
                            self.final_write_pending = False

    def _claim_run(self):
        runs = self.setup / "runs"
        runs.mkdir(parents=True, exist_ok=True)
        directory = Path(tempfile.mkdtemp(prefix=datetime.now().strftime("%Y%m%d-%H%M%S-"), dir=runs))
        marker = directory / "owner"
        marker.write_text(f"{directory}\n", encoding="utf-8")
        try:
            os.link(marker, self.setup / "active-run")
        except FileExistsError as exc:
            raise ControlError("다른 시뮬레이션이 이미 실행 중이에요.") from exc
        finally:
            marker.unlink()
        return str(directory)

    def _open_gazebo(self, logs, finished, ready, *, lightweight):
        if self._marker() != logs or finished.is_set():
            return
        try:
            gui = open_gazebo_view(self.launcher, logs, finished, lightweight=lightweight)
        except (OSError, subprocess.SubprocessError):
            LOG.warning("Could not open the Gazebo view for %s", logs, exc_info=True)
            gui = None
        if gui is not None:
            if self._marker() == logs and not finished.is_set():
                ready.touch()
            gui.wait()
        if self._marker() == logs and not finished.is_set():
            ready.with_suffix(".error").touch()

    def _open_ground_control(self, logs, finished, lightweight):
        if self._marker() != logs or finished.is_set():
            return
        ground_control = open_ground_control(logs, lightweight=lightweight)
        if ground_control is not None:
            while self._marker() == logs and not finished.wait(1):
                ground_control.poll()
            stop_ground_control(ground_control)

    def _operate(self, run, resume):
        worker = runtime = capture = None
        failure = None
        failed_step = None
        owned_logs = run["log_dir"] if resume else None
        desktop_requested = not resume and os.environ.get("MARITIME_DESKTOP_VIEWS", "1") != "0"
        gazebo_gui = False
        software_rendering = True
        high_quality = False
        try:
            prior_check = (run.get("telemetry") or {}).get("preflight")
            if resume and prior_check and prior_check["stage"] == "checking":
                raise PreflightError(prior_check["step"], "준비 점검 중 웹 서버가 종료되어 이륙을 취소했어요.")
            if not resume:
                owned_logs = self._claim_run()
                with self.guard:
                    run.update(phase="waiting", log_dir=owned_logs)
                self._write_run()
                prepared = subprocess.run([self.launcher, "exec", "python3", "-B", str(ROOT / "rendering.py")],
                                          capture_output=True, text=True, timeout=RENDER_PREPARATION_TIMEOUT)
                if prepared.returncode:
                    LOG.warning("Runtime preparation for run %s: %s", run["id"], (prepared.stderr or prepared.stdout).strip()[-550:])
                    raise PreflightError("docker_ready")
                try:
                    probe = json.loads(prepared.stdout.strip().splitlines()[-1])
                    high_quality = probe["hardware"]
                    renderer = probe["renderer"]
                except (IndexError, KeyError, TypeError, ValueError) as error:
                    raise PreflightError("docker_ready", "실행 환경의 그래픽 점검 결과를 읽을 수 없어요.") from error
                software_rendering = not high_quality
                gazebo_gui = desktop_requested and os.environ.get("MARITIME_GAZEBO_GUI", "1") != "0"
                with self.guard:
                    telemetry = run["telemetry"]
                    run["telemetry"] = {**telemetry, "preflight": {
                        **telemetry["preflight"], "desktop_required": gazebo_gui,
                        "software_rendering": software_rendering, "renderer": renderer,
                        "hardware_camera": high_quality,
                    }}
            if self.stop_requested.is_set():
                return
            if self._marker() != owned_logs:
                raise ControlError("시뮬레이터 실행이 바뀌었어요.")
            if resume and prior_check:
                high_quality = prior_check.get("hardware_camera", False)
                software_rendering = prior_check.get("software_rendering", True)
            if desktop_requested:
                # Let the desktop app load its Qt plugins before PX4 arms or enters cruise.
                self.ground_control_thread = threading.Thread(
                    target=self._open_ground_control, args=(owned_logs, self.stop_requested, software_rendering),
                    daemon=True,
                )
                self.ground_control_thread.start()
            capture = PatrolCapture(self.launcher, self.capture_directory, run["id"], owned_logs,
                                    model=self.capture_weights, high_quality=high_quality)
            if not resume:
                if prior_check["capture_required"]:
                    self._set_preflight("model_ready", passed=("docker_ready",))
                    try:
                        capture.warmup(self.stop_requested)
                    except CapturePreparationError as error:
                        raise PreflightError(error.step) from error
                    if self.stop_requested.is_set():
                        return
                self._set_preflight("gazebo_ready", passed=("docker_ready",))
                runtime_command = [self.launcher, "exec", "python3", "-B", str(ROOT / "sim_runtime.py"), owned_logs]
                if software_rendering:
                    runtime_command.append("--software-rendering")
                with (Path(owned_logs) / "runtime.log").open("ab") as log:
                    runtime = subprocess.Popen(
                        runtime_command,
                        stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT,
                    )
            if self.stop_requested.is_set():
                return
            if self._marker() != owned_logs:
                raise ControlError("시뮬레이터 실행이 바뀌었어요.")
            args = [self.launcher, "exec", "env", f"GZ_IP={GAZEBO_LOCAL_IP}", "python3", str(ROOT / "ros_agent.py"),
                    str(run["north"]), str(run["east"]), str(run["altitude"])]
            desktop_ready = None
            if resume:
                args.append("--observe")
            elif gazebo_gui:
                desktop_ready = Path(owned_logs) / "desktop.ready"
                args.extend(["--desktop-ready", str(desktop_ready)])
            if software_rendering:
                args.append("--paced-camera")
            if resume and (pinned := (run.get("telemetry") or {}).get("preflight", {}).get("weights_path")):
                capture.weights = Path(pinned)
            with (Path(owned_logs) / "console.log").open("ab") as diagnostic:
                worker = subprocess.Popen(
                    args, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=diagnostic
                )
                with self.guard:
                    self.worker = worker
                self._listen(worker, capture, runtime, owned_logs, desktop_ready,
                             prepare=not resume, lightweight_gui=software_rendering)
        except (ControlError, OSError, subprocess.SubprocessError) as exc:
            LOG.warning("Simulator run %s ended: %s", run["id"], exc)
            failure = str(exc)[:550]
            if isinstance(exc, PreflightError):
                failed_step = exc.step
            elif (preflight := (run.get("telemetry") or {}).get("preflight")) and preflight["stage"] == "checking":
                failed_step = preflight["step"]
                if isinstance(exc, subprocess.TimeoutExpired):
                    failure = CHECK_MESSAGES[failed_step]
        finally:
            self.stop_requested.set()
            capture_summary = None
            if capture is not None:
                capture.close()
                enabled = self.capture_enabled is None or self.capture_enabled()
                capture_summary = capture.diagnostics(enabled=enabled, final=True)
            if owned_logs and self._marker() == owned_logs:
                try:
                    subprocess.run([self.launcher, "stop"], capture_output=True, timeout=STOP_TIMEOUT, check=True)
                    if self._marker() == owned_logs:
                        failure = failure or "시뮬레이터 종료를 확인하지 못했어요."
                except (OSError, subprocess.SubprocessError) as exc:
                    LOG.warning("Could not stop simulator run %s: %s", run["id"], exc)
                    failure = failure or "시뮬레이터 종료 요청에 실패했어요."
            if runtime is not None and runtime.poll() is None:
                runtime.terminate()
                try:
                    runtime.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    runtime.kill()
                    runtime.wait()
            if owned_logs:
                preview = preview_path(owned_logs)
                try:
                    preview.unlink(missing_ok=True)
                    preview.with_suffix(".tmp").unlink(missing_ok=True)
                except OSError:
                    LOG.warning("Could not remove the camera preview for run %s.", run["id"], exc_info=True)
            if worker is not None:
                if worker.poll() is None:
                    worker.terminate()
                    try:
                        worker.wait(timeout=3)
                    except subprocess.TimeoutExpired:
                        worker.kill()
                        worker.wait()
                worker.stdin.close()
                worker.stdout.close()
            if self.ground_control_thread is not None:
                self.ground_control_thread.join(timeout=10)
            with self.guard:
                self.worker = None
                self.return_pending = False
                if failure:
                    run.update(phase="failed", message=failure)
                elif run["phase"] != "landed":
                    run.update(phase="stopped", message="시뮬레이션을 종료했어요.")
                run["active"] = False
                if capture_summary:
                    run["telemetry"] = {**(run["telemetry"] or {}), "capture": capture_summary}
                if (preflight := (run.get("telemetry") or {}).get("preflight")) and (
                    failed_step or preflight["stage"] == "checking"
                ):
                    run["telemetry"] = {
                        **run["telemetry"],
                        "preflight": {**preflight, "stage": "failed" if failure else "cancelled",
                                      "step": failed_step or preflight["step"]},
                    }
                self.final_write_pending = True
            self._write_run()

    def _listen(self, worker, capture, runtime, logs, desktop_ready, *, prepare, lightweight_gui):
        buffer = b""
        launch_gazebo = desktop_ready is not None
        deadline = time.monotonic() + WORLD_TIMEOUT
        arming_deadline = None
        last_failsafe = None
        while not self.stop_requested.is_set():
            if prepare and desktop_ready is not None and desktop_ready.with_suffix(".error").exists():
                raise PreflightError("desktop_ready")
            if prepare and time.monotonic() >= deadline:
                raise PreflightError(self.current["telemetry"]["preflight"]["step"])
            if arming_deadline is not None and time.monotonic() >= arming_deadline:
                raise PreflightError("px4_checks_ready", "PX4 시동 확인을 받지 못해 시작을 중단했어요.")
            if runtime is not None and runtime.poll() is not None:
                raise ControlError("시뮬레이터가 종료됐어요. runtime.log와 구성 요소 로그를 확인해 주세요.")
            if not select.select([worker.stdout], [], [], 0.5)[0]:
                continue
            chunk = os.read(worker.stdout.fileno(), 8192)
            if not chunk:
                if self.stop_requested.is_set():
                    return
                raise ControlError("ROS 2 연결이 종료됐어요. 실행 로그의 console.log를 확인해 주세요.")
            buffer += chunk
            while b"\n" in buffer:
                line, buffer = buffer.split(b"\n", 1)
                try:
                    event = json.loads(line)
                except (ValueError, UnicodeError):
                    continue
                if not isinstance(event, dict):
                    continue
                if event.get("type") == "position":
                    with self.guard:
                        self.display_position = event["data"]
                    continue
                if event.get("type") == "error":
                    raise ControlError(event["message"])
                if event.get("type") == "world_ready" and prepare:
                    self._set_preflight("px4_ready", passed=("gazebo_ready",))
                    deadline = time.monotonic() + PREPARATION_TIMEOUT
                if event.get("type") == "preflight_rejected":
                    step = event.get("step")
                    step = step if step in FLIGHT_CHECKS else "px4_checks_ready"
                    if arming_deadline is None or time.monotonic() >= deadline:
                        raise PreflightError(step, "이륙 승인 전에 PX4 준비 상태를 다시 확인하지 못했어요.")
                    # The worker rejected authorization before sending ARM. Require a fresh check.
                    self._set_preflight(step, recheck=True)
                    prepare = True
                    arming_deadline = None
                    continue
                if event.get("type") == "telemetry":
                    telemetry = event["data"]
                    enabled = self.capture_enabled is None or self.capture_enabled()
                    telemetry["capture"] = capture.diagnostics(telemetry, enabled)
                    self._apply(telemetry)
                    phase = telemetry["phase"]
                    if phase == "failsafe" and telemetry.get("message"):
                        last_failsafe = telemetry["message"]
                    if not self.stop_requested.is_set():
                        if launch_gazebo and telemetry.get("position_valid"):
                            launch_gazebo = False
                            threading.Thread(
                                target=self._open_gazebo, args=(logs, self.stop_requested, desktop_ready),
                                kwargs={"lightweight": lightweight_gui}, daemon=True,
                            ).start()
                    if prepare:
                        if self.stop_requested.is_set():
                            return
                        prepare = not self._check_preflight(worker, capture, telemetry)
                        if prepare:
                            continue
                        arming_deadline = time.monotonic() + ARMING_TIMEOUT
                    if arming_deadline is not None:
                        if telemetry.get("armed"):
                            arming_deadline = None
                        elif phase == "failed":
                            raise PreflightError("px4_checks_ready", telemetry.get("message"))
                    if phase in ("disarmed", "failed"):
                        raise ControlError(telemetry.get("message") or last_failsafe
                                           or "임무 도중 PX4 시동이 해제되어 실행을 종료했어요.")
                    if not self.stop_requested.is_set():
                        capture.update(telemetry, enabled)

    def _check_preflight(self, worker, capture, telemetry):
        preflight = self.current["telemetry"]["preflight"]
        flight_checks = FLIGHT_CHECKS if preflight["desktop_required"] else FLIGHT_CHECKS[:-1]
        if telemetry.get("armed"):
            raise PreflightError("px4_checks_ready", "준비 점검 중 기체의 시동이 감지되어 시작을 중단했어요.")
        step = telemetry.get("startup_step")
        if step != "ready":
            if step in flight_checks:
                self._set_preflight(step, passed=flight_checks[:flight_checks.index(step)])
            return False
        if preflight["capture_required"]:
            try:
                step = capture.preflight_step()
            except CapturePreparationError as error:
                self._set_preflight(error.step, passed=flight_checks)
                raise PreflightError(error.step) from error
            if step:
                self._set_preflight(step, passed=flight_checks + CAPTURE_CHECKS[:CAPTURE_CHECKS.index(step)])
                return False
            flight_checks += CAPTURE_CHECKS
        with self.guard:
            if self.stop_requested.is_set():
                return False
            if self._marker() != self.current["log_dir"]:
                raise PreflightError("authorization_saved", "현재 백엔드가 관리하는 시뮬레이터를 확인하지 못했어요.")
        self._set_preflight("authorization_saved", passed=flight_checks + ("authorization_saved",),
                            approved=True, weights=capture.weights)
        if preflight["capture_required"]:
            try:
                if step := capture.preflight_step():
                    raise PreflightError(step)
            except CapturePreparationError as error:
                raise PreflightError(error.step) from error
        with self.guard:
            if self.stop_requested.is_set():
                return False
            if self._marker() != self.current["log_dir"]:
                raise PreflightError("authorization_saved", "현재 백엔드가 관리하는 시뮬레이터를 확인하지 못했어요.")
            try:
                worker.stdin.write(b'{"action":"authorize_takeoff"}\n')
                worker.stdin.flush()
            except (OSError, ValueError) as error:
                raise PreflightError("authorization_saved", "이륙 승인 신호를 PX4에 보낼 수 없어요.") from error
        return True

    def _set_preflight(self, step, *, passed=(), approved=False, weights=None, recheck=False):
        # The routine writer must not save an approval before the required checkpoint.
        with self.write_lock if approved else nullcontext():
            with self.guard:
                if self.stop_requested.is_set():
                    return
                previous = self.current["telemetry"]
                telemetry = dict(previous)
                milestones = dict(telemetry.get("milestones", {}))
                timestamp = datetime.now(timezone.utc).isoformat()
                for item in passed:
                    milestones.setdefault(item, timestamp)
                telemetry["milestones"] = milestones
                telemetry["preflight"] = {**telemetry["preflight"], "step": step}
                if approved:
                    telemetry["preflight"].update(
                        stage="approved", approved_at=timestamp, weights_path=str(weights) if weights else None,
                    )
                if recheck:
                    telemetry["preflight"].update(stage="checking")
                    telemetry["preflight"].pop("approved_at", None)
                    telemetry["preflight"].pop("weights_path", None)
                    milestones.pop("authorization_saved", None)
                if telemetry == previous:
                    return
                self.current["telemetry"] = telemetry
                if not approved:
                    self._schedule_write()
                    return
            try:
                self._write_run(required=True)
            except PreflightError:
                with self.guard:
                    self.current["telemetry"] = previous
                raise

    def _apply(self, data):
        with self.guard:
            if self.stop_requested.is_set():
                return
            previous = self.current["phase"]
            telemetry = self.current["telemetry"] or {}
            observed = set(telemetry.get("observed_phases", ()))
            milestones = dict(telemetry.get("milestones", {}))
            received = datetime.now(timezone.utc)
            timestamp = received.isoformat()
            if data.get("nav") is not None:
                milestones.setdefault("px4_ready", timestamp)
            if data.get("position_ready"):
                milestones.setdefault("position_ready", timestamp)
            if data["phase"] in FLIGHT_STEPS:
                observed.add(data["phase"])
                milestones.setdefault(data["phase"], timestamp)
            if data["fixed_wing"] and not data["transitioning"]:
                observed.add("transition")
                milestones.setdefault("transition", timestamp)
            data["observed_phases"] = sorted(observed)
            data["milestones"] = milestones
            if "preflight" in telemetry:
                data["preflight"] = telemetry["preflight"]
            now = time.monotonic()
            self.last_update = now if data.get("fresh") else 0.0
            track_position = "preflight" not in telemetry or data.get("armed") or "takeoff" in observed
            if track_position and self.last_update and data.get("position_valid") and now - self.last_track_sample >= TRACK_SAMPLE_SECONDS:
                position = tuple(data.get(axis) for axis in ("north", "east", "altitude"))
                if all(isinstance(value, (int, float)) and math.isfinite(value) for value in position):
                    received_at = received.replace(tzinfo=None)
                    self.track_pending.append((received_at, *position))
                    self.last_track_sample = now
            if data.get("return_response"):
                self.return_pending = False
            self.current.update(phase=data["phase"], telemetry=data, message=data.get("message"))
            if previous != data["phase"] or milestones != telemetry.get("milestones") or now - self.last_persisted >= 4:
                self._schedule_write()
