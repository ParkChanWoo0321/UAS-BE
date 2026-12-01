from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Event
from time import monotonic
from types import SimpleNamespace
import unittest

import pymysql

from backend.simulator import PreflightError, Simulator


class SlowStore:
    def __init__(self):
        self.read_started = Event()
        self.write_started = Event()
        self.release = Event()
        self.writes = []

    def recent(self):
        self.read_started.set()
        if not self.release.wait(3):
            raise pymysql.OperationalError(2013, "Delayed read")
        return []

    def update(self, run, points, *, require_active):
        self.write_started.set()
        if not self.release.wait(3):
            raise pymysql.OperationalError(2013, "Delayed write")
        self.writes.append((dict(run), tuple(points)))


class StatusPersistenceTests(unittest.TestCase):
    def test_polling_and_new_points_continue_during_mysql_delay(self):
        store = SlowStore()
        with TemporaryDirectory() as directory:
            sim = Simulator(store, launcher=__file__, setup=directory)
            sim.bootstrapped = True
            sim.current = {"id": 1, "active": True, "phase": "cruise", "telemetry": {}, "log_dir": None}
            first_point = (datetime.now(timezone.utc).replace(tzinfo=None), 0.0, 0.0, 9.0)
            sim.track_pending.append(first_point)
            try:
                sim.snapshot()
                with sim.guard:
                    sim._schedule_write()
                self.assertTrue(store.read_started.wait(2))
                self.assertTrue(store.write_started.wait(2))

                start = monotonic()
                sim._apply({"phase": "patrol", "north": 20.0, "east": 12.0, "altitude": 35.0,
                            "fixed_wing": True, "transitioning": False, "fresh": True,
                            "position_valid": True, "armed": True})
                state = sim.snapshot()
                self.assertLess(monotonic() - start, 0.5)
                self.assertEqual(state["run"]["phase"], "patrol")
                self.assertTrue(state["run"]["connected"])
            finally:
                store.release.set()
                if sim.write_thread:
                    sim.write_thread.join(3)
                if sim.history_thread:
                    sim.history_thread.join(3)

            self.assertEqual(store.writes[0][1], (first_point,))
            self.assertEqual(len(sim.track_pending), 1)
            self.assertEqual(sim.track_pending[0][1:], (20.0, 12.0, 35.0))
            with sim.guard:
                sim.current.update(phase="landed", active=False)
                sim.final_write_pending = True
            sim._write_run()
            self.assertEqual(store.writes[-1][0]["phase"], "landed")
            self.assertEqual(len(store.writes[-1][1]), 1)
            self.assertFalse(sim.track_pending)
            self.assertFalse(sim.final_write_pending)

    def test_takeoff_requires_a_successful_checkpoint(self):
        class FailingStore:
            def update(self, _run, _points, *, require_active):
                if not require_active:
                    raise AssertionError("The approval must use the required checkpoint")
                raise pymysql.OperationalError(2013, "Lost connection")

        with TemporaryDirectory() as directory:
            setup = Path(directory)
            (setup / "active-run").write_text(str(setup))
            sim = Simulator(FailingStore(), launcher=__file__, setup=setup)
            sim.current = {"id": 1, "active": True, "phase": "waiting", "log_dir": str(setup),
                           "telemetry": {"preflight": {"stage": "checking", "desktop_required": True,
                                                       "capture_required": False}}}
            worker = SimpleNamespace(stdin=BytesIO())
            with self.assertRaises(PreflightError):
                sim._check_preflight(worker, SimpleNamespace(weights=None), {"startup_step": "ready"})
            self.assertEqual(worker.stdin.getvalue(), b"")
            self.assertEqual(sim.current["telemetry"]["preflight"]["stage"], "checking")
