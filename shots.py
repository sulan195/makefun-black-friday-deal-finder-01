# Regenerasi 4 screenshot juri black-friday R3 (pasca-perbaikan Neon/AI Studio).
# Pola V1/V2: Chromium headless + Playwright, serve app/ lewat HTTP lokal,
# tunggu window.__shotReady, JPEG q82, 0 page/console error.
# Pakai: ~/workspace/tools/pw-venv/bin/python shots.py
import json, subprocess, sys, time, os
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SHOTS = json.loads((ROOT / "shots.json").read_text())
PORT = 8091

srv = subprocess.Popen(
    [sys.executable, "-m", "http.server", str(PORT), "--bind", "127.0.0.1"],
    cwd=ROOT / "app", stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1.0)
try:
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        browser = p.chromium.launch()
        errors = []
        for shot in SHOTS:
            page = browser.new_page(viewport=shot["viewport"])
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            page.goto(f"http://127.0.0.1:{PORT}/index.html{shot['path']}", wait_until="load")
            page.wait_for_function("window.__shotReady === true", timeout=15000)
            cards = page.evaluate("document.querySelectorAll('.card, .hero-card').length")
            out = ROOT / "screenshots" / shot["file"]
            page.screenshot(path=str(out), type="jpeg", quality=82)
            size = out.stat().st_size
            print(f"{shot['file']}: {shot['viewport']['width']}x{shot['viewport']['height']} cards={cards} bytes={size} {'OVER 256KiB!' if size > 262144 else 'ok'}")
            page.close()
        browser.close()
        if errors:
            print("PAGE/CONSOLE ERRORS:", *errors, sep="\n  ")
            sys.exit(2)
        print("0 page/console errors")
finally:
    srv.terminate()
