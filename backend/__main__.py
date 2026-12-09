import logging
import os
import subprocess
import sys

import uvicorn

from .camera_relay import RELAY_PORT_OFFSET


def main():
    port = int(os.environ.get("MARITIME_PORT", "8765"))
    relay = None
    if 0 < port <= 65535 - RELAY_PORT_OFFSET:
        try:
            relay = subprocess.Popen([sys.executable, "-B", "-m", "backend.camera_relay",
                                      "--console-port", str(port), "--console-pid", str(os.getpid())],
                                     start_new_session=True)
        except OSError:
            logging.getLogger(__name__).warning("Could not start the camera relay", exc_info=True)

    try:
        uvicorn.run("backend.app:app", host="127.0.0.1", port=port, timeout_graceful_shutdown=5)
    finally:
        if relay is not None and relay.poll() is None:
            relay.terminate()
            try:
                relay.wait(timeout=3)
            except subprocess.TimeoutExpired:
                relay.kill()
                relay.wait()


if __name__ == "__main__":
    main()
