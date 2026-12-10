#!/usr/bin/env python3
import os
"""Bidar v1.5.1 screenshots via NextAuth session-cookie injection (robust, no UI form)."""
import asyncio
import json
import subprocess
from playwright.async_api import async_playwright

BASE = "http://127.0.0.1:3000"
OUT = "/home/z/my-project/download"


def login_cookie(email, password):
    """NextAuth credentials login via curl; return session-token cookie value."""
    jar = f"/tmp/jar-{email.replace('@', '_')}.txt"
    subprocess.run(["rm", "-f", jar], check=False)
    csrf = json.loads(
        subprocess.run(
            ["curl", "-s", "-c", jar, f"{BASE}/api/auth/csrf"],
            capture_output=True, text=True, check=True,
        ).stdout
    )["csrfToken"]
    subprocess.run(
        [
            "curl", "-s", "-b", jar, "-c", jar, "-o", "/dev/null",
            "-X", "POST", f"{BASE}/api/auth/callback/credentials",
            "-H", "Content-Type: application/x-www-form-urlencoded",
            "-H", "User-Agent: Mozilla/5.0",
            "--data-urlencode", f"csrfToken={csrf}",
            "--data-urlencode", f"email={email}",
            "--data-urlencode", f"password={password}",
            "--data-urlencode", "json=true",
        ],
        check=True,
    )
    token = None
    with open(jar) as f:
        for line in f:
            # HttpOnly cookies appear as "#HttpOnly_127.0.0.1\t..." — keep those too
            clean = line.strip().lstrip("#").split("_", 1)[-1] if line.startswith("#HttpOnly_") else line.strip()
            if "next-auth.session-token" in clean:
                parts = clean.strip().split("\t")
                if len(parts) >= 7:
                    token = parts[-1]
    if not token:
        raise RuntimeError(f"session-token not found in {jar} — login failed")
    return token


async def shoot(browser, token, url, path, label):
    ctx = await browser.new_context(viewport={"width": 1440, "height": 900}, locale="fa-IR")
    await ctx.add_cookies([
        {
            "name": "next-auth.session-token",
            "value": token,
            "domain": "127.0.0.1",
            "path": "/",
            "httpOnly": True,
            "sameSite": "Lax",
        }
    ])
    page = await ctx.new_page()
    await page.goto(url, wait_until="networkidle")
    await page.wait_for_timeout(1800)
    await page.screenshot(path=path)
    print(f"saved {label} -> {path} | url: {page.url}")
    await ctx.close()


async def main():
    dev_tok = login_cookie("dev@example.com", os.environ.get("QA_DEV_PASSWORD", ""))
    cli_tok = login_cookie("client@example.com", os.environ.get("QA_CLIENT_PASSWORD", ""))
    assert dev_tok, "dev session-token missing"
    assert cli_tok, "client session-token missing"
    print("session tokens acquired")

    async with async_playwright() as pw:
        browser = await pw.chromium.launch(args=["--no-sandbox"])
        # 1) login page (fresh, no session)
        ctx0 = await browser.new_context(viewport={"width": 1440, "height": 900}, locale="fa-IR")
        p0 = await ctx0.new_page()
        await p0.goto(f"{BASE}/login", wait_until="networkidle")
        await p0.wait_for_timeout(1500)
        await p0.screenshot(path=f"{OUT}/bidar-login-page.png")
        print("saved login page")
        await ctx0.close()

        await shoot(browser, dev_tok, f"{BASE}/dashboard", f"{OUT}/bidar-dev-dashboard.png", "dev dashboard")
        await shoot(browser, dev_tok, f"{BASE}/tasks", f"{OUT}/bidar-tasks-page.png", "tasks page")
        await shoot(browser, dev_tok, f"{BASE}/projects", f"{OUT}/bidar-projects-page.png", "projects page")
        await shoot(browser, cli_tok, f"{BASE}/client", f"{OUT}/bidar-client-dashboard.png", "client dashboard")
        await browser.close()


asyncio.run(main())
