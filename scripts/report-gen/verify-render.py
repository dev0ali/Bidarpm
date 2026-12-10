"""راستی‌آزمایی برنامه‌ای PDF رندرشدهٔ گزارش:
۱) متن هر صفحه (بدون صفحهٔ خالی، ترتیب محتوا، شمارهٔ صفحه)
۲) تحلیل پیکسلی: نسبت غیرسفید + رنگ غالب جلد + توزیع افقی متن (RTL باید راست‌سنگین باشد)
"""
import subprocess
from PIL import Image

PDF = "/tmp/render/Beidar-Phase0-Report.pdf"

# ۱) متن صفحات
txt = subprocess.run(["pdftotext", "-layout", PDF, "-"], capture_output=True, text=True).stdout
pages = txt.split("\f")
print("تعداد صفحات متن:", len([p for p in pages if p.strip()]))

def has(p, *words):
    return all(w in p for w in words)

checks = []
p1 = pages[0] if pages else ""
checks.append(("جلد: عنوان", has(p1, "گزارش بازبینی فاز صفر")))
checks.append(("جلد: نام محصول", has(p1, "سامانهٔ مدیریت پروژهٔ بیدار")))
checks.append(("جلد: برچسب لاتین", "BEIDAR" in p1.replace(" ", "")))
p2 = pages[1] if len(pages) > 1 else ""
checks.append(("فهرست: عنوان", has(p2, "فهرست مطالب")))
checks.append(("فهرست: ورودی‌ها", p2.count("خلاصهٔ اجرایی") >= 1))
checks.append(("فهرست: پیوست", has(p2, "پیوست")))
p3 = pages[2] if len(pages) > 2 else ""
checks.append(("بدنه: خلاصهٔ اجرایی", has(p3, "خلاصهٔ اجرایی")))
checks.append(("بدنه: جدول ۱", has(p3, "جدول ۱")))
blank = [i + 1 for i, p in enumerate(pages[:-1]) if len(p.strip()) < 5]
checks.append(("هیچ صفحهٔ خالی", not blank))
last = pages[-2] if len(pages) > 1 else ""
checks.append(("پایان: جمع‌بندی/پیوست", has(last, "پیوست") or has(last, "تست‌های اجراشده") or has(last, "جدول ۹")))

for name, ok in checks:
    print(("OK  " if ok else "FAIL"), name)
if blank:
    print("!! صفحات خالی:", blank)

# ۲) تحلیل پیکسلی
print("\n== تحلیل پیکسلی ==")
for i in range(1, 16):
    try:
        im = Image.open(f"/tmp/render/page-{i:02d}.jpg").convert("RGB")
    except FileNotFoundError:
        continue
    w, hgt = im.size
    px = im.load()
    total = w * hgt
    dark = 0
    left_ink = 0
    right_ink = 0
    for y in range(0, hgt, 4):
        for x in range(0, w, 4):
            r, g, b = px[x, y]
            if r + g + b < 600:
                dark += 1
                if x < w // 2:
                    left_ink += 1
                else:
                    right_ink += 1
    ink = dark / ((total // 16) + 1)
    side = "راست‌سنگین" if right_ink > left_ink * 1.2 else ("چپ‌سنگین" if left_ink > right_ink * 1.2 else "متعادل")
    print(f"صفحه {i:2d}: نسبت جوهر {ink:6.1%} | توزیع: {side}")

# رنگ غالب جلد
im = Image.open("/tmp/render/page-01.jpg").convert("RGB")
w, hgt = im.size
px = im.load()
samples = [px[x, y] for y in range(0, hgt, 20) for x in range(0, w, 20)]
purple = sum(1 for r, g, b in samples if r < 130 and g < 100 and b > r and b > 60)
print(f"\nجلد بنفش تیره: {purple / len(samples):.1%} از نمونه‌ها (انتظار: بالای ۸۰٪)")
