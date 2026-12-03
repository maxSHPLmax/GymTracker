"""Command line.

    python -m gymtracker setup [--username NAME]   first run: create the database and the one account
    python -m gymtracker serve                     run the API (needs GT_PORT)
    python -m gymtracker migrate                   apply pending migrations only
"""
from __future__ import annotations

import argparse
import getpass
import sys

from . import auth, db
from .config import ConfigError, load_config


def _open():
    config = load_config()
    config.ensure_dirs()
    conn = db.connect(config.db_path)
    version = db.migrate(conn)
    return config, conn, version


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(prog="gymtracker")
    sub = parser.add_subparsers(dest="cmd", required=True)
    setup = sub.add_parser("setup", help="create the database and the one account")
    setup.add_argument("--username")
    sub.add_parser("serve", help="run the API")
    sub.add_parser("migrate", help="apply pending migrations")
    args = parser.parse_args(argv)

    try:
        config, conn, version = _open()
    except (ConfigError, db.MigrationError) as e:
        print(e, file=sys.stderr)
        return 1

    if args.cmd == "migrate":
        print("schema version: %d" % version)
        return 0

    if args.cmd == "setup":
        if auth.user_count(conn):
            print("An account exists already. Nothing changed.")
            return 0
        username = args.username or input("Username: ")
        password = getpass.getpass("Password (at least %d characters): " % auth.MIN_PASSWORD)
        if getpass.getpass("Repeat the password: ") != password:
            print("The passwords differ. Nothing changed.", file=sys.stderr)
            return 1
        try:
            auth.create_first_user(conn, username, password)
        except auth.AuthError as e:
            print(e, file=sys.stderr)
            return 1
        print("Account created. Database: %s" % config.db_path)
        return 0

    if config.port is None:
        print("GT_PORT is not set. Choose a free port on this machine and set it.", file=sys.stderr)
        return 1
    if not auth.user_count(conn):
        print("No account yet. Run first: python -m gymtracker setup", file=sys.stderr)
        return 1
    from .server import make_server

    httpd = make_server(config, conn, config.port)
    print("GymTracker listening on %s:%d (schema %d)" % (config.host, config.port, version), flush=True)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
