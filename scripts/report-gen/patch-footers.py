"""پس‌پردازش docx: قالب‌بندی فیلد شمارهٔ صفحه + حذف pgNumType خالی (سازگاری WPS)"""
import re
import sys
import zipfile
import os

path = sys.argv[1]
tmp = path + ".tmp"

zin = zipfile.ZipFile(path)
zout = zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED)

for item in zin.infolist():
    data = zin.read(item.filename)
    if re.match(r"word/footer\d*\.xml$", item.filename):
        s = data.decode("utf-8")
        s = re.sub(
            r"(<w:instrText[^>]*>)\s*PAGE\s*(</w:instrText>)",
            lambda m: m.group(1) + " PAGE \\* arabic \\* MERGEFORMAT " + m.group(2),
            s,
        )
        data = s.encode("utf-8")
    elif item.filename == "word/document.xml":
        s = data.decode("utf-8")
        s = s.replace("<w:pgNumType/>", "")
        data = s.encode("utf-8")
    elif item.filename == "word/styles.xml":
        # راست‌به‌چپ کردن استایل‌های فهرست (TOC1..TOC3)
        s = data.decode("utf-8")

        def add_bidi(m):
            block = m.group(0)
            if "<w:bidi/>" in block:
                return block
            # ترتیب مجاز OOXML: bidi باید بعد از tabs و قبل از spacing/ind/jc باشد
            for anchor in ("<w:spacing", "<w:ind", "<w:jc"):
                idx = block.find(anchor)
                if idx != -1:
                    return block[:idx] + "<w:bidi/>" + block[idx:]
            return block.replace("</w:pPr>", "<w:bidi/></w:pPr>")

        s = re.sub(
            r'<w:style [^>]*w:styleId="TOC[123]".*?</w:style>',
            add_bidi,
            s,
            flags=re.S,
        )
        data = s.encode("utf-8")
    zout.writestr(item, data)

zout.close()
zin.close()
os.replace(tmp, path)
print("پابرگ‌ها اصلاح و pgNumType خالی حذف شد:", path)
