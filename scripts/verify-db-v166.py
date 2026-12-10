import os
"""Post-migration verification of the restored v1.6.6 database + demo password reset."""
import sqlite3
import subprocess
import json

DB = '/home/z/my-project/db/custom.db'
conn = sqlite3.connect(DB)
cur = conn.cursor()

print('== _prisma_migrations applied ==')
for r in cur.execute("SELECT migration_name FROM _prisma_migrations ORDER BY migration_name"):
    print(' ', r[0])

print('== Project row (status, phase) ==')
for r in cur.execute('SELECT name, status, phase, "reviewRequired" FROM Project'):
    print(' ', r)

print('== Task statuses (post-migration) ==')
for r in cur.execute('SELECT title, status FROM Task'):
    print(' ', r[1], '|', r[0][:40])

print('== ProjectMember roles ==')
for r in cur.execute('SELECT role, isActive FROM ProjectMember'):
    print(' ', r)

print('== Document columns/category ==')
for r in cur.execute('SELECT title, type, category, currentVersionNumber, status, createdById IS NOT NULL FROM Document'):
    print(' ', r)

print('== DocumentVersion rows ==')
for r in cur.execute('SELECT documentId, versionNumber, isCurrent, changeSummary FROM DocumentVersion'):
    print(' ', r)

print('== PasswordResetRequest tracking ==')
try:
    for r in cur.execute('SELECT trackingCode, status FROM PasswordResetRequest'):
        print(' ', r)
except sqlite3.Error as e:
    print(' ', 'ERROR', e)

print('== User columns (v1.6.4 flags) ==')
for r in cur.execute('SELECT email, globalRole, mustChangePassword, lastLoginAt FROM User'):
    print(' ', r)

print('== Milestone columns ==')
cols = [c[1] for c in cur.execute('PRAGMA table_info(Milestone)')]
print(' ', [c for c in cols if c in ('ownerId', 'requiresApproval', 'approvedAt', 'approvedById')])

print('== TaskMention exists ==')
print(' ', bool(cur.execute("SELECT name FROM sqlite_master WHERE name='TaskMention'").fetchone()))

print('== password reset to documented demo values ==')
cands = {'dev@example.com': os.environ.get("QA_DEV_PASSWORD", ""), 'client@example.com': os.environ.get("QA_CLIENT_PASSWORD", "")}
import re
text = open('/home/z/my-project/download/Bidar-credentials-fa.txt', encoding='utf-8').read()
pw_by_len = {}
for m in re.finditer(r'رمز:\s+(\S+)', text):
    pw_by_len[len(m.group(1))] = m.group(1)
for email, _ in cands.items():
    ph = cur.execute('SELECT passwordHash FROM User WHERE email=?', (email,)).fetchone()[0]
    out = subprocess.run(['node', '/home/z/my-project/.deploy-tmp/bcrypt_check.mjs', ph,
                          json.dumps(list(pw_by_len.values()))], capture_output=True, text=True)
    print(' ', email, 'current hash matches any documented password:', 'MATCH' in out.stdout)

conn.commit()
conn.close()
