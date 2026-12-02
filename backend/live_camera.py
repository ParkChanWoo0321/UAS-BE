"""Relay the latest Gazebo camera frame to the web console."""

import asyncio
from base64 import b64encode
from collections import deque
import json
from math import asin, atan2, hypot, isfinite
import os
from pathlib import Path
import signal
import struct
from threading import Condition, Lock, Thread, current_thread, main_thread
import time


FRAME_NAME = "live-camera.jpg"
FRAME_INTERVAL = 0.2
HIGH_QUALITY_FPS = 30
HIGH_QUALITY_POLL_INTERVAL = 1 / 120
DISPLAY_SIZE = (1024, 576)
FRAME_TIMEOUT = 2.5
DETECTION_POLL_INTERVAL = 0.10
DETECTION_MAX_AGE_MS = 1800
CAMERA_IMU_TOPIC = "/world/sea_mission/model/standard_vtol_gimbal_0/link/camera_link/sensor/camera_imu/imu"
IMU_MATCH_NS = 12_000_000


def _sensor_time(message):
    stamp = message.header.stamp
    return stamp.sec * 1_000_000_000 + stamp.nsec


class CameraOrientation:
    def __init__(self):
        self.samples = deque(maxlen=64)
        self.lock = Lock()

    def receive(self, message):
        if not message.HasField("orientation"):
            return
        orientation = message.orientation
        stamp = _sensor_time(message)
        quaternion = orientation.x, orientation.y, orientation.z, orientation.w
        with self.lock:
            if self.samples and stamp < self.samples[-1][0] - IMU_MATCH_NS:
                self.samples.clear()
            self.samples.append((stamp, quaternion))

    def nearest(self, stamp):
        with self.lock:
            sample = min(self.samples, key=lambda item: abs(item[0] - stamp), default=None)
        if sample is None or abs(sample[0] - stamp) > IMU_MATCH_NS:
            return None
        norm = hypot(*sample[1])
        if not isfinite(norm) or norm < 1e-6:
            return None
        x, y, z, w = (value / norm for value in sample[1])
        return (atan2(2 * (w*x + y*z), 1 - 2 * (x*x + y*y)),
                asin(max(-1, min(1, 2 * (w*y - z*x)))),
                atan2(2 * (w*z + x*y), 1 - 2 * (y*y + z*z)))


