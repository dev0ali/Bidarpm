#!/usr/bin/env python3
"""Screenshot the PUBLISHED Bidar site (public URL) with session-cookie injection."""
import asyncio
from playwright.async_api import async_playwright

BASE = "https://bidar-project-ja7q.zai-ai.site"
DOMAIN = "bidar-project-ja7q.zai-ai.site"
OUT = "/home/z/my-project/download"


def token_from_jar(path):
    with open(path) as f:
        for line in f:
            clean = line.strip()
            if clean.startswith("#HttpOnly_"):
                clean = clean[len("#HttpOnly_"):]
            elif clean.startswith("#") or not clean:
                continue
            parts = clean.split("\t")
            if len(parts) >= 7 and "session-token" in parts[5]:
                return parts[6]
    return None


async def shoot(browser, token, url, path, label):
    ctx = await browser.new_context(viewport={"width": 1440, "height": 900}, locale="fa-IR")
    await ctx.add_cookies([
        {
            "name": "__Secure-next-auth.session-token",
            "value": token,
            "domain": DOMAIN,
            "path": "/",
            "httpOnly": True,
            "secure": True,
            "sameSite": "Lax",
        }
    ])
    page = await ctx.new_page()
    await page.goto(url, wait_until="networkidle")
    await page.wait_for_timeout(2500)
    await page.screenshot(path=path)
    print(f"saved {label} -> {path} | url: {page.url}")
    await ctx.close()


async def main():
    tok = token_from_jar("/tmp/pub-dev.jar")
    assert tok, "no session token in public dev jar"
    cli_tok = token_from_jar("/tmp/pub-cli.jar")
    assert cli_tok, "no session token in public client jar"
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(args=["--no-sandbox"])
        ctx0 = await browser.new_context(viewport={"width": 1440, "height": 900}, locale="fa-IR")
        p0 = await ctx0.new_page()
        await p0.goto(BASE, wait_until="networkidle")
        await p0.wait_for_timeout(2000)
        await p0.screenshot(path=f"{OUT}/bidar-public-landing.png")
        print("saved public landing")
        await ctx0.close()
        await shoot(browser, tok, f"{BASE}/dashboard", f"{OUT}/bidar-public-dashboard.png", "public dashboard")
        await shoot(browser, cli_tok, f"{BASE}/client", f"{OUT}/bidar-public-client.png", "public client panel")
        await browser.close()


asyncio.run(main())
