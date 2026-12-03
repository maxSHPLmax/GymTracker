"""Command line: `python -m gymtracker_server serve | create-user NAME | check`."""
import argparse
import getpass
import sys

from . import auth
from .backup import backup, restore
from .config import Config
from .db import connect, migrate, schema_version
from .http import make_server


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(prog="gymtracker_server")
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("serve", help="run the HTTP server")
    cu = sub.add_parser("create-user", help="create a user (the first run creates the owner)")
    cu.add_argument("username")
    cu.add_argument("--password-stdin", action="store_true", help="read the password from stdin instead of prompting")
    bk = sub.add_parser("backup", help="online backup of the database to a file")
    bk.add_argument("dest")
    rs = sub.add_parser("restore", help="replace the database with a backup (stop the server first)")
    rs.add_argument("source")
    sub.add_parser("check", help="open the database, apply migrations, print the schema version")
    args = parser.parse_args(argv)
    config = Config.from_env()

    if args.cmd == "serve":
        server = make_server(config)
        print(f"GymTracker server on {config.host}:{config.port}, database {config.db_path}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        return 0

    if args.cmd == "backup":
        backup(config.db_path, args.dest)
        print(f"Backup written to {args.dest}")
        return 0
    if args.cmd == "restore":
        restore(args.source, config.db_path)
        print(f"Database restored from {args.source}")
        return 0

    conn = connect(config.db_path)
    migrate(conn)
    if args.cmd == "check":
        print(f"schema {schema_version(conn)}, users {auth.user_count(conn)}")
        return 0
    if args.cmd == "create-user":
        password = sys.stdin.readline().rstrip("\n") if args.password_stdin else getpass.getpass("Password (min 8 characters): ")
        try:
            auth.create_user(conn, args.username, password)
        except ValueError as e:
            print(f"Error: {e}", file=sys.stderr)
            return 2
        except Exception as e:  # e.g. the user exists
            print(f"Error: {e}", file=sys.stderr)
            return 1
        print(f"User {args.username} created")
        return 0
    return 1


if __name__ == "__main__":
    sys.exit(main())
