"""Split tall v1.6.8 screenshots into page-sized halves for the docx report."""
from PIL import Image
import os

SRC = "/home/z/my-project/scripts/report-assets/v168"
OUT = "/home/z/my-project/scripts/report-assets/v168-split"
os.makedirs(OUT, exist_ok=True)

# full-page shots that need splitting: name -> (parts)
TALL = {
    "01-dashboard-actions.png": 2,
    "02-members-tab.png": 2,
}

for name in sorted(os.listdir(SRC)):
    if not name.endswith(".png"):
        continue
    im = Image.open(os.path.join(SRC, name))
    w, h = im.size
    if name in TALL:
        n = TALL[name]
        chunk = (h + n - 1) // n
        for i in range(n):
            box = (0, i * chunk, w, min((i + 1) * chunk, h))
            part = im.crop(box)
            base = name.replace(".png", "")
            out_path = os.path.join(OUT, f"{base}-p{i+1}.png")
            part.save(out_path, optimize=True)
            print(out_path, part.size)
    else:
        out_path = os.path.join(OUT, name)
        im.save(out_path, optimize=True)
        print(out_path, im.size)
