#!/usr/bin/env python3
import os
"""Bidar v1.6 screenshots via NextAuth session-cookie injection."""
import asyncio
import json
import subprocess
from playwright.async_api import async_playwright

BASE = "http://127.0.0.1:3000"
OUT = "/home/z/my-project/download"


def login_cookie(email, password):
    jar = f"/tmp/jar16-{email.replace('@', '_')}.txt"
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
            if "next-auth.session-token" in line:
                parts = line.strip().lstrip("#").split("\t")
                if len(parts) >= 7:
                    token = parts[-1]
    if not token:
        raise RuntimeError(f"session-token not found for {email}")
    return token


async def shoot(browser, token, url, filename, viewport=None, full=False):
    ctx = await browser.new_context(
        viewport=viewport or {"width": 1440, "height": 900}, locale="fa-IR"
    )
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
    await page.wait_for_timeout(1500)
    path = f"{OUT}/{filename}"
    await page.screenshot(path=path, full_page=full)
    print(f"saved {filename} | url={page.url} | title={await page.title()}")
    await ctx.close()


async def main():
    mehdi = login_cookie("dev@example.com", os.environ.get("QA_DEV_PASSWORD", ""))
    sara = login_cookie("client@example.com", os.environ.get("QA_CLIENT_PASSWORD", ""))
    maryam = login_cookie("maryam@bidar.local", os.environ.get("QA_DEMO_PASSWORD", ""))
    neda = login_cookie("neda@bidar.local", os.environ.get("QA_DEMO_PASSWORD", ""))
    negar = login_cookie("negar@bidar.local", os.environ.get("QA_DEMO_PASSWORD", ""))

    pid1 = json.loads(subprocess.run(
        ["node", "-e", "const{PrismaClient}=require('@prisma/client');const d=new PrismaClient();d.project.findFirst({where:{code:'BDR-1001'}}).then(p=>{console.log(JSON.stringify(p.id));return d.$disconnect()})"],
        capture_output=True, text=True, cwd="/home/z/my-project", check=True,
    ).stdout)
    pid5 = json.loads(subprocess.run(
        ["node", "-e", "const{PrismaClient}=require('@prisma/client');const d=new PrismaClient();d.project.findFirst({where:{code:'BDR-1005'}}).then(p=>{console.log(JSON.stringify(p.id));return d.$disconnect()})"],
        capture_output=True, text=True, cwd="/home/z/my-project", check=True,
    ).stdout)

    async with async_playwright() as pw:
        browser = await pw.chromium.launch(args=["--no-sandbox"])
        await shoot(browser, mehdi, f"{BASE}/", "v16-home-mehdi.png")
        await shoot(browser, mehdi, f"{BASE}/tasks", "v16-tasks.png")
        await shoot(browser, sara, f"{BASE}/inbox", "v16-inbox-sara.png")
        await shoot(browser, sara, f"{BASE}/projects/{pid1}", "v16-project-observer.png")
        await shoot(browser, maryam, f"{BASE}/projects/{pid5}", "v16-project-suspended.png")
        await shoot(browser, neda, f"{BASE}/projects/{pid1}?tab=tasks", "v16-project-executor.png")
        await shoot(browser, negar, f"{BASE}/admin/projects", "v16-admin-projects.png")
        await shoot(browser, mehdi, f"{BASE}/", "v16-home-mobile.png", viewport={"width": 390, "height": 844})
        await browser.close()


asyncio.run(main())
