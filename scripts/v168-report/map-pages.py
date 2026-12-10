import fitz, json, re, unicodedata, difflib, sys

pdf = sys.argv[1]
d = fitz.open(pdf)
heads = json.load(open('/tmp/v168-report-headings.json'))

def norm(s):
    s = s.replace('\u200c', '').replace('\u200f', '')
    s = unicodedata.normalize('NFKC', s)
    s = re.sub(r'[\u064B-\u0652\u0670\u0653-\u0655\u0640]', '', s)
    s = s.replace('ي', 'ی').replace('ك', 'ک').replace('ة', 'ه')
    s = s.replace('أ', 'ا').replace('إ', 'ا').replace('آ', 'ا').replace('ؤ', 'و').replace('ئ', 'ی')
    return re.sub(r'[\s\.،:؛«»\-—–\(\)·]+', '', s)

def heading_lines(pno):
    page = d[pno]
    items = []
    for b in page.get_text('dict')['blocks']:
        for l in b.get('lines', []):
            for s in l['spans']:
                if s['size'] >= 11.8:
                    items.append((round(s['bbox'][1] / 4) * 4, s['bbox'][0], s['text']))
    groups = {}
    for y, x, t in items:
        groups.setdefault(y, []).append((x, t))
    return [''.join(t for x, t in sorted(groups[y], key=lambda z: -z[0])) for y in sorted(groups)]

pages = [heading_lines(i) for i in range(d.page_count)]
body_start = None
for i in range(d.page_count):
    if any('هاجراووضعیت' in norm(l) for l in pages[i]):
        body_start = i
        break
if body_start is None:
    raise SystemExit('body start not found')

cur = body_start
res = {}
misses = []
for h in heads:
    core = norm(re.sub(r'^[۰-۹\d\.\s]+', '', h['text']))
    best = None
    for i in range(cur, d.page_count):
        for ln in pages[i]:
            n = norm(re.sub(r'^[۰-۹\d\.\s]+', '', ln))
            if not n:
                continue
            r = difflib.SequenceMatcher(None, core, n).ratio()
            if core in n or n in core or r > 0.78:
                best = i
                break
        if best is not None:
            break
    if best is None:
        misses.append(h['text'])
        continue
    res[h['text']] = best - body_start + 1
    cur = best

json.dump(res, open('/tmp/v168-report-pages.json', 'w'), ensure_ascii=False, indent=1)
print('body_start_pdf', body_start + 1, 'mapped', len(res), 'misses', misses)
