import os
import re

ROOT = '/home/z/my-project'
EXTS = {'.ts', '.tsx', '.js', '.mjs', '.json', '.prisma', '.css', '.md'}

def scan(path):
    issues = []
    try:
        data = open(path, 'rb').read()
        text = data.decode('utf-8')
    except Exception:
        return issues
    for i, line in enumerate(text.split('\n'), 1):
        if line.count('[') < line.count(']'):
            issues.append((']>' + '[', i, line[:150]))
        # headers/hidden/href/height/handle/https that lost their bracket
        for m in re.finditer(r'(?<!\[)\b(headers|hidden|href|height|handle\w*|html|home|h1|h2|h3|hour|hover|hash|hono|http)\b', line):
            # only suspicious if a ']' appears later in the same line without '['
            tail = line[m.end():]
            if ']' in tail and '[' not in tail:
                issues.append(('word', i, line[:150]))
                break
    return issues

bad = []
for dirpath, dirnames, filenames in os.walk(ROOT):
    dirnames[:] = [d for d in dirnames if d not in {'.next', 'node_modules', '.git', '.deploy-tmp', '.zcode-site', 'cache', 'tool-results', 'skills', 'download', 'upload', 'data'}]
    for fn in filenames:
        if os.path.splitext(fn)[1] in EXTS:
            p = os.path.join(dirpath, fn)
            iss = scan(p)
            if iss:
                bad.append((p, iss))

for p, iss in bad[:60]:
    print('===', p.replace(ROOT + '/', ''), f'({len(iss)} flags)')
    for kind, ln, txt in iss[:6]:
        print(f'  L{ln} [{kind}] {txt}')
print('files flagged:', len(bad))
