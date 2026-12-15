"""Browser integration smoke checks. Run from project root with Playwright installed."""
import os
import tempfile
import threading
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright, expect

import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server


def main():
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
    worker = threading.Thread(target=httpd.serve_forever, daemon=True)
    worker.start()
    url = f"http://127.0.0.1:{httpd.server_port}/"
    checks = []
    try:
        with sync_playwright() as p, tempfile.TemporaryDirectory() as temp:
            chromium = os.environ.get("CHROMIUM_PATH")
            browser = p.chromium.launch(executable_path=chromium, headless=True)
            context = browser.new_context(viewport={"width":1440,"height":1080}, accept_downloads=True,
                                          permissions=["clipboard-read","clipboard-write"])
            page = context.new_page()
            errors=[]
            page.on("pageerror", lambda err: errors.append(str(err)))
            page.goto(url)
            expect(page.get_by_text("A plain-English explanation")).to_be_visible()
            expect(page.locator("#retained")).to_have_text("3/3")
            expect(page.locator("#source-grade")).to_have_text("10.8")
            checks.append("initial sample and live metrics")
            if os.environ.get("SCREENSHOT_DIR"):
                dest=Path(os.environ["SCREENSHOT_DIR"]);dest.mkdir(parents=True,exist_ok=True)
                page.screenshot(path=str(dest/"desktop.png"), full_page=True)
            page.get_by_role("tab",name="For kids").click()
            expect(page.get_by_text("Imagine it like this")).to_be_visible()
            expect(page.locator("#target-grade-label")).to_have_text("Kid grade")
            checks.append("child view and visual metaphors")
            page.get_by_role("tab",name="For kids").press("ArrowRight")
            expect(page.get_by_role("tab",name="Source check")).to_be_focused()
            expect(page.get_by_text("Structural checks passed",exact=False)).to_be_visible()
            expect(page.locator(".source-text")).to_have_text(page.locator("#note").input_value())
            checks.append("keyboard tabs and source audit")
            page.get_by_role("tab",name="For parents").click()
            page.get_by_role("button",name="Copy explanation").click()
            expect(page.locator("#action-status")).to_have_text("Explanation copied.")
            clipboard=page.evaluate("navigator.clipboard.readText()")
            assert "Original wording" in clipboard
            with page.expect_download() as d:
                page.get_by_role("button",name="Download report").click()
            report=Path(d.value.path()).read_text()
            assert "FOR PARENTS" in report and "FOR KIDS" in report and "SOURCE NOTE" in report
            checks.append("copy and downloadable report")
            page.get_by_label("Try a fictional example").select_option("lab")
            expect(page.get_by_text("blood test that counts blood cells",exact=False).first).to_be_visible()
            page.get_by_role("tab",name="For kids").click()
            expect(page.get_by_text("Imagine it like this")).to_be_visible()
            if os.environ.get("SCREENSHOT_DIR"):
                page.screenshot(path=str(dest/"kids.png"),full_page=True)
            page.get_by_role("button",name="Clear",exact=True).click()
            expect(page.locator("#note")).to_have_value("")
            expect(page.locator("#empty-state")).to_be_visible()
            page.get_by_role("button",name="Simplify note").click()
            expect(page.locator("#input-error")).to_be_visible()
            checks.append("sample switching, reset and empty-input validation")
            page.locator("#note").fill("The patient experienced rhinorrhea.\nDo not change the dose.\n<img src=x onerror=alert(1)>")
            page.get_by_role("button",name="Simplify note").click()
            expect(page.locator("#view-kid")).to_contain_text("<img src=x onerror=alert(1)>")
            assert page.locator("#view-kid img").count()==0
            page.locator("#note").fill("New note")
            expect(page.locator("#results")).to_be_hidden()
            checks.append("custom input, literal rendering and stale result invalidation")
            file=Path(temp)/"note.txt";file.write_text("The patient underwent a pulmonary assessment.")
            page.locator("#file").set_input_files(str(file))
            expect(page.locator("#note")).to_have_value(file.read_text())
            page.get_by_role("button",name="Simplify note").click()
            expect(page.locator("#view-kid")).to_contain_text("check of the lungs")
            checks.append("text file input")
            page.get_by_role("button",name="How it works").click()
            expect(page.get_by_role("dialog")).to_be_visible()
            page.get_by_role("button",name="Done",exact=True).click()
            expect(page.get_by_role("dialog")).to_be_hidden()
            checks.append("help dialog")
            assert not errors, errors

            # A mock network response tests the complete AI UI flow without sending
            # any notes externally or requiring a key.
            ai=browser.new_page(viewport={"width":1200,"height":900})
            ai.route("**/api/config",lambda route: route.fulfill(json={"aiEnabled":True}))
            captured=[]
            def respond(route):
                data=route.request.post_data_json
                captured.append(data)
                route.fulfill(json={"rows":[{"id":1,"parent":"The patient had a runny nose.","kid":"The person had a runny nose."}]})
            ai.route("**/api/explain",respond)
            ai.goto(url)
            ai.locator("#note").fill("The patient experienced rhinorrhea.\nDo not change the dose.")
            ai.locator("#ai-radio").check()
            ai.get_by_role("button",name="Simplify note").click()
            expect(ai.locator("#input-error")).to_contain_text("confirm")
            assert not captured
            ai.locator("#consent").check()
            ai.get_by_role("button",name="Simplify note").click()
            expect(ai.locator("#result-status")).to_have_text("AI draft")
            assert captured==[{"consent":True,"rows":[{"id":1,"source":"The patient experienced rhinorrhea."}]}],captured
            expect(ai.locator("#view-parent")).to_contain_text("Do not change the dose.")
            checks.append("AI consent, only eligible rows transmitted, protected line retained")
            ai.unroute("**/api/explain")
            ai.route("**/api/explain",lambda route: route.fulfill(status=502,json={"error":"mock"}))
            ai.get_by_role("button",name="Simplify note").click()
            expect(ai.locator("#result-status")).to_have_text("Local result")
            expect(ai.locator("#action-status")).to_contain_text("local explanation")
            checks.append("AI failure falls back to local")

            mobile=browser.new_page(viewport={"width":390,"height":844},is_mobile=True,device_scale_factor=1,has_touch=True)
            mobile.goto(url)
            expect(mobile.get_by_role("button",name="Simplify note")).to_be_visible()
            assert mobile.evaluate("document.documentElement.scrollWidth <= window.innerWidth"),"Mobile horizontal overflow"
            mobile.get_by_role("tab",name="For kids").click()
            expect(mobile.get_by_text("Imagine it like this")).to_be_visible()
            if os.environ.get("SCREENSHOT_DIR"):
                mobile.screenshot(path=str(dest/"mobile.png"),full_page=True)
            checks.append("mobile layout and touch-sized navigation")
            browser.close()
    finally:
        httpd.shutdown();httpd.server_close();worker.join()
    print("Browser smoke checks passed:", len(checks))
    for check in checks: print("  ✓",check)


if __name__=="__main__":
    main()
