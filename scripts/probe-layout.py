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
          const aside = document.querySelector('aside');
          const main = document.querySelector('main');
          const cards = Array.from(document.querySelectorAll('a[href*="filter="], a[href="/inbox"]'));
          return {
            aside: aside ? aside.getBoundingClientRect().width : null,
            asideLeft: aside ? aside.getBoundingClientRect().left : null,
            main: main ? main.getBoundingClientRect().width : null,
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
            cards: cards.slice(0,4).map(a => ({text: a.innerText, html: a.innerHTML.slice(0,200)})),
          };
        }""")
        print(json.dumps(info, ensure_ascii=False, indent=2))
        await browser.close()

asyncio.run(main())
