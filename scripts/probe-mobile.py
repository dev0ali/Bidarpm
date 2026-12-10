import asyncio, json
from playwright.async_api import async_playwright

async def main():
    token = None
    for line in open('/tmp/jar16-dev_example.com.txt'):
        if 'next-auth.session-token' in line:
            token = line.strip().lstrip('#').split('\t')[-1]
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width":390,"height":844})
        await ctx.add_cookies([{"name":"next-auth.session-token","value":token,"domain":"127.0.0.1","path":"/","httpOnly":True,"sameSite":"Lax"}])
        page = await ctx.new_page()
        await page.goto("http://127.0.0.1:3000/", wait_until="networkidle")
        info = await page.evaluate("""() => {
          const out = [];
          for (const el of document.querySelectorAll('*')) {
            const r = el.getBoundingClientRect();
            if (r.width > 0 && r.width > 391) {
              out.push({tag: el.tagName, cls: (el.className||'').toString().slice(0,100), left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width)});
            }
          }
          return {scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, bodyWidth: document.body.getBoundingClientRect().width, wide: out.slice(0,15)};
        }""")
        print(json.dumps(info, ensure_ascii=False, indent=2))
        await browser.close()

asyncio.run(main())
