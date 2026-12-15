"""Offline responsive browser checks. Run python3 tests/review-ui.py from the project root."""
import json
import os
import subprocess
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

origin = "https://booking.invalid"
checkout = "https://checkout.invalid/same"
token = "synthetic-invite"
pages = json.loads(subprocess.check_output(["node", "-e", """
const {reviewPage} = require('./worker/review-pages.js')
Promise.all([false, true].map(async admin=>{
  const r=reviewPage(admin)
  return [admin?'/api/pruefen':'/api/einladung',
    {headers:Object.fromEntries(r.headers),body:await r.text()}]
})).then(x=>console.log(JSON.stringify(Object.fromEntries(x))))
"""]))
item = dict(reference="TEST-123", castle="Mini-Zirkus", date="2029-05-01", endDate="2029-05-02",
            fulfilment="pickup", extras=["safety-set-1"], price=dict(lines=[dict(label="Safety-Set 1", cents=5800)],
            totalCents=22700, depositCents=10000), expiresAt=1893456000000, dueAt=1893456000000)
calls = []
customer = {}
admin = {}
errors = []


def mock(route):
    req = route.request
    url = urlsplit(req.url)
    if req.url == checkout:
        assert "referer" not in req.headers
        return route.fulfill(body="Testcheckout")
    assert url.hostname == "booking.invalid" and not url.query and token not in req.url
    if url.path in pages:
        return route.fulfill(**pages[url.path])
    data = req.post_data_json
    action = data["action"]
    calls.append(action)
    if url.path == "/api/invite":
        assert data["token"] == token
        if action == "start":
            return route.fulfill(json=dict(phase="paying", checkout=checkout))
        return route.fulfill(json=customer)
    assert url.path == "/api/review"
    if req.headers.get("x-review-key") != "synthetic-key":
        return route.fulfill(status=403, json={"message": "Kein Zugriff"})
    if action == "replan":
        assert data["dueAt"] == 1893456000000  # Berlin 01:00 = midnight UTC in January
    if action != "list":
        assert data["reference"] == item["reference"]
        return route.fulfill(json={"items": []})
    return route.fulfill(json={"items": [admin]})


def fits(page):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


with sync_playwright() as runtime:
    browser = runtime.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
    for width in [360, 1366]:
        ctx = browser.new_context(viewport={"width": width, "height": 800}, service_workers="block",
                                  timezone_id="America/New_York")
        ctx.route("**/*", mock)
        page = ctx.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("dialog", lambda d: d.accept())
        for phase, message in [("expired", "abgelaufen"), ("replaced", "ersetzt"),
                               ("booked", "gebucht"), ("paying", "nicht erneut"),
                               ("approved", "Zahlungspflichtig buchen")]:
            customer = dict(item, phase=phase)
            calls.clear()
            page.goto(origin+"/api/einladung#"+token)
            expect(page.locator("main")).to_contain_text(message)
            assert calls == ["status"] and token not in page.url
            fits(page)
            if phase in ("expired", "replaced", "booked"):
                expect(page.get_by_role("button", name="Zahlungspflichtig buchen")).to_have_count(0)
            if phase == "expired":
                expect(page.locator('a[href="/huepfburgen/"]')).to_have_count(1)
        for text in ["227,00", "100,00", "01:00", "Safety-Set 1", "Selbstabholung"]:
            expect(page.locator("main")).to_contain_text(text)
        page.get_by_role("button", name="Zahlungspflichtig buchen").evaluate("b=>{b.click();b.click()}")
        page.wait_for_url(checkout)
        assert calls == ["status", "start"]
        customer = dict(item, phase="paying", checkout=checkout)
        calls.clear()
        page.goto(origin+"/api/einladung#"+token)
        page.get_by_text("Zahlung fortsetzen").click()
        page.wait_for_url(checkout)
        assert calls == ["status"]
        admin = dict(item, phase="pending", conflict=False, assigned=None, issues=[],
                     actions=["approve", "reject"])
        page.goto(origin+"/api/pruefen")
        key = page.locator("input[type=password]")
        key.fill("invalid")
        key.press("Enter")
        expect(page.locator("main")).to_contain_text("Kein Zugriff")
        expect(page.locator("article")).to_have_count(0)
        key.fill("synthetic-key")
        key.press("Enter")
        expect(page.locator("article")).to_contain_text("TEST-123")
        fits(page)
        page.get_by_role("button", name="Freigeben", exact=True).click()
        expect(page.locator("article")).to_have_count(0)
        assert calls[-1] == "approve"
        admin.update(actions=["claim","replan"], conflict=True, issues=["<b>Hinweis</b>"])
        page.reload()
        key.fill("synthetic-key")
        key.press("Enter")
        expect(page.locator("article")).to_contain_text("<b>Hinweis</b>")
        expect(page.get_by_role("button", name="Freigeben")).to_have_count(0)
        due = page.locator("input[type=datetime-local]")
        for invalid in ("2029-03-25T02:30", "2029-10-28T02:30"):
            due.fill(invalid)
            page.get_by_text("Frist ändern").click()
            expect(page.get_by_role("alert")).to_contain_text("eindeutige Berliner Ortszeit")
            assert "replan" not in calls
        due.fill("2030-01-01T01:00")
        page.get_by_text("Frist ändern").click()
        expect(page.locator("article")).to_have_count(0)
        assert calls[-1] == "replan"
        assert not errors, errors
        print(width, "px · TC-005/007/008/009/022/036 + PK-08, UI simulation OK")
        ctx.close()
    browser.close()
