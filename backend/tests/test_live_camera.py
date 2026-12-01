import os
import struct
import tempfile
import time
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from backend.live_camera import FRAME_TIMEOUT, preview_events, preview_stream, read_preview


class LiveCameraTests(unittest.IsolatedAsyncioTestCase):
    async def test_event_carries_frame_time_and_expires_when_the_camera_stalls(self):
        async def read_frame(read, *args):
            return read(*args)

        with tempfile.TemporaryDirectory() as directory, patch("backend.live_camera.asyncio.to_thread", read_frame):
            path = Path(directory) / "camera.jpg"
            path.write_bytes(b"jpeg")
            simulator = SimpleNamespace(camera_preview=lambda _: (True, path, True))
            frames = preview_events(simulator, 7)
            try:
                self.assertEqual(await anext(frames), b": camera\n\n")
                stamp = path.stat().st_mtime_ns // 1_000_000
                self.assertEqual(await anext(frames), f"event: frame\nid: {stamp}\ndata: anBlZw==\n\n".encode())

                expired = time.time() - FRAME_TIMEOUT - 1
                os.utime(path, (expired, expired))
                self.assertEqual(await anext(frames), b"event: stalled\ndata: stalled\n\n")
            finally:
                await frames.aclose()

    def test_unchanged_frame_is_not_sent_again(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "camera.jpg"
            path.write_bytes(b"jpeg")
            simulator = SimpleNamespace(camera_preview=lambda _: (True, path, True))
            stamp = path.stat().st_mtime_ns
            self.assertEqual(read_preview(simulator, 7, stamp)[:3], (True, stamp, None))

    async def test_binary_stream_sends_jpeg_without_base64(self):
        async def read_frame(read, *args):
            return read(*args)

        with tempfile.TemporaryDirectory() as directory, patch("backend.live_camera.asyncio.to_thread", read_frame):
            path = Path(directory) / "camera.jpg"
            path.write_bytes(b"jpeg")
            simulator = SimpleNamespace(camera_preview=lambda _: (True, path, True))
            frames = preview_stream(simulator, 7)
            try:
                self.assertEqual(await anext(frames), struct.pack(">QI", 0, 0))
                stamp = path.stat().st_mtime_ns // 1_000_000
                self.assertEqual(await anext(frames), struct.pack(">QI", stamp, 4))
                self.assertEqual(await anext(frames), b"jpeg")
            finally:
                await frames.aclose()
