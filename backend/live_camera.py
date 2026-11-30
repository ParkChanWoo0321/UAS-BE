"""Relay the latest ROS camera frame to the web console."""

import asyncio
from base64 import b64encode
import os
import time


FRAME_NAME = "live-camera.jpg"
FRAME_INTERVAL = 0.2
HIGH_QUALITY_FPS = 30
FRAME_TIMEOUT = 3


def read_preview(simulator, run_id, previous_stamp):
    active, path, *quality = simulator.camera_preview(run_id)
    interval = 1 / HIGH_QUALITY_FPS if quality and quality[0] else FRAME_INTERVAL
    if active and path is not None:
        try:
            with path.open("rb") as frame:
                stamp = os.fstat(frame.fileno()).st_mtime_ns
                if 0 <= time.time_ns() - stamp < FRAME_TIMEOUT * 1_000_000_000:
                    return active, stamp, None if stamp == previous_stamp else frame.read(), interval
        except OSError:
            pass
    return active, None, None, interval


async def preview_events(simulator, run_id):
    stamp = None
    heartbeat = time.monotonic()
    yield b": camera\n\n"
    while True:
        started = time.monotonic()
        active, newest, jpeg, interval = await asyncio.to_thread(read_preview, simulator, run_id, stamp)
        if not active:
            yield b"event: ended\ndata: ended\n\n"
            return
        if jpeg:
            yield b"event: frame\ndata: " + b64encode(jpeg) + b"\n\n"
            heartbeat = time.monotonic()
        elif newest is None and stamp is not None:
            yield b"event: stalled\ndata: stalled\n\n"
        elif time.monotonic() - heartbeat >= 10:
            yield b": camera\n\n"
            heartbeat = time.monotonic()
        stamp = newest
        await asyncio.sleep(max(0, started + interval - time.monotonic()))


def publish_preview(output, topic, *, high_quality=False):
    import cv2
    from cv_bridge import CvBridge
    import rclpy
    from rclpy.qos import QoSProfile, ReliabilityPolicy
    from sensor_msgs.msg import Image

    bridge = CvBridge()
    temporary = output.with_suffix(".tmp")
    interval = 1 / HIGH_QUALITY_FPS if high_quality else FRAME_INTERVAL
    quality = [cv2.IMWRITE_JPEG_QUALITY, 90 if high_quality else 75]
    next_frame = 0.0

    def receive(message):
        nonlocal next_frame
        now = time.monotonic()
        if now < next_frame:
            return
        next_frame = max(now, next_frame + interval) if next_frame else now + interval
        image = bridge.imgmsg_to_cv2(message, desired_encoding="bgr8")
        written, jpeg = cv2.imencode(".jpg", image, quality)
        if written:
            temporary.write_bytes(jpeg.tobytes())
            temporary.replace(output)

    rclpy.init()
    node = rclpy.create_node("maritime_live_camera")
    profile = QoSProfile(depth=1, reliability=ReliabilityPolicy.BEST_EFFORT)
    node.create_subscription(Image, topic, receive, profile)
    try:
        rclpy.spin(node)
    except (KeyboardInterrupt, rclpy.executors.ExternalShutdownException):
        pass
    finally:
        node.destroy_node()
        rclpy.try_shutdown()
        temporary.unlink(missing_ok=True)
        output.unlink(missing_ok=True)


if __name__ == "__main__":
    from pathlib import Path
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("topic")
    parser.add_argument("--high-quality", action="store_true")
    args = parser.parse_args()
    publish_preview(args.output, args.topic, high_quality=args.high_quality)