def _write_jpeg(path, jpeg, angles, source_stamp):
    data = memoryview(jpeg).cast("B")
    if data[:2] != b"\xff\xd8":
        path.write_bytes(data)
        return
    if angles is None:
        angles = (float("nan"),) * 3
    simulated_ms = (source_stamp // 1_000_000) % (1 << 32)
    marker = struct.pack(">2sH4s3fI", b"\xff\xef", 22, b"ALT1", *angles, simulated_ms)
    with path.open("wb") as frame:
        frame.write(data[:2])
        frame.write(marker)
        frame.write(data[2:])


def _publish_jpeg(path, pending, jpeg, angles, source_stamp, received):
    _write_jpeg(pending, jpeg, angles, source_stamp)
    os.utime(pending, ns=(received, received))
    pending.replace(path)


def _publish_display(path, pending, rgba, angles, source_stamp, received):
    height, width = rgba.shape[:2]
    roll, pitch = angles[:2] if angles is not None else (float("nan"), float("nan"))
    simulated_ms = (source_stamp // 1_000_000) % (1 << 32)
    header = struct.pack(">4sHH2fI", b"ALT2", width, height, roll, pitch, simulated_ms)
    with pending.open("wb") as frame:
        frame.write(header)
        frame.write(memoryview(rgba).cast("B"))
    os.utime(pending, ns=(received, received))
    pending.replace(path)


def preview_path(log_dir):
    directory = Path(log_dir)
    root = os.environ.get("MARITIME_PREVIEW_ROOT")
    if root:
        return Path(root) / f"{directory.name}-{FRAME_NAME}"
    return directory / FRAME_NAME


def readable_preview_path(log_dir):
    directory = Path(log_dir)
    preferred = preview_path(directory)
    local = directory / FRAME_NAME
    # A Docker launcher can write to the shared run directory without the host's RAM path.
    if preferred != local:
        try:
            age = time.time_ns() - preferred.stat().st_mtime_ns
            if 0 <= age < FRAME_TIMEOUT * 1_000_000_000:
                return preferred
        except OSError:
            pass
        if local.is_file():
            return local
    return preferred


def display_preview_path(full_path):
    path = Path(full_path)
    return path.with_name(f"{path.stem}-display.rgba")


def read_preview(simulator, run_id, previous_stamp):
    active, path, *quality = simulator.camera_preview(run_id)
    interval = HIGH_QUALITY_POLL_INTERVAL if quality and quality[0] else FRAME_INTERVAL
    if active and path is not None:
        try:
            with path.open("rb") as frame:
                stamp = os.fstat(frame.fileno()).st_mtime_ns
                if 0 <= time.time_ns() - stamp < FRAME_TIMEOUT * 1_000_000_000:
                    if previous_stamp is not None and stamp <= previous_stamp:
                        return active, previous_stamp, None, interval
                    return active, stamp, frame.read(), interval
        except OSError:
            pass
    return active, None, None, interval


async def preview_updates(simulator, run_id):
    stamp = None
    heartbeat = time.monotonic()
    yield "heartbeat", None, None
    while True:
        started = time.monotonic()
        active, newest, jpeg, interval = await asyncio.to_thread(read_preview, simulator, run_id, stamp)
        if not active:
            yield "ended", None, None
            return
        if jpeg:
            yield "frame", newest // 1_000_000, jpeg
            heartbeat = time.monotonic()
        elif newest is None and stamp is not None:
            yield "stalled", None, None
        elif time.monotonic() - heartbeat >= 10:
            yield "heartbeat", None, None
            heartbeat = time.monotonic()
        stamp = newest
        await asyncio.sleep(max(0, started + interval - time.monotonic()))


async def preview_events(simulator, run_id):
    async for event, timestamp, jpeg in preview_updates(simulator, run_id):
        if jpeg:
            header = f"event: frame\nid: {timestamp}\ndata: ".encode("ascii")
            yield header + b64encode(jpeg) + b"\n\n"
        elif event == "heartbeat":
            yield b": camera\n\n"
        else:
            yield f"event: {event}\ndata: {event}\n\n".encode("ascii")


async def preview_stream(simulator, run_id):
    # Each record is an 8-byte Unix time in ms and a 4-byte JPEG length, in network byte order.
    async for event, timestamp, jpeg in preview_updates(simulator, run_id):
        if event == "ended":
            return
        yield struct.pack(">QI", timestamp or 0, len(jpeg) if jpeg else 0)
        if jpeg:
            yield jpeg


def _read_detections(path):
    try:
        detection = json.loads(path.read_bytes())
        received = detection["received_ms"]
        if type(received) is int and 0 <= time.time_ns() // 1_000_000 - received < DETECTION_MAX_AGE_MS:
            return detection
    except (KeyError, OSError, TypeError, ValueError):
        pass
    return None


async def detection_events(simulator, run_id):
    previous = None
    yield b": detections\n\n"
    while True:
        active, path = simulator.camera_detections(run_id)
        if not active:
            yield b"event: ended\ndata: ended\n\n"
            return
        detection = await asyncio.to_thread(_read_detections, path) if path is not None else None
        if detection != previous:
            previous = detection
            if detection is None:
                detection = {"source_ms": None, "received_ms": time.time_ns() // 1_000_000, "boxes": []}
            message = json.dumps(detection, separators=(",", ":"))
            yield f"data: {message}\n\n".encode("ascii")
        await asyncio.sleep(DETECTION_POLL_INTERVAL)


def publish_preview(output, topic, *, high_quality=False):
    import cv2
    import numpy as np
    from gz.msgs10.image_pb2 import Image
    from gz.msgs10.imu_pb2 import IMU
    from gz.transport13 import Node

    temporary = output.with_suffix(".tmp")
    display = display_preview_path(output) if high_quality else None
    display_pending = display.with_suffix(".tmp") if display is not None else None
    quality = [cv2.IMWRITE_JPEG_QUALITY, 95 if high_quality else 75]
    next_frame = 0.0
    last_source_stamp = None
    condition = Condition()
    newest = None
    newest_display = None
    written_at = 0
    stopping = False
    orientation = CameraOrientation()

    def receive(message):
        nonlocal next_frame, last_source_stamp, newest
        now = time.monotonic()
        source_stamp = _sensor_time(message)
        with condition:
            if stopping or now < next_frame or source_stamp == last_source_stamp:
                return
            if not high_quality:
                next_frame = now + FRAME_INTERVAL
            last_source_stamp = source_stamp
            newest = message, time.time_ns(), source_stamp
            condition.notify_all()

    def encode():
        nonlocal newest, newest_display, written_at
        while True:
            with condition:
                condition.wait_for(lambda: stopping or newest is not None)
                if stopping:
                    return
                (message, received, source_stamp), newest = newest, None
            pixels = np.ndarray((message.height, message.width, 3), dtype=np.uint8, buffer=message.data,
                                strides=(message.step, 3, 1))
            image = cv2.cvtColor(pixels, cv2.COLOR_RGB2BGR)
            written, jpeg = cv2.imencode(".jpg", image, quality)
            if written:
                angles = orientation.nearest(source_stamp)
                with condition:
                    if received > written_at:
                        _publish_jpeg(output, temporary, jpeg, angles, source_stamp, received)
                        written_at = received
                        if display is not None:
                            newest_display = image, angles, source_stamp, received
                            condition.notify_all()

    def encode_display():
        nonlocal newest_display
        while True:
            with condition:
                condition.wait_for(lambda: stopping or newest_display is not None)
                if stopping:
                    return
                (image, angles, source_stamp, received), newest_display = newest_display, None
            try:
                resized = cv2.resize(image, DISPLAY_SIZE, interpolation=cv2.INTER_AREA)
                rgba = cv2.cvtColor(resized, cv2.COLOR_BGR2RGBA)
                _publish_display(display, display_pending, rgba, angles, source_stamp, received)
            except (OSError, cv2.error) as error:
                print(f"Could not publish camera display frame: {error}", flush=True)
                with condition:
                    condition.wait_for(lambda: stopping, timeout=1)

    def stop(*_):
        nonlocal stopping
        with condition:
            stopping = True
            condition.notify_all()

    # The simulation publishes RGB8. Two workers can encode different frames without queuing old ones.
    cv2.setNumThreads(2 if high_quality else 1)
    node = Node()
    node.subscribe(IMU, CAMERA_IMU_TOPIC, orientation.receive)
    if not node.subscribe(Image, topic, receive):
        raise RuntimeError(f"Could not subscribe to Gazebo camera {topic}")
    workers = [Thread(target=encode, daemon=True) for _ in range(2 if high_quality else 1)]
    if display is not None:
        workers.append(Thread(target=encode_display, daemon=True))
    previous_sigterm = signal.signal(signal.SIGTERM, stop) if current_thread() is main_thread() else None
    for worker in workers:
        worker.start()
    try:
        for worker in workers:
            worker.join()
    except KeyboardInterrupt:
        pass
    finally:
        stop()
        for worker in workers:
            worker.join()
        if previous_sigterm is not None:
            signal.signal(signal.SIGTERM, previous_sigterm)
        temporary.unlink(missing_ok=True)
        output.unlink(missing_ok=True)
        if display is not None:
            for path in (display_pending, display):
                try:
                    path.unlink(missing_ok=True)
                except OSError as error:
                    print(f"Could not remove camera display frame: {error}", flush=True)


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("topic")
    parser.add_argument("--high-quality", action="store_true")
    args = parser.parse_args()
    publish_preview(args.output, args.topic, high_quality=args.high_quality)
