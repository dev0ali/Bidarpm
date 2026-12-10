#!/usr/bin/env python3
"""Restore the user-provided database dump into db/custom.db, then verify."""
import sqlite3
import sys

DUMP = '/home/z/my-project/.deploy-tmp/v166/database-dump.sql'
DB = '/home/z/my-project/db/custom.db'

sql = open(DUMP, encoding='utf-8').read()

conn = sqlite3.connect(DB)
conn.execute('PRAGMA foreign_keys=OFF')
try:
    conn.executescript(sql)
    conn.commit()
    print('restore: OK')
except sqlite3.Error as e:
    print('restore FAILED:', e)
    sys.exit(1)

cur = conn.cursor()
tables = [r[0] for r in cur.execute(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")]
print('tables:', len(tables))
counts = {}
for t in tables:
    counts[t] = cur.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0]
for t, n in sorted(counts.items()):
    if n:
        print(f'  {t}: {n}')
conn.close()
