from contextlib import contextmanager
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

from backend.capture_store import CaptureStore


class SettingsDatabase:
    def __init__(self):
        self.value = 1
        self.setting_reads = 0

    @contextmanager
    def cursor(self, *, transaction=False):
        yield self

    def execute(self, sql, args=()):
        if sql.startswith("SHOW COLUMNS"):
            self.row = {"Field": "video_name"}
        elif sql.startswith("SELECT enabled"):
            self.setting_reads += 1
            self.row = {"enabled": self.value}
        elif sql.lstrip().startswith("INSERT INTO maritime_console_capture_settings"):
            self.value = int(args[0])
        elif sql.startswith("SELECT COUNT"):
            self.row = {"total": 0}

    def fetchone(self):
        return self.row

    def fetchall(self):
        return []


class CaptureSettingsTests(TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.database = SettingsDatabase()
        self.store = CaptureStore(self.database, Path(temporary.name) / "no-captures")
        self.store.initialize()

    def test_background_sync_refreshes_database_setting_without_a_capture_folder(self):
        self.assertTrue(self.store.is_enabled())
        for value in (0, 1):
            self.database.value = value
            self.store.sync()
            self.assertIs(self.store.is_enabled(), bool(value))
        self.assertEqual(self.database.setting_reads, 3)

    def test_capture_list_reads_setting_even_before_background_sync(self):
        self.database.value = 0
        records = self.store.records(0, 12)
        self.assertFalse(records["collection_enabled"])
        self.assertFalse(self.store.is_enabled())

    def test_ui_update_and_refresh_use_same_setting(self):
        self.store.set_enabled(False)
        self.assertEqual(self.database.value, 0)
        self.assertFalse(self.store.is_enabled())

        self.database.value = 1
        self.store.refresh_enabled()
        self.assertTrue(self.store.is_enabled())
