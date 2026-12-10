# برش داشبورد کامل v1.6.8 به سه بخش هم‌اندازهٔ نسخهٔ ۱.۶.۷
from PIL import Image

SRC = "scripts/report-assets/system-v168/04-dashboard-full.png"
OUT = "scripts/report-assets/system-v168"

im = Image.open(SRC)
W, H = im.size  # 1440 x 2939
third = round(H / 3)

# مرزهای واقعی بخش‌ها: کف واریانس پیکسلی (فاصلهٔ بین کارت‌ها) در y≈۱۱۱۸ و y≈۲۲۳۸
bounds = [
    (0, 0, W, 1118),
    (0, 1118, W, 2238),
    (0, 2238, W, H),
]
for i, (x1, y1, x2, y2) in enumerate(bounds, 1):
    part = im.crop((x1, y1, x2, y2))
    part.save(f"{OUT}/04-dashboard-part{i}.png")
    print(f"part{i}", part.size)
