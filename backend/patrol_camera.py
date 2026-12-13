"""Read the simulator's ROS camera in the Docker run and archive boat sightings."""

import argparse
from datetime import datetime, timezone
from functools import cache, partial
import json
from math import isfinite
import os
from pathlib import Path
import select
import sys
import tempfile
import time
from typing import NamedTuple
from uuid import uuid4

import cv2

if __package__:
    from .detection_settings import BOAT_CONFIDENCE, BOAT_IMAGE_SIZE, DETECTIONS_NAME
else:
    from detection_settings import BOAT_CONFIDENCE, BOAT_IMAGE_SIZE, DETECTIONS_NAME


RECORDING_PREFIX = ".recording-"
VIDEO_FPS = 8
HIGH_QUALITY_VIDEO_FPS = 24
VIDEO_SECONDS = 5
CAPTURE_INTERVAL = 12
POSITION_TIMEOUT = 4
INFERENCE_INTERVAL = 0.7
HIGH_QUALITY_INFERENCE_INTERVAL = 0.1
HIGH_QUALITY_RECORDING_INFERENCE_INTERVAL = 0.25


class BoatDetections(NamedTuple):
    scores: list[float]
    boxes: list[dict]


def normalized_boxes(bounds, confidence):
    boxes = []
    for coords, score in zip(bounds, confidence):
        if not all(isfinite(value) for value in coords):
            continue
        if score is not None and (not isfinite(score) or not 0 <= score <= 1):
            continue
        x1, y1, x2, y2 = (min(1.0, max(0.0, value)) for value in coords)
        if x1 < x2 and y1 < y2:
            boxes.append({"x": x1, "y": y1, "width": x2 - x1, "height": y2 - y1,
                          "confidence": score})
    return boxes


class PatrolState:
    def __init__(self):
        self.buffer = b""
        self.position = None
        self.updated_at = 0
        self.closed = False
        self.interrupted = False

    def refresh(self):
        while select.select([sys.stdin], [], [], 0)[0]:
            chunk = os.read(sys.stdin.fileno(), 8192)
            if not chunk:
                self.closed = True
                return None
            self.buffer += chunk
            while b"\n" in self.buffer:
                line, self.buffer = self.buffer.split(b"\n", 1)
                message = json.loads(line)
                if message["position"] is None or message["time"] - self.updated_at >= POSITION_TIMEOUT:
                    self.interrupted = True
                self.position = message["position"]
                self.updated_at = message["time"]
        if time.time() - self.updated_at >= POSITION_TIMEOUT:
            self.interrupted = True
            return None
        return self.position


def write_json(path, data):
    pending = path.with_suffix(".tmp")
    pending.write_text(json.dumps(data, allow_nan=False), encoding="utf-8")
    pending.replace(path)


class DetectionPreview:
    def __init__(self, status_file):
        self.path = status_file.with_name(DETECTIONS_NAME) if status_file else None
        self.published = True
        self.clear()

    def publish(self, source_ns, received, boxes):
        if not self.path:
            return
        try:
            write_json(self.path, {
                "source_ms": source_ns // 1_000_000 % (1 << 32) if source_ns > 0 else None,
                "received_ms": int(received * 1000),
                "boxes": boxes,
            })
            self.published = True
        except OSError:
            # A live overlay must not stop capture if its metadata cannot be written.
            self.clear()

    def clear(self):
        if not self.path or not self.published:
            return
        try:
            self.path.unlink(missing_ok=True)
            self.published = False
        except OSError:
            pass


class CaptureStatus:
    def __init__(self, path):
        self.path = path
        self.stage = None
        self.written_at = 0
        self.frame_at = None
        self.model_loaded = False
        self.model_ready = False
        self.storage_ready = False
        self.preflight_error = None
        self.counts = dict.fromkeys(("frames", "analyses", "detections", "photos", "videos", "save_errors"), 0)
        if path:
            try:
                previous = json.loads(path.read_text(encoding="utf-8"))
                for key in self.counts:
                    self.counts[key] = int(previous.get(key, 0))
            except (OSError, ValueError, TypeError, AttributeError):
                pass

    def report(self, stage=None, *, force=False):
        now = time.monotonic()
        if force or (stage and self.stage != stage) or now - self.written_at >= 1:
            self.stage = stage or self.stage
            self.written_at = now
            if self.path:
                try:
                    write_json(self.path, {"stage": self.stage, **self.counts, "frame_at": self.frame_at,
                                           "model_loaded": self.model_loaded,
                                           "model_ready": self.model_ready, "storage_ready": self.storage_ready,
                                           "preflight_error": self.preflight_error})
                except OSError as error:
                    print(f"Could not write camera status: {error}", file=sys.stderr, flush=True)

    def finished(self, saved):
        if saved:
            self.counts["videos"] += 1
            self.report("saved")
        elif saved is False:
            self.save_error()

    def save_error(self):
        self.counts["save_errors"] += 1
        self.report("storage_error", force=True)


