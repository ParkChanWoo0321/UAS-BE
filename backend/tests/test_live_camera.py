import json
from math import isnan
import os
import struct
import tempfile
import time
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from backend.live_camera import (
    FRAME_TIMEOUT, _write_jpeg, detection_events, preview_events, preview_path, preview_stream,
    read_preview, readable_preview_path,
)


class LiveCameraTests(unittest.IsolatedAsyncioTestCase):
    def test_preview_reads_docker_output_when_host_frame_is_unavailable(self):
        with tempfile.TemporaryDirectory() as directory, patch.dict(os.environ, {"MARITIME_PREVIEW_ROOT": directory}):
            log_dir = Path(directory) / "run"
            log_dir.mkdir()
            host = preview_path(log_dir)
            local = log_dir / "live-camera.jpg"
            self.assertEqual(readable_preview_path(log_dir), host)
            local.write_bytes(b"docker")
            self.assertEqual(readable_preview_path(log_dir), local)
            host.write_bytes(b"native")
            self.assertEqual(readable_preview_path(log_dir), host)
            stale = time.time() - FRAME_TIMEOUT - 1
            os.utime(host, (stale, stale))
            self.assertEqual(readable_preview_path(log_dir), local)

    def test_jpeg_keeps_source_time_when_camera_pose_is_unavailable(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "camera.jpg"
            _write_jpeg(path, b"\xff\xd8\xff\xd9", None, 123_000_000)
            frame = path.read_bytes()
            marker, roll, pitch, yaw, source = struct.unpack(">4s3fI", frame[6:26])
            self.assertEqual((marker, source, frame[26:]), (b"ALT1", 123, b"\xff\xd9"))
            self.assertTrue(all(map(isnan, (roll, pitch, yaw))))

    async def test_detection_stream_clears_when_patrol_ends_and_closes_with_run(self):
        async def read_file(read, *args):
            return read(*args)

        with tempfile.TemporaryDirectory() as directory, patch("backend.live_camera.asyncio.to_thread", read_file):
            path = Path(directory) / "detections.json"
            sample = {"source_ms": 123, "received_ms": time.time_ns() // 1_000_000,
                      "boxes": [{"x": .1, "y": .2, "width": .3, "height": .4, "confidence": .86}]}
            path.write_text(json.dumps(sample))
            state = True, path
            simulator = SimpleNamespace(camera_detections=lambda _: state)
            events = detection_events(simulator, 7)
            try:
                self.assertEqual(await anext(events), b": detections\n\n")
                self.assertEqual(json.loads((await anext(events))[6:]), sample)
                state = True, None
                self.assertEqual(json.loads((await anext(events))[6:])["boxes"], [])
                state = False, None
                self.assertEqual(await anext(events), b"event: ended\ndata: ended\n\n")
            finally:
                await events.aclose()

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
