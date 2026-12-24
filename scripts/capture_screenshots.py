"""Capture the demo screenshots with Playwright driving the installed Chrome."""
from __future__ import annotations

import json
import os
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://127.0.0.1:4173")
OUT = Path(os.environ.get("SHOT_DIR", "/workspace/civicmind/docs/screenshots"))
OUT.mkdir(parents=True, exist_ok=True)

ACCOUNTS = {
    "admin": ("admin@civicmind.gov.eg", "Admin123!"),
    "reviewer": ("hazem.elsayed@civicmind.gov.eg", "Reviewer123!"),
    "citizen": ("citizen@civicmind.gov.eg", "Citizen123!"),
}


def login(page, role: str):
    page.goto(f"{BASE}/login", wait_until="domcontentloaded")
    email, password = ACCOUNTS[role]
    page.fill('input[type="email"]', email)
    page.fill('input[type="password"]', password)
    page.click('button[type="submit"], form button')
    page.wait_for_timeout(2500)


def shot(page, name: str, wait: int = 2200):
    page.wait_for_timeout(wait)
    path = OUT / name
    page.screenshot(path=str(path), full_page=False)
    print("saved", path, flush=True)


def main() -> int:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", args=["--no-sandbox", "--disable-dev-shm-usage"])
        context = browser.new_context(viewport={"width": 1600, "height": 1000}, device_scale_factor=1)
        page = context.new_page()
        page.on("console", lambda msg: None)

        # public landing
        page.goto(BASE, wait_until="domcontentloaded")
        shot(page, "01-landing.png", 3500)

        # admin
        login(page, "admin")
        page.goto(f"{BASE}/admin", wait_until="domcontentloaded")
        shot(page, "02-admin-overview.png", 3500)

        page.goto(f"{BASE}/admin/map", wait_until="domcontentloaded")
        shot(page, "03-admin-city-map.png", 5000)

        page.goto(f"{BASE}/admin/analytics", wait_until="domcontentloaded")
        page.wait_for_timeout(2500)
        page.fill('input[placeholder]', "How many road damage reports this month?")
        page.click('button:has-text("Ask")')
        page.wait_for_timeout(3000)
        shot(page, "04-admin-analytics-analyst.png", 1500)

        page.goto(f"{BASE}/admin/ai", wait_until="domcontentloaded")
        shot(page, "05-admin-ai-intelligence.png", 2500)

        page.goto(f"{BASE}/admin/patterns", wait_until="domcontentloaded")
        shot(page, "06-admin-patterns.png", 4500)

        # find a report that has AI prediction + duplicate candidates
        report_id = page.evaluate(
            """async () => {
              const token = localStorage.getItem('civicmind_token');
              const headers = { Authorization: 'Bearer ' + token };
              const list = await (await fetch('/api/v1/admin/reports?page_size=120&sort=priority', { headers })).json();
              for (const item of list.items) {
                const detail = await (await fetch('/api/v1/reports/' + item.id, { headers })).json();
                if (detail.duplicates && detail.duplicates.length > 0 && detail.ai_prediction) return item.id;
              }
              return list.items[0]?.id;
            }"""
        )
        print("report with duplicates:", report_id, flush=True)
        page.goto(f"{BASE}/report/{report_id}", wait_until="domcontentloaded")
        shot(page, "07-report-detail-ai-duplicates.png", 3500)

        # reviewer queue
        page.goto(f"{BASE}/login", wait_until="domcontentloaded")
        page.evaluate("localStorage.clear()")
        login(page, "reviewer")
        page.goto(f"{BASE}/review", wait_until="domcontentloaded")
        shot(page, "08-review-queue.png", 2500)

        # arabic RTL view of the city map
        page.goto(f"{BASE}/admin/map", wait_until="domcontentloaded")
        page.click('button:has-text("العربية")')
        shot(page, "09-arabic-rtl-map.png", 4500)

        browser.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
