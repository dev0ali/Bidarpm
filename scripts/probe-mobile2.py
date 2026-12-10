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
          const target = document.querySelector('div.space-y-4.xl\\\\:col-span-2');
          if (!target) return 'no target';
          const rows = [];
          const walk = (el, depth) => {
            const r = el.getBoundingClientRect();
            rows.push({depth, tag: el.tagName, cls: (el.className||'').toString().slice(0,60), w: Math.round(r.width), l: Math.round(r.left), scrollW: el.scrollWidth});
            if (depth < 3) for (const c of Array.from(el.children)) walk(c, depth+1);
          };
          walk(target, 0);
          return rows.slice(0, 40);
        }""")
        print(json.dumps(info, ensure_ascii=False, indent=1))
        await browser.close()

asyncio.run(main())
