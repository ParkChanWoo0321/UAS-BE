"""Connect to an existing MySQL schema, saving the first successful login locally."""
import configparser
import getpass
import os
from pathlib import Path
import sys
import tempfile

import pymysql

from .database import Database


def configure():
    database = Database()
    if database.config.is_file():
        with database.cursor() as cursor:
            cursor.execute("SELECT 1")
        return
    if not sys.stdin.isatty():
        raise SystemExit(f"MySQL 접속 설정이 필요합니다. 일반 터미널에서 backend/start.sh를 실행하세요. {database.config}")
    print("기존 MySQL 데이터베이스의 접속 정보를 입력하세요.")
    host = input("호스트 [127.0.0.1] ").strip() or "127.0.0.1"
    port = int(input("포트 [3306] ").strip() or "3306")
    if not 1 <= port <= 65535:
        raise ValueError("MySQL 포트는 1~65535 사이여야 합니다.")
    schema = input("데이터베이스 [maritime_surveillance] ").strip() or "maritime_surveillance"
    user = input("사용자 [maritime_console] ").strip() or "maritime_console"
    password = getpass.getpass("비밀번호 ")
    with pymysql.connect(host=host, port=port, user=user, password=password.encode("utf-8"),
                         charset="utf8mb4", connect_timeout=5) as connection:
        try:
            connection.select_db(schema)
        except pymysql.OperationalError as exc:
            if exc.args[0] != 1049:
                raise
            # MySQL identifiers are escaped with a doubled backtick, not a bound string.
            quoted_schema = schema.replace("`", "``")
            with connection.cursor() as cursor:
                cursor.execute(f"CREATE DATABASE IF NOT EXISTS `{quoted_schema}` CHARACTER SET utf8mb4")
            connection.select_db(schema)
    config = configparser.RawConfigParser()
    config["client"] = {"port": str(port)}
    for name, value in (("host", host), ("user", user), ("password", password), ("database", schema)):
        # Store native mysql option syntax, including protected whitespace and #.
        escaped = value.replace("\\", "\\\\").replace('"', '\\"')
        config["client"][name] = f'"{escaped}"'
    config["maritime"] = {"format": "1"}
    target = database.config
    target.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile("w", dir=target.parent, delete=False, encoding="utf-8") as fp:
        staging = Path(fp.name)
        try:
            config.write(fp)
            fp.flush()
            # Concurrent first launches should never overwrite an existing login.
            try:
                os.link(staging, target)
            except FileExistsError:
                with database.cursor() as cursor:
                    cursor.execute("SELECT 1")
        finally:
            staging.unlink(missing_ok=True)


if __name__ == "__main__":
    try:
        configure()
    except (pymysql.MySQLError, OSError, ValueError) as exc:
        sys.exit(f"MySQL 접속 설정을 확인해 주세요. {exc}")
