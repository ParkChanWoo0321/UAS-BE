import os
import re
from contextlib import closing, contextmanager
from datetime import datetime, time, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import pymysql
from pymysql.optionfile import Parser


def korean_day(day):
    start = datetime.combine(day, time.min, ZoneInfo("Asia/Seoul")).astimezone(timezone.utc)
    start = start.replace(tzinfo=None)
    return start, start + timedelta(days=1)


class Database:
    def __init__(self):
        default_config = Path.home() / ".config/maritime/mysql.cnf"
        self.config = Path(os.getenv("MARITIME_MYSQL_CONFIG", str(default_config))).expanduser()

    def _login_options(self):
        options = Parser()
        options.read(self.config, encoding="utf-8")
        if not options.has_option("maritime", "format") or options.get("maritime", "format") != "1":
            return {}
        # The CLI understands backslash escapes. PyMySQL only removes the
        # surrounding quotes, and otherwise encodes str passwords as Latin-1.
        login = {
            name: re.sub(r'\\(["\\])', r'\1', options.get("client", name))
            for name in ("host", "user", "password", "database")
        }
        login["password"] = login["password"].encode("utf-8")
        return login

    @contextmanager
    def cursor(self, *, transaction=False, streaming=False):
        if not self.config.is_file():
            raise pymysql.OperationalError("MySQL client configuration is missing.")
        connection = pymysql.connect(
            **self._login_options(),
            read_default_file=str(self.config),
            read_default_group="client",
            charset="utf8mb4",
            binary_prefix=True,
            cursorclass=pymysql.cursors.SSDictCursor if streaming else pymysql.cursors.DictCursor,
            connect_timeout=2,
            read_timeout=20,
            write_timeout=20,
            init_command="SET time_zone = '+00:00'",
            autocommit=not transaction,
        )
        with closing(connection), connection.cursor() as cursor:
            yield cursor
            if transaction:
                connection.commit()