class CaptureArchive:
    def __init__(self, directory, *, high_quality=False):
        self.directory = directory
        self.high_quality = high_quality
        self.fps = HIGH_QUALITY_VIDEO_FPS if high_quality else VIDEO_FPS
        self.folder = None
        self.details = None
        self.writer = None
        self.frame_count = 0
        self.started = 0
        self.last_image = None
        self.pending_image = None
        self.next_capture = 0

    def _writer(self, path, image):
        height, width = image.shape[:2]
        return cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*"VP80"), self.fps, (width, height))

    def probe(self, image):
        self.directory.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(prefix="camera-check-", dir=self.directory.parent) as folder:
            root = Path(folder)
            if not cv2.imwrite(str(root / "frame.jpg"), image):
                raise OSError("Could not write preflight photo")
            video = root / "frame.webm"
            writer = self._writer(video, image)
            try:
                if not writer.isOpened():
                    raise OSError("Could not open VP8 video encoder")
                writer.write(image)
            finally:
                writer.release()
            if not video.stat().st_size:
                raise OSError("Could not write preflight video")

    def start(self, image, stamp, received, position, detections):
        self.next_capture = stamp + CAPTURE_INTERVAL
        folder = self.directory / (RECORDING_PREFIX + uuid4().hex)
        folder.mkdir(parents=True)
        if not cv2.imwrite(str(folder / "photo.jpg"), image):
            raise OSError("Could not write patrol photo")
        details = {
            "captured_at": datetime.fromtimestamp(received, timezone.utc).isoformat(),
            "position": position,
            "boats": len(detections),
            "confidence": round(max(detections), 4),
            "detector": "yolo" if max(detections) > 0 else "simulation_image",
            "video_seconds": None,
        }
        write_json(folder / "details.json", details)

        writer = self._writer(folder / "clip.tmp.webm", image)
        if not writer.isOpened():
            writer.release()
            (folder / "clip.tmp.webm").unlink(missing_ok=True)
            self._publish(folder)
            print("Could not open VP8 video encoder", file=sys.stderr, flush=True)
            return False
        self.folder, self.details, self.writer = folder, details, writer
        self.started, self.last_image, self.frame_count = stamp, image, 1
        writer.write(image)
        return True

    def record(self, read_image, stamp):
        # WebM uses constant FPS. Hold the previous camera image across missed
        # sensor ticks. Spread UHD catch-up over successive camera updates.
        slot = round((stamp - self.started) * self.fps)
        last_slot = VIDEO_SECONDS * self.fps - 1
        fill_to = min(slot, last_slot + 1)
        image = None
        if self.high_quality:
            # Retain one real frame while filling the gap before its timestamp.
            if self.pending_image is None and self.frame_count <= slot <= last_slot:
                self.pending_image = slot, read_image
            if self.pending_image is not None:
                slot, read_image = self.pending_image
                fill_to = min(fill_to, slot)
            fill_to = min(fill_to, self.frame_count + 1)
        else:
            image = read_image()
        while self.frame_count < fill_to:
            self.writer.write(self.last_image)
            self.frame_count += 1
        if self.frame_count == slot and slot <= last_slot:
            if image is None:
                image = read_image()
            self.writer.write(image)
            self.frame_count += 1
            self.pending_image = None
        if image is not None:
            self.last_image = image
        if self.frame_count == last_slot + 1:
            return self.finish()

    def finish(self):
        if self.writer is None:
            return
        self.writer.release()
        self.writer = None
        self.last_image = None
        self.pending_image = None
        pending = self.folder / "clip.tmp.webm"
        saved = self.frame_count >= 2 and pending.is_file() and pending.stat().st_size > 0
        if saved:
            pending.replace(self.folder / "clip.webm")
            self.details["video_seconds"] = round(self.frame_count / self.fps, 2)
            write_json(self.folder / "details.json", self.details)
        else:
            pending.unlink(missing_ok=True)
        self._publish(self.folder)
        return saved

    @staticmethod
    def _publish(folder):
        # The console only imports finalized directories.
        folder.rename(folder.with_name(folder.name.removeprefix(RECORDING_PREFIX)))


