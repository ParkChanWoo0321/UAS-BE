"""Relay the latest ROS camera frame to the web console."""

import asyncio
from base64 import b64encode
import os
import time


FRAME_NAME = "live-camera.jpg"
FRAME_INTERVAL = 0.2
FRAME_TIMEOUT = 3


def read_preview(simulator, run_id, previous_stamp):
    active, path = simulator.camera_preview(run_id)
    if active and path is not None:
        try:
            with path.open("rb") as frame:
                stamp = os.fstat(frame.fileno()).st_mtime_ns
                if 0 <= time.time_ns() - stamp < FRAME_TIMEOUT * 1_000_000_000:
                    return active, stamp, None if stamp == previous_stamp else frame.read()
        except OSError:
            pass
    return active, None, None


async def preview_events(simulator, run_id):
    stamp = None
    heartbeat = time.monotonic()
    yield b": camera\n\n"
    while True:
        active, newest, jpeg = await asyncio.to_thread(read_preview, simulator, run_id, stamp)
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
        await asyncio.sleep(FRAME_INTERVAL)


def publish_preview(output, topic):
    import cv2
    from cv_bridge import CvBridge
    import rclpy
    from rclpy.qos import qos_profile_sensor_data
    from sensor_msgs.msg import Image

    bridge = CvBridge()
    temporary = output.with_suffix(".tmp")
    last_frame = 0.0

    def receive(message):
        nonlocal last_frame
        now = time.monotonic()
        if now - last_frame < FRAME_INTERVAL:
            return
        last_frame = now
        image = bridge.imgmsg_to_cv2(message, desired_encoding="bgr8")
        written, jpeg = cv2.imencode(".jpg", image, [cv2.IMWRITE_JPEG_QUALITY, 75])
        if written:
            temporary.write_bytes(jpeg.tobytes())
            temporary.replace(output)

    rclpy.init()
    node = rclpy.create_node("maritime_live_camera")
    node.create_subscription(Image, topic, receive, qos_profile_sensor_data)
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
    import sys

    publish_preview(Path(sys.argv[1]), sys.argv[2])
