"""Track process groups for a native simulation without a systemd user scope."""

from contextlib import suppress
import fcntl
import os
from pathlib import Path
import signal
import subprocess
import sys


def start_time(pid):
    try:
        fields = Path(f"/proc/{pid}/stat").read_text().rsplit(")", 1)[1].split()
    except FileNotFoundError:
        return None
    return fields[19]


def signal_group(pid, sig):
    with suppress(ProcessLookupError):
        os.killpg(pid, sig)


def execute(command, directory, marker):
    with (directory / "lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if marker.read_text().strip() != str(directory.parent):
            return 1
        process = subprocess.Popen(command, start_new_session=True)
        record = directory / str(process.pid)
        record.write_text(start_time(process.pid) or "")
    for sig in (signal.SIGINT, signal.SIGTERM):
        signal.signal(sig, lambda received, _frame: signal_group(process.pid, received))
    try:
        code = process.wait()
        return code if code >= 0 else 128 - code
    finally:
        signal_group(process.pid, signal.SIGTERM)
        record.unlink(missing_ok=True)


def stop(directory, marker):
    with (directory / "lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if not marker.is_file() or marker.read_text().strip() != str(directory.parent):
            return
        for record in directory.iterdir():
            if not record.name.isdecimal():
                continue
            pid = int(record.name)
            with suppress(FileNotFoundError):
                if start_time(pid) == record.read_text():
                    signal_group(pid, signal.SIGTERM)
        marker.unlink()


if __name__ == "__main__":
    run_dir, marker_path, operation, *command = sys.argv[1:]
    process_dir = Path(run_dir) / "process-groups"
    process_dir.mkdir(mode=0o700, exist_ok=True)
    if operation == "stop":
        stop(process_dir, Path(marker_path))
    else:
        sys.exit(execute(command, process_dir, Path(marker_path)))