def boat_detector(weights, *, high_quality=False):
    if high_quality and (cuda_packages := os.environ.get("MARITIME_CUDA_PACKAGES")):
        sys.path.insert(0, cuda_packages)
    from ultralytics import YOLO

    if not weights.is_file():
        raise FileNotFoundError(f"Patrol model weights not found: {weights}")
    model = YOLO(str(weights))
    device = "cpu"
    if high_quality:
        import torch

        if torch.cuda.is_available():
            device = "cuda:0"
    print(f"Patrol detector device: {device}", flush=True)
    source = Path(__file__).resolve().parent.parent
    stock_weights = {
        (source / "ChineseFishingVessel_ws/yolov8n.pt").resolve(),
        (Path.home() / "ChineseFishingVessel_ws/yolov8n.pt").resolve(),
    }
    fallback = None
    if weights.resolve() in stock_weights:
        if __package__:
            from .simulated_vessels import SimulatedVessels
        else:
            from simulated_vessels import SimulatedVessels
        fallback = SimulatedVessels()
    boats = [index for index, label in model.names.items() if label.strip().lower() == "boat"]
    if not boats:
        raise ValueError("Patrol model does not have a boat class")

    def detect(image):
        nonlocal device
        try:
            result = model.predict(image, classes=boats, conf=BOAT_CONFIDENCE,
                                   imgsz=BOAT_IMAGE_SIZE, device=device, verbose=False)[0]
        except RuntimeError as error:
            if device == "cpu" or not any(term in str(error).lower() for term in ("cuda", "cudnn", "cublas")):
                raise
            print(f"Patrol detector switching to CPU: {error}", file=sys.stderr, flush=True)
            device = "cpu"
            model.to(device)
            result = model.predict(image, classes=boats, conf=BOAT_CONFIDENCE,
                                   imgsz=BOAT_IMAGE_SIZE, device=device, verbose=False)[0]
        scores = result.boxes.conf.tolist()
        if scores:
            if fallback is not None:
                fallback.previous = ()
            return BoatDetections(scores, normalized_boxes(result.boxes.xyxyn.tolist(), scores))
        matched = fallback.detect(image) if fallback is not None else []
        height, width = image.shape[:2]
        bounds = [(x1 / width, y1 / height, x2 / width, y2 / height) for x1, y1, x2, y2 in matched]
        # The archive uses zero for image-rule sightings. The preview has no confidence to display.
        return BoatDetections([0.0] * len(matched), normalized_boxes(bounds, [None] * len(matched)))

    return detect


