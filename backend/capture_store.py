from datetime import datetime, timezone
import json
import logging
import math
from pathlib import Path
import shutil
import threading
from uuid import UUID

from pymysql import MySQLError

from .storage import RunStore

LOG = logging.getLogger(__name__)
CHUNK_SIZE = 256 * 1024
PHOTO, VIDEO = 0, 1

RECORDING_PREFIX = ".recording-"
SAVED_PREFIX = ".saved-"
HAS_VIDEO = f"""
    c.video_size IS NOT NULL AND EXISTS (
        SELECT 1 FROM maritime_console_capture_media AS video
        WHERE video.run_id = c.run_id AND video.capture_id = c.id
          AND video.kind = {VIDEO} AND video.chunk_no = 0
    )
"""


class CapturePending(Exception):
    pass


class CaptureStore:
    def __init__(self, database, spool, *, runs=None):
        self.database = database
        self.runs = RunStore(database) if runs is None else runs
        self.spool = Path(spool)
        self._lock = threading.Lock()
        self._initialized = False
        self._enabled = False
        self._spool_lock = threading.Lock()

    def initialize(self):
        with self._lock:
            if self._initialized:
                return
            self.runs.ensure_table()
            with self.database.cursor() as cursor:
                cursor.execute("""
                    CREATE TABLE IF NOT EXISTS maritime_console_captures (
                        run_id BIGINT UNSIGNED NOT NULL,
                        id CHAR(32) CHARACTER SET ascii NOT NULL,
                        captured_at DATETIME(6) NOT NULL,
                        north DOUBLE NOT NULL, east DOUBLE NOT NULL, altitude DOUBLE NOT NULL,
                        boats INT UNSIGNED NOT NULL, confidence DOUBLE NOT NULL,
                        photo_size BIGINT UNSIGNED NULL, video_size BIGINT UNSIGNED NULL,
                        video_seconds DOUBLE NULL,
                        video_name VARCHAR(80) CHARACTER SET utf8mb4 NULL,
                        PRIMARY KEY (run_id, id),
                        KEY captures_by_date (captured_at, run_id, id),
                        CONSTRAINT fk_console_captures_run
                            FOREIGN KEY (run_id) REFERENCES maritime_console_runs (id) ON DELETE RESTRICT
                    ) ENGINE=InnoDB
                """)
                cursor.execute("SHOW COLUMNS FROM maritime_console_captures WHERE Field = 'video_name'")
                if cursor.fetchone() is None:
                    try:
                        cursor.execute("""
                            ALTER TABLE maritime_console_captures
                            ADD COLUMN video_name VARCHAR(80) CHARACTER SET utf8mb4 NULL
                        """)
                    except MySQLError as error:
                        if error.args[0] != 1060:  # Another process already added the column.
                            raise
                cursor.execute("""
                    CREATE TABLE IF NOT EXISTS maritime_console_capture_media (
                        run_id BIGINT UNSIGNED NOT NULL, capture_id CHAR(32) CHARACTER SET ascii NOT NULL,
                        kind TINYINT UNSIGNED NOT NULL, chunk_no INT UNSIGNED NOT NULL,
                        data MEDIUMBLOB NOT NULL,
                        PRIMARY KEY (run_id, capture_id, kind, chunk_no),
                        CONSTRAINT fk_console_capture_media_capture
                            FOREIGN KEY (run_id, capture_id) REFERENCES maritime_console_captures (run_id, id)
                            ON DELETE CASCADE
                    ) ENGINE=InnoDB
                """)
                cursor.execute("""
                    CREATE TABLE IF NOT EXISTS maritime_console_capture_settings (
                        id TINYINT UNSIGNED PRIMARY KEY, enabled BOOLEAN NOT NULL
                    ) ENGINE=InnoDB
                """)
                cursor.execute("INSERT IGNORE INTO maritime_console_capture_settings (id, enabled) VALUES (1, TRUE)")
                self._read_enabled(cursor)
            self._initialized = True

    def _read_enabled(self, cursor):
        cursor.execute("SELECT enabled FROM maritime_console_capture_settings WHERE id = 1")
        setting = cursor.fetchone()
        self._enabled = bool(setting and setting["enabled"])

    def refresh_enabled(self):
        self.initialize()
        with self._lock, self.database.cursor() as cursor:
            self._read_enabled(cursor)

    def is_enabled(self):
        return self._enabled

    def set_enabled(self, enabled):
        self.initialize()
        with self._lock, self.database.cursor() as cursor:
            cursor.execute("""
                INSERT INTO maritime_console_capture_settings (id, enabled) VALUES (1, %s)
                ON DUPLICATE KEY UPDATE enabled = %s
            """, (enabled, enabled))
            self._enabled = enabled

    def sync(self):
        self.refresh_enabled()
        for run_id, capture_id, folder in self._folders():
            with self._spool_lock:
                if folder.name.startswith(SAVED_PREFIX):
                    self._remove_folder(folder)
                elif not folder.name.startswith(RECORDING_PREFIX):
                    self._import_folder(run_id, capture_id, folder)

    def _folders(self, run_id=None):
        if not self.spool.is_dir():
            return
        for run in self.spool.iterdir():
            if not run.name.isascii() or not run.name.isdecimal() or run.is_symlink() or not run.is_dir():
                continue
            number = int(run.name)
            if run_id is not None and number != run_id:
                continue
            for folder in run.iterdir():
                if folder.is_symlink() or not folder.is_dir():
                    continue
                name = folder.name.removeprefix(RECORDING_PREFIX).removeprefix(SAVED_PREFIX)
                try:
                    capture_id = UUID(name).hex
                except ValueError:
                    continue
                yield number, capture_id, folder

    @staticmethod
    def _remove_folder(folder):
        try:
            shutil.rmtree(folder)
        except FileNotFoundError:
            pass
        except OSError:
            LOG.warning("Could not remove patrol capture folder %s", folder, exc_info=True)

    def _import_folder(self, run_id, capture_id, folder):
        photo, video = folder / "photo.jpg", folder / "clip.webm"
        if photo.is_symlink() or not photo.is_file() or (folder / "clip.tmp.webm").exists():
            return
        try:
            details = json.loads((folder / "details.json").read_text(encoding="utf-8"))
            captured_at = datetime.fromisoformat(details["captured_at"])
            if captured_at.tzinfo is not None:
                captured_at = captured_at.astimezone(timezone.utc).replace(tzinfo=None)
            position = details["position"]
            north, east, altitude = (float(position[key]) for key in ("north", "east", "altitude"))
            boats, confidence = int(details["boats"]), float(details["confidence"])
            if boats < 1 or not all(math.isfinite(value) for value in (north, east, altitude, confidence)):
                return
            seconds = details.get("video_seconds")
            if not isinstance(seconds, (int, float)) or not math.isfinite(seconds):
                seconds = None
        except (OSError, ValueError, KeyError, TypeError, OverflowError):
            return

        media = [(PHOTO, photo)]
        if video.is_file() and not video.is_symlink():
            media.append((VIDEO, video))
        elif seconds is not None:
            # The manifest expects a video. Keep the originals until it is available.
            return
        record = run_id, capture_id
        try:
            self._store_capture(record, (captured_at, north, east, altitude, boats, confidence), media, seconds)
            # Commit precedes the rename. An interrupted cleanup cannot be reimported.
            retired = folder.with_name(SAVED_PREFIX + capture_id)
            folder.rename(retired)
            self._remove_folder(retired)
        except FileNotFoundError:
            return
        except OSError:
            LOG.warning("Could not archive patrol capture %s/%s", *record, exc_info=True)

    def _store_capture(self, record, details, media, seconds):
        with self.database.cursor(transaction=True) as cursor:
            cursor.execute("""
                INSERT INTO maritime_console_captures
                    (run_id, id, captured_at, north, east, altitude, boats, confidence)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                ON DUPLICATE KEY UPDATE id = id
            """, (*record, *details))
            cursor.execute("""
                SELECT photo_size, video_size FROM maritime_console_captures
                WHERE run_id = %s AND id = %s FOR UPDATE
            """, record)
            stored = cursor.fetchone()
            for kind, path in media:
                column = "photo_size" if kind == PHOTO else "video_size"
                if stored[column] is not None:
                    cursor.execute("""
                        SELECT COALESCE(SUM(OCTET_LENGTH(data)), 0) AS bytes_stored
                        FROM maritime_console_capture_media WHERE run_id = %s AND capture_id = %s AND kind = %s
                    """, (*record, kind))
                    if cursor.fetchone()["bytes_stored"] != stored[column] or stored[column] != path.stat().st_size:
                        raise OSError("Cannot verify that the local file is archived")
                    continue
                size = 0
                with path.open("rb") as source:
                    while data := source.read(CHUNK_SIZE):
                        cursor.execute("""
                            INSERT INTO maritime_console_capture_media (run_id, capture_id, kind, chunk_no, data)
                            VALUES (%s, %s, %s, %s, %s)
                        """, (*record, kind, size // CHUNK_SIZE, data))
                        size += len(data)
                if not size:
                    raise OSError("Capture media is empty")
                if kind == PHOTO:
                    cursor.execute("""
                        UPDATE maritime_console_captures SET photo_size = %s WHERE run_id = %s AND id = %s
                    """, (size, *record))
                else:
                    cursor.execute("""
                        UPDATE maritime_console_captures SET video_size = %s, video_seconds = %s
                        WHERE run_id = %s AND id = %s
                    """, (size, seconds, *record))

    def _pending(self, run_id, capture_id):
        return any(key == capture_id for _, key, _ in self._folders(run_id))

    def delete(self, run_id, capture_id):
        self.initialize()
        record = run_id, capture_id
        with self._spool_lock:
            if self._pending(*record):
                raise CapturePending("촬영 파일 저장과 임시 파일 정리가 끝난 뒤 삭제할 수 있어요.")
            with self.database.cursor(transaction=True) as cursor:
                cursor.execute("""
                    SELECT id FROM maritime_console_captures WHERE run_id = %s AND id = %s FOR UPDATE
                """, record)
                if cursor.fetchone() is None:
                    return False
                cursor.execute("""
                    DELETE FROM maritime_console_capture_media WHERE run_id = %s AND capture_id = %s
                """, record)
                cursor.execute("DELETE FROM maritime_console_captures WHERE run_id = %s AND id = %s", record)
        return True

    def records(self, offset, limit, *, run_id=None, dates=None):
        self.initialize()
        conditions, values = ["c.photo_size IS NOT NULL"], []
        if run_id is not None:
            conditions.append("c.run_id = %s")
            values.append(run_id)
        if dates is not None:
            conditions.append("c.captured_at >= %s AND c.captured_at < %s")
            values.extend(dates)
        where = " AND ".join(conditions)
        with self.database.cursor(transaction=True) as cursor:
            with self._lock:
                self._read_enabled(cursor)
            cursor.execute("SELECT COUNT(*) AS total FROM maritime_console_captures AS c WHERE " + where, values)
            total = cursor.fetchone()["total"]
            cursor.execute(f"""
                SELECT c.run_id, c.id, c.captured_at, c.north, c.east, c.altitude, c.boats,
                       c.confidence, c.video_seconds, c.video_name, ({HAS_VIDEO}) AS has_video
                FROM maritime_console_captures AS c WHERE {where}
                ORDER BY c.captured_at DESC, c.run_id DESC, c.id DESC LIMIT %s OFFSET %s
            """, (*values, limit, offset))
            items = [self._record(item) for item in cursor.fetchall()]
        return {"items": items, "total": total, "collection_enabled": self.is_enabled()}

    def run_events(self, run_id):
        self.initialize()
        with self.database.cursor() as cursor:
            cursor.execute(f"""
                SELECT c.id, c.captured_at, ({HAS_VIDEO}) AS has_video
                FROM maritime_console_captures AS c WHERE c.run_id = %s AND c.photo_size IS NOT NULL
                ORDER BY c.captured_at, c.id
            """, (run_id,))
            events = cursor.fetchall()
        for event in events:
            event["captured_at"] = event["captured_at"].replace(tzinfo=timezone.utc).isoformat()
            event["has_video"] = bool(event["has_video"])
        return events

    def record(self, run_id, capture_id):
        self.initialize()
        with self.database.cursor() as cursor:
            cursor.execute(f"""
                SELECT c.run_id, c.id, c.captured_at, c.north, c.east, c.altitude, c.boats,
                       c.confidence, c.video_seconds, c.video_name, ({HAS_VIDEO}) AS has_video
                FROM maritime_console_captures AS c WHERE c.run_id = %s AND c.id = %s AND c.photo_size IS NOT NULL
            """, (run_id, capture_id))
            item = cursor.fetchone()
        return self._record(item) if item else None

    def rename_video(self, run_id, capture_id, name):
        self.initialize()
        key = (run_id, capture_id)
        with self.database.cursor(transaction=True) as cursor:
            cursor.execute(f"""
                SELECT c.id FROM maritime_console_captures AS c
                WHERE c.run_id = %s AND c.id = %s AND c.photo_size IS NOT NULL AND {HAS_VIDEO}
                FOR UPDATE
            """, key)
            if cursor.fetchone() is None:
                return False
            cursor.execute("""
                UPDATE maritime_console_captures SET video_name = %s WHERE run_id = %s AND id = %s
            """, (name, *key))
            return True

    def _record(self, item):
        item["delete_ready"] = not self._pending(item["run_id"], item["id"])
        item["position"] = {name: item.pop(name) for name in ("north", "east", "altitude")}
        item["has_video"] = bool(item["has_video"])
        item["detector"] = "yolo" if item["confidence"] > 0 else "simulation_image"
        item["captured_at"] = item["captured_at"].replace(tzinfo=timezone.utc).isoformat()
        return item

    def media_size(self, run_id, capture_id, kind):
        self.initialize()
        video_available = f"AND {HAS_VIDEO}" if kind == VIDEO else ""
        with self.database.cursor() as cursor:
            # Only the last chunk is variable in size, including after a SQL media edit.
            cursor.execute(f"""
                SELECT m.chunk_no, OCTET_LENGTH(m.data) AS last_size
                FROM maritime_console_capture_media AS m
                JOIN maritime_console_captures AS c ON c.run_id = m.run_id AND c.id = m.capture_id
                WHERE m.run_id = %s AND m.capture_id = %s AND m.kind = %s
                  AND c.photo_size IS NOT NULL {video_available}
                ORDER BY m.chunk_no DESC LIMIT 1
            """, (run_id, capture_id, kind))
            tail = cursor.fetchone()
        return tail and tail["chunk_no"] * CHUNK_SIZE + tail["last_size"]

    def media_bytes(self, run_id, capture_id, kind, first, last):
        with self.database.cursor(streaming=True) as cursor:
            cursor.execute("""
                SELECT chunk_no, data FROM maritime_console_capture_media
                WHERE run_id = %s AND capture_id = %s AND kind = %s AND chunk_no BETWEEN %s AND %s
                ORDER BY chunk_no
            """, (run_id, capture_id, kind, first // CHUNK_SIZE, last // CHUNK_SIZE))
            for row in cursor:
                start = row["chunk_no"] * CHUNK_SIZE
                yield row["data"][max(first - start, 0):last - start + 1]
