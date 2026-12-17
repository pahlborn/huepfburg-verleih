"""Offline smoke checks for the customer information, not a payment simulation."""
import os
import re
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import urlsplit, unquote
from playwright.sync_api import sync_playwright, expect

root = Path("out").resolve()
origin = "https://booking.invalid"
requests = []


def respond(route):
    req = route.request
    url = urlsplit(req.url)
    if req.method not in ("GET", "HEAD") or url.hostname != "booking.invalid":
        requests.append((req.method, url.hostname))
        return route.abort()
    if req.method == "HEAD":
        return route.fulfill(status=200)
    if url.path == "/api/termine":
        return route.fulfill(json=dict(days=[], winter=[], mode="test", directAvailable=True))
    path = (root / unquote(url.path).lstrip("/")).resolve()
    if path.is_dir():
        path /= "index.html"
    if path.is_relative_to(root) and path.is_file():
        return route.fulfill(path=path)
    return route.abort()


with sync_playwright() as runtime:
    browser = runtime.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
    for width in (320, 390, 1366):
        page = browser.new_page(viewport={"width": width, "height": 844}, service_workers="block")
        page.set_default_timeout(5000)
        page.route("**/*", respond)
        day = date.today() + timedelta(days=30)
        page.goto(f"{origin}/huepfburgen/mini-zirkus/?datum={day}#buchung")
        link = page.get_by_role("link", name="Zahlungsbedingungen", exact=True)
        expect(link).to_be_visible()
        expect(link).to_have_attribute("href", re.compile(r"/mietbedingungen/?#zahlungsbedingungen"))
        expect(link).to_have_attribute("target", "_blank")
        page.goto(origin + link.get_attribute("href"))
        section = page.locator("section#zahlungsbedingungen")
        expect(section).to_have_count(1)
        expect(section).to_be_in_viewport()
        expect(section).to_contain_text("Kaution zahlen Sie bei der Übergabe separat")
        details = section.locator("details")
        expect(details.locator("p").first).not_to_be_visible()
        summary = details.locator("summary")
        expect(summary).to_contain_text("Geplant")
        summary.press("Enter")
        expect(details.locator("p").first).to_be_visible()
        for term in ("noch nicht verfügbar", "0 €", "Ihre Buchung bleibt bestehen",
                     "Barzahlung gegen Quittung", "beenden wir das Mandat", "Differenz"):
            expect(section).to_contain_text(term)
        for term in ("ausschließlich für die vereinbarte Miete", "Kaution bei der Übergabe",
                     "Stornierung oder Nichtabholung", "Rechnung mit einem neuen Zahlungslink von Mollie",
                     "Widerruf oder bei ungültigem Mandat", "Schäden oder zusätzliche Reinigung",
                     "Sie bestätigen die Zahlung selbst", "nutzen wir das Mandat nicht"):
            expect(details).to_contain_text(term)
        expect(details.locator("form, button, input, a")).to_have_count(0)
        assert section.evaluate("el => el.scrollWidth <= el.clientWidth")
        page.locator('a[href="#zahlungsbedingungen"]').click()
        expect(section).to_be_in_viewport()
        assert not requests, requests
        page.close()
        print(width, "SM-M00 OK")
    browser.close()
