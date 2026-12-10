#!/usr/bin/env python3
"""Parse prisma/schema.prisma -> JSON with models, fields, relations."""
import re, json

src = open('/home/z/my-project/prisma/schema.prisma', encoding='utf-8').read()

models = []
# match model blocks including doc comments
for m in re.finditer(r'^model\s+(\w+)\s*\{(.*?)^\}', src, re.M | re.S):
    name, body = m.group(1), m.group(2)
    fields = []
    pending_doc = ''
    for raw in body.splitlines():
        line = raw.strip()
        dm = re.match(r'///\s*(.*)', line)
        if dm:
            pending_doc = (pending_doc + ' ' + dm.group(1).strip()).strip()
            continue
        if not line or line.startswith('@@') or line.startswith('//'):
            continue
        parts = line.split()
        if len(parts) >= 2 and not line.startswith('['):
            fields.append({
                'name': parts[0],
                'type': ' '.join(parts[1:]),
                'doc': pending_doc,
            })
            pending_doc = ''
    attrs = [l.strip() for l in body.splitlines() if l.strip().startswith('@@')]
    models.append({'name': name, 'fields': fields, 'attrs': attrs})

out = {'models': models}
json.dump(out, open('/tmp/prisma-models.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(f"models={len(models)}")
total_fields = sum(len(m['fields']) for m in models)
print(f"total_fields={total_fields}")
for mod in models:
    print(f"  {mod['name']}: {len(mod['fields'])}")