def capture(directory, weights, detector_factory=None, *, status_file=None, preflight=False, high_quality=False):
    import rclpy
    from cv_bridge import CvBridge
    from rclpy.qos import QoSProfile, ReliabilityPolicy
    from sensor_msgs.msg import Image

    if not high_quality:
        cv2.setNumThreads(1)
    if detector_factory is None:
        detector_factory = partial(boat_detector, high_quality=high_quality)
    state = PatrolState()
    archive = CaptureArchive(directory, high_quality=high_quality)
    status = CaptureStatus(status_file)
    preview = DetectionPreview(status_file)
    detect = None
    if preflight:
        import numpy as np

        status.preflight_error = "model_ready"
        status.report("camera_waiting", force=True)
        detect = detector_factory(weights)
        detect(np.zeros((360, 640, 3), dtype=np.uint8))
        status.model_loaded = True
        status.preflight_error = None
    status.report("camera_waiting", force=preflight)
    bridge = CvBridge()
    rclpy.init()
    node = rclpy.create_node("maritime_patrol_camera")
    latest = None

    def receive(message):
        nonlocal latest
        latest = message, time.time()

    def archive_call(operation, *args):
        try:
            return operation(*args)
        except (OSError, cv2.error):
            status.save_error()
            raise

    profile = QoSProfile(depth=1, reliability=ReliabilityPolicy.BEST_EFFORT)
    node.create_subscription(Image, "/camera", receive, profile)
    last_stamp = 0
    last_frame_at = time.monotonic()
    next_inference = 0
    try:
        while rclpy.ok() and not state.closed:
            rclpy.spin_once(node, timeout_sec=0.15)
            position = state.refresh()
            if state.closed:
                break
            if state.interrupted:
                preview.clear()
                status.finished(archive_call(archive.finish))
                state.interrupted = False
            frame, latest = latest, None
            if frame is None:
                if position is not None and time.monotonic() - last_frame_at >= POSITION_TIMEOUT:
                    preview.clear()
                    status.report("camera_waiting")
                continue
            message, received = frame
            if preflight:
                if not status.storage_ready:
                    status.preflight_error = "camera_ready"
                    image = bridge.imgmsg_to_cv2(message, desired_encoding="bgr8")
                    status.frame_at = received
                    status.preflight_error = "model_ready"
                    status.report(force=True)
                    detect(image)
                    status.model_ready = True
                    status.preflight_error = "capture_storage_ready"
                    status.report(force=True)
                    archive.probe(image)
                    status.storage_ready = True
                    status.preflight_error = None
                    status.report(force=True)
                else:
                    status.frame_at = received
                    status.report()
            if position is None:
                continue
            last_frame_at = time.monotonic()
            source_ns = message.header.stamp.sec * 1_000_000_000 + message.header.stamp.nanosec
            stamp = source_ns / 1_000_000_000 or received
            if stamp < last_stamp:
                preview.clear()
                status.finished(archive_call(archive.finish))
                archive.next_capture = 0
                next_inference = 0
            if stamp == last_stamp:
                continue
            last_stamp = stamp
            status.counts["frames"] += 1
            status.report()
            recording = archive.writer is not None
            can_archive = not recording and stamp >= archive.next_capture
            infer = (can_archive or preview.path is not None) and time.monotonic() >= next_inference
            if not recording and not infer:
                continue
            # The recorder and detector can use the same conversion without altering the raw image.
            read_image = cache(partial(bridge.imgmsg_to_cv2, message, desired_encoding="bgr8"))
            if recording:
                status.finished(archive_call(archive.record, read_image, stamp))
            if not infer:
                continue
            image = read_image()
            inference_interval = INFERENCE_INTERVAL
            if high_quality:
                inference_interval = (
                    HIGH_QUALITY_RECORDING_INFERENCE_INTERVAL if recording else HIGH_QUALITY_INFERENCE_INTERVAL
                )
            try:
                if status.stage == "camera_waiting":
                    status.report("analyzing")
                if detect is None:
                    detect = detector_factory(weights)
                detections = detect(image)
            finally:
                next_inference = time.monotonic() + inference_interval
            scores, boxes = detections if isinstance(detections, BoatDetections) else (detections, [])
            status.counts["analyses"] += 1
            status.counts["detections"] += bool(scores)
            # The run may have left patrol while inference was running.
            if state.refresh() is None or state.interrupted or received < time.time() - POSITION_TIMEOUT:
                preview.clear()
                continue
            preview.publish(source_ns, received, boxes)
            if can_archive and not scores:
                status.report("no_detection")
            if can_archive and scores:
                recording = archive_call(archive.start, image, stamp, received, position, scores)
                status.counts["photos"] += 1
                if recording:
                    status.report("recording")
                else:
                    status.save_error()
    except Exception:
        if status.stage != "storage_error":
            status.report("camera_error")
        raise
    finally:
        preview.clear()
        try:
            status.finished(archive_call(archive.finish))
        finally:
            status.report(force=True)
            node.destroy_node()
            rclpy.try_shutdown()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("directory", type=Path)
    parser.add_argument("run_id", type=int)
    parser.add_argument("weights", type=Path)
    parser.add_argument("--status-file", type=Path)
    parser.add_argument("--preflight", action="store_true")
    parser.add_argument("--high-quality", action="store_true")
    args = parser.parse_args()
    capture(args.directory / str(args.run_id), args.weights, status_file=args.status_file,
            preflight=args.preflight, high_quality=args.high_quality)
