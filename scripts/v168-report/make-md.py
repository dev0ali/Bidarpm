# -*- coding: utf-8 -*-
"""Build the self-contained Persian Markdown change report for Bidar v1.6.8.

Reads scripts/v168-report/report-template.md, replaces {{IMG:name.png}}
placeholders with downscaled JPEG data URIs, writes
download/BEIDAR-v1.6.8-change-report-fa.md
"""
import base64
import io
import os
import re
import sys

from PIL import Image

ROOT = "/home/z/my-project"
TEMPLATE = os.path.join(ROOT, "scripts/v168-report/report-template.md")
IMG_DIR = os.path.join(ROOT, "scripts/report-assets/v168-split")
OUT = os.path.join(ROOT, "download/BEIDAR-v1.6.8-change-report-fa.md")

MAX_W = 860          # px, enough for readability
QUALITY = 66         # JPEG quality


def to_data_uri(path: str) -> str:
    im = Image.open(path)
    im = im.convert("RGB")
    if im.width > MAX_W:
        h = round(im.height * MAX_W / im.width)
        im = im.resize((MAX_W, h), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=QUALITY, optimize=True)
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/jpeg;base64,{b64}"


def main() -> None:
    with open(TEMPLATE, "r", encoding="utf-8") as f:
        md = f.read()

    placeholders = re.findall(r"\{\{IMG:([^}]+)\}\}", md)
    total = 0
    for name in placeholders:
        p = os.path.join(IMG_DIR, name)
        if not os.path.exists(p):
            print(f"MISSING IMAGE: {p}")
            sys.exit(1)
        uri = to_data_uri(p)
        total += len(uri)
        md = md.replace(f"{{{{IMG:{name}}}}}", f"![{name}]({uri})")

    # sanity: no leftover placeholders, no CJK/ASCII-art issues
    assert "{{IMG:" not in md
    # Persian comma check: no full-width Chinese comma should exist
    assert "\uff0c" not in md, "Chinese full-width comma found!"

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(md)

    lines = md.count("\n")
    imgs = len(placeholders)
    print(f"written {OUT}")
    print(f"size: {os.path.getsize(OUT)/1024:.0f} KB | lines: {lines} | embedded images: {imgs} | image bytes: {total/1024:.0f} KB")


if __name__ == "__main__":
    main()
