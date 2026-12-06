#!/usr/bin/env python3
"""Back up the live Droplet database and retain five daily snapshots."""

import argparse
from contextlib import closing
from datetime import datetime, timezone
import fcntl
import os
from pathlib import Path
import sqlite3
import tempfile
from time import monotonic


def backup_database(source, directory):
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    with (directory / '.backup.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        day = datetime.now(timezone.utc).strftime('%Y-%m-%d')
        snapshot = directory / f'inspector-{day}.sqlite3'
        with tempfile.NamedTemporaryFile(prefix='.backup-', dir=directory, delete=False) as temporary:
            staging = Path(temporary.name)

        deadline = monotonic() + 300

        def check_deadline(_status, _remaining, _total):
            if monotonic() >= deadline:
                raise TimeoutError('SQLite backup did not finish within five minutes.')

        try:
            source_uri = f'{source.resolve().as_uri()}?mode=ro'
            with closing(sqlite3.connect(source_uri, uri=True)) as live:
                with closing(sqlite3.connect(staging)) as copy:
                    live.backup(copy, pages=256, progress=check_deadline)
                    copy.execute('PRAGMA journal_mode=DELETE')
                    if copy.execute('PRAGMA quick_check').fetchall() != [('ok',)]:
                        raise RuntimeError('SQLite backup failed its integrity check.')
            staging.replace(snapshot)
        finally:
            staging.unlink(missing_ok=True)

        snapshots = sorted(directory.glob('inspector-[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9].sqlite3'))
        for expired in snapshots[:-5]:
            expired.unlink()
        return snapshot


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='Path to the live db.sqlite3')
    parser.add_argument('--directory', type=Path, default=Path('/var/backups/inspector-db'))
    args = parser.parse_args()
    os.umask(0o077)
    print(backup_database(args.source, args.directory))


if __name__ == '__main__':
    main()
