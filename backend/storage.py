import json
from threading import Lock

from .database import Database


class RunStore:
    def __init__(self, database=None):
        self.database = database or Database()
        self._initialized = False
        self._lock = Lock()

    def ensure_table(self):
        with self._lock:
            if self._initialized:
                return
            self._create_tables()
            self._initialized = True

    def _create_tables(self):
        with self.database.cursor() as cursor:
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS maritime_console_runs (
                    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                    north DOUBLE NOT NULL,
                    east DOUBLE NOT NULL,
                    altitude DOUBLE NOT NULL,
                    phase VARCHAR(24) NOT NULL,
                    active BOOLEAN NOT NULL DEFAULT TRUE,
                    log_dir TEXT NULL,
                    telemetry JSON NULL,
                    message TEXT NULL,
                    started_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
                    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
                        ON UPDATE CURRENT_TIMESTAMP(6)
                ) ENGINE=InnoDB
            """)

            cursor.execute("""
                CREATE TABLE IF NOT EXISTS maritime_console_run_points (
                    run_id BIGINT UNSIGNED NOT NULL,
                    sampled_at DATETIME(6) NOT NULL,
                    north DOUBLE NOT NULL,
                    east DOUBLE NOT NULL,
                    altitude DOUBLE NOT NULL,
                    PRIMARY KEY (run_id, sampled_at),
                    CONSTRAINT fk_console_run_points_run
                        FOREIGN KEY (run_id) REFERENCES maritime_console_runs (id) ON DELETE RESTRICT
                ) ENGINE=InnoDB
            """)

    def create(self, target, *, telemetry=None):
        with self.database.cursor() as cursor:
            cursor.execute(
                "INSERT INTO maritime_console_runs (north, east, altitude, phase, telemetry) "
                "VALUES (%s, %s, %s, 'launching', %s)",
                (target["north"], target["east"], target["altitude"],
                 json.dumps(telemetry, allow_nan=False) if telemetry is not None else None),
            )
            run_id = cursor.lastrowid
            cursor.execute("SELECT * FROM maritime_console_runs WHERE id=%s", (run_id,))
            return self._decode(cursor.fetchone())

    def update(self, run, points=(), *, require_active=False):
        with self.database.cursor(transaction=require_active or bool(points)) as cursor:
            cursor.execute(
                """UPDATE maritime_console_runs
                   SET phase=%s, active=%s, log_dir=%s, telemetry=%s, message=%s
                   WHERE id=%s""" + (" AND active=TRUE" if require_active else ""),
                (
                    run["phase"], run["active"], run.get("log_dir"),
                    json.dumps(run.get("telemetry"), allow_nan=False),
                    run.get("message"), run["id"],
                ),
            )
            if require_active and cursor.rowcount != 1:
                raise LookupError("Active simulator run not found")

            if points:
                cursor.executemany("""
                    INSERT INTO maritime_console_run_points (run_id, sampled_at, north, east, altitude)
                    VALUES (%s, %s, %s, %s, %s)
                    ON DUPLICATE KEY UPDATE sampled_at = VALUES(sampled_at)
                """, [(run["id"], *point) for point in points])

    def detail(self, run_id):
        self.ensure_table()
        with self.database.cursor() as cursor:
            cursor.execute("""
                SELECT id, north, east, altitude, phase, active, telemetry, message, started_at, updated_at
                FROM maritime_console_runs WHERE id = %s
            """, (run_id,))
            run = self._decode(cursor.fetchone())
            if run is None:
                return None
        segments, count = self._track(run_id)
        return {"run": run, "segments": segments, "point_count": count}

    def _track(self, run_id):
        with self.database.cursor(transaction=True, streaming=True) as cursor:
            cursor.execute("SELECT COUNT(*) AS total FROM maritime_console_run_points WHERE run_id = %s", (run_id,))
            total = cursor.fetchall()[0]["total"]
            if not total:
                return [], 0
            stride = max(1, (total + 1999) // 2000)
            cursor.execute("""
                SELECT sampled_at, east, north, altitude
                FROM maritime_console_run_points WHERE run_id = %s ORDER BY sampled_at
            """, (run_id,))
            segments = [[]]
            previous = None
            for index, point in enumerate(cursor):
                timestamp = point["sampled_at"]
                if previous and (timestamp - previous[0]).total_seconds() > 7:
                    if segments[-1][-1] != previous[1]:
                        segments[-1].append(previous[1])
                    segments.append([])
                record = {
                    "east": point["east"], "north": point["north"], "altitude": point["altitude"],
                    "sampled_at": timestamp.isoformat() + "Z",
                }
                if not segments[-1] or index % stride == 0:
                    segments[-1].append(record)
                previous = (timestamp, record)
            if previous and segments[-1][-1] != previous[1]:
                segments[-1].append(previous[1])
        return segments, total

    def recent(self):
        with self.database.cursor() as cursor:
            cursor.execute("""
                SELECT * FROM maritime_console_runs ORDER BY id DESC LIMIT 10
            """)
            return [self._decode(row) for row in cursor.fetchall()]

    def list(self, offset, limit, *, run_id=None, phase=None, dates=None):
        self.ensure_table()
        filters, parameters = [], []
        if run_id is not None:
            filters.append("id = %s")
            parameters.append(run_id)
        if phase is not None:
            filters.append("phase = %s")
            parameters.append(phase)
        if dates:
            filters.append("started_at >= %s AND started_at < %s")
            parameters.extend(dates)
        where = " WHERE " + " AND ".join(filters) if filters else ""
        with self.database.cursor(transaction=True) as cursor:
            cursor.execute("SELECT COUNT(*) AS total FROM maritime_console_runs" + where, parameters)
            total = cursor.fetchone()["total"]
            cursor.execute("""
                SELECT id, north, east, altitude, phase, started_at
                FROM maritime_console_runs
            """ + where + " ORDER BY id DESC LIMIT %s OFFSET %s", (*parameters, limit, offset))
            items = cursor.fetchall()
        for item in items:
            item["started_at"] = item["started_at"].isoformat() + "Z"
        return {"total": total, "items": items}

    def active(self):
        with self.database.cursor() as cursor:
            cursor.execute("""
                SELECT * FROM maritime_console_runs WHERE active=TRUE ORDER BY id DESC LIMIT 1
            """)
            return self._decode(cursor.fetchone())

    @staticmethod
    def _decode(row):
        if not row:
            return None
        for key in ("started_at", "updated_at"):
            row[key] = row[key].isoformat() + "Z"
        row["active"] = bool(row["active"])
        if row["telemetry"]:
            row["telemetry"] = json.loads(row["telemetry"])
        return row
