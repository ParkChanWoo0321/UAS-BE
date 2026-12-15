"""Serve the active simulator's camera without the console's database or flight controller."""

import argparse
import asyncio
import errno
import os
from pathlib import Path
import socket
import time
from typing import Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.responses import StreamingResponse
import uvicorn

from .live_camera import display_preview_path, preview_stream, readable_preview_path
from .runtime_paths import runtime_root


RELAY_PORT_OFFSET = 1000
LOOPBACK = "127.0.0.1"
DISPLAY_MAX_AGE_NS = 350_000_000


class ActiveCamera:
    def __init__(self, setup, *, display=False):
        self.marker = setup / "active-run"
        self.runs = (setup / "runs").resolve()
        self.display = display

    def camera_preview(self, key):
        try:
            marked = Path(self.marker.read_text(encoding="utf-8").strip())
            directory = marked.resolve(strict=True)
        except (OSError, ValueError, RuntimeError):
            return False, None, False
        if (not marked.is_absolute() or marked.name != key or directory.name != key
                or directory.parent != self.runs or not directory.is_dir()):
            return False, None, False
        full = readable_preview_path(directory)
        if self.display:
            compact = display_preview_path(full)
            try:
                stamp = compact.stat().st_mtime_ns
                if 0 <= time.time_ns() - stamp < DISPLAY_MAX_AGE_NS:
                    return True, compact, True
            except OSError:
                pass
        # The publisher sets the frame rate. Poll fast enough for either camera profile.
        return True, full, True


def create_app(console_port, setup=None):
    setup = Path(setup) if setup is not None else runtime_root()
    cameras = {"full": ActiveCamera(setup), "display": ActiveCamera(setup, display=True)}
    origins = [f"http://{host}:{console_port}" for host in (LOOPBACK, "localhost")]
    app = FastAPI(openapi_url=None, docs_url=None, redoc_url=None)
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=[LOOPBACK, "localhost"])
    app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["GET"])

    @app.get("/camera/{key}")
    def stream(key: str, request: Request, variant: Literal["full", "display"] = "full"):
        origin = request.headers.get("origin")
        if origin is not None and origin not in origins:
            raise HTTPException(403)
        camera = cameras[variant]
        if not camera.camera_preview(key)[0]:
            raise HTTPException(404)
        return StreamingResponse(preview_stream(camera, key), media_type="application/octet-stream",
                                 headers={"Cache-Control": "no-store"})

    return app


async def serve(console_port, console_pid):
    port = console_port + RELAY_PORT_OFFSET
    server = uvicorn.Server(uvicorn.Config(create_app(console_port), host=LOOPBACK, port=port,
                                          proxy_headers=False, access_log=False,
                                          timeout_graceful_shutdown=1))
    loop = asyncio.get_running_loop()
    owner = None
    if console_pid is not None:
        try:
            owner = os.pidfd_open(console_pid)
        except ProcessLookupError:
            return

        def owner_exited():
            loop.remove_reader(owner)
            server.should_exit = True

        loop.add_reader(owner, owner_exited)

    try:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as listener:
            listener.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            deadline = loop.time() + 3
            while not server.should_exit:
                try:
                    listener.bind((LOOPBACK, port))
                except OSError as error:
                    if error.errno != errno.EADDRINUSE or loop.time() >= deadline:
                        raise
                    await asyncio.sleep(0.15)
                else:
                    await server.serve(sockets=[listener])
                    break
    finally:
        if owner is not None:
            loop.remove_reader(owner)
            os.close(owner)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--console-port", type=int, default=8765)
    parser.add_argument("--console-pid", type=int)
    args = parser.parse_args()
    if not 0 < args.console_port <= 65535 - RELAY_PORT_OFFSET:
        parser.error("console port must leave room for the camera relay port")
    if args.console_pid is not None and args.console_pid <= 0:
        parser.error("console PID must be positive")
    try:
        asyncio.run(serve(args.console_port, args.console_pid))
    except OSError as error:
        parser.exit(1, f"Camera relay unavailable: {error}\n")


if __name__ == "__main__":
    main()
