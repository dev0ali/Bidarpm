import fitz, json, re, unicodedata, difflib, sys

pdf = sys.argv[1]
d = fitz.open(pdf)
heads = json.load(open('/tmp/source-report-headings.json'))

def norm(s):
    s = s.replace('\u200c', '').replace('\u200f', '')
    s = unicodedata.normalize('NFKC', s)
    s = re.sub(r'[\u064B-\u0652\u0670\u0653-\u0655\u0640]', '', s)
    s = s.replace('ي', 'ی').replace('ك', 'ک').replace('ة', 'ه')
    s = s.replace('أ', 'ا').replace('إ', 'ا').replace('آ', 'ا').replace('ؤ', 'و').replace('ئ', 'ی')
    return re.sub(r'[\s\.،:؛«»\-—–]+', '', s)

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
    # ادغام نوارهای عمودی نزدیک: خط پایهٔ فونت لاتین و فارسی در سرفصل‌های دوزبانه کمی فرق دارد
    merged = {}
    cur_key = None
    for k in sorted(groups):
        if cur_key is not None and k - cur_key <= 8:
            merged[cur_key].extend(groups[k])
        else:
            cur_key = k
            merged[cur_key] = list(groups[k])
    return [''.join(t for x, t in sorted(merged[y], key=lambda z: -z[0])) for y in sorted(merged)]

pages = [heading_lines(i) for i in range(d.page_count)]
body_start = None
for i in range(d.page_count):
    if any('اینسندوروشخواندنش' in norm(l) for l in pages[i]):
        body_start = i
        break
if body_start is None:
    raise SystemExit('body start not found')

from collections import Counter

def char_sim(a, b):
    if not a or not b:
        return 0.0
    ca, cb = Counter(a), Counter(b)
    inter = sum((ca & cb).values())
    return 2.0 * inter / (len(a) + len(b))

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
            in_ok = (core in n) or (n in core and len(n) >= max(6, int(len(core) * 0.7)))
            # شباهت مجموعهٔ حروف: مقاوم در برابر جابه‌جایی واژه‌ها در رندر RTL
            scrambled = char_sim(core, n) > 0.85 and abs(len(core) - len(n)) <= 4
            if in_ok or r > 0.78 or scrambled:
                best = i
                break
        if best is not None:
            break
    if best is None:
        misses.append(h['text'])
        continue
    res[h['text']] = best - body_start + 1
    cur = best

json.dump(res, open('/tmp/source-report-pages.json', 'w'), ensure_ascii=False, indent=1)
print('body_start_pdf', body_start + 1, 'mapped', len(res), 'misses', misses)
