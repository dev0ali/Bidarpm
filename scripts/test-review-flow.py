import asyncio, json, subprocess
from playwright.async_api import async_playwright

BASE="http://127.0.0.1:3000"
PID="cmx7fpjqy0003oxlsuoxrgnpf"

def token_from(jar):
    for line in open(jar):
        if 'next-auth.session-token' in line:
            return line.strip().lstrip('#').split('\t')[-1]
    return None

async def main():
    token = token_from('/tmp/jar16-client_example.com.txt')
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width":1440,"height":900}, locale="fa-IR")
        await ctx.add_cookies([{"name":"next-auth.session-token","value":token,"domain":"127.0.0.1","path":"/","httpOnly":True,"sameSite":"Lax"}])
        page = await ctx.new_page()
        await page.goto(f"{BASE}/projects/{PID}", wait_until="networkidle")
        await page.wait_for_timeout(1200)
        # click first review queue action
        link = page.get_by_text("بررسی و تصمیم").first
        await link.click()
        await page.wait_for_timeout(1800)
        sheet_visible = await page.get_by_text("بررسی ناظر").first.is_visible()
        print("review panel visible:", sheet_visible)
        body0 = await page.locator("body").inner_text()
        print("BODY SNIP:", body0[:1200].replace("\n"," | "))
        await page.screenshot(path="/home/z/my-project/download/v16-review-sheet.png")
        approve = page.get_by_role("button", name="تأیید و انجام‌شده")
        print("approve count:", await approve.count())
        if await approve.count() == 0:
            await browser.close(); return
        await approve.click()
        await page.wait_for_timeout(2500)
        body = await page.locator("body").inner_text()
        print("toast ok:", "کار تأیید شد" in body)
        print("status done visible:", "انجام‌شده" in body)
        await page.screenshot(path="/home/z/my-project/download/v16-review-approved.png")
        await browser.close()

asyncio.run(main())
