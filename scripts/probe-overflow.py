import asyncio, json
from playwright.async_api import async_playwright

async def main():
    token = None
    for line in open('/tmp/jar16-dev_example.com.txt'):
        if 'next-auth.session-token' in line:
            token = line.strip().lstrip('#').split('\t')[-1]
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width":1440,"height":900})
        await ctx.add_cookies([{"name":"next-auth.session-token","value":token,"domain":"127.0.0.1","path":"/","httpOnly":True,"sameSite":"Lax"}])
        page = await ctx.new_page()
        await page.goto("http://127.0.0.1:3000/", wait_until="networkidle")
        info = await page.evaluate("""() => {
          const out = [];
          for (const el of document.querySelectorAll('*')) {
            const r = el.getBoundingClientRect();
            if (r.width > 0 && (r.right > 1441 || r.left < -1)) {
              out.push({tag: el.tagName, cls: (el.className||'').toString().slice(0,80), left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width)});
            }
          }
          return out.slice(0, 20);
        }""")
        print(json.dumps(info, ensure_ascii=False, indent=2))
        await browser.close()

asyncio.run(main())
