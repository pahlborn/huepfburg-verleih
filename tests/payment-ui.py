"""Offline smoke test of the static export. Requires Python Playwright and Chromium."""
import os
from pathlib import Path
from urllib.parse import unquote, urlsplit
from playwright.sync_api import sync_playwright, expect

root = Path("out").resolve()
origin = "https://booking.invalid"
payment = {}
checkout = "https://checkout.invalid/same"


def respond(route):
    url = urlsplit(route.request.url)
    if url.hostname != "booking.invalid":
        return route.abort()
    if url.path == "/api/mollie/status":
        return route.fulfill(json=payment)
    path = (root / unquote(url.path).lstrip("/")).resolve()
    if path.is_dir():
        path = path / "index.html"
    if path.is_relative_to(root) and path.is_file():
        return route.fulfill(path=path)
    route.abort()


with sync_playwright() as runtime:
    browser = runtime.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
    page = browser.new_page(service_workers="block", viewport={"width": 390, "height": 844})
    page.route("**/*", respond)
    section = page.locator("section[aria-live=polite]").filter(has_text="Vorgangsnummer")
    for state, status, message in [
        ("open", "reserviert", "Offene Zahlung fortsetzen"),
        ("pending", "reserviert", "Bitte zahlen Sie nicht erneut"),
        ("authorized", "reserviert", "Zahlung autorisiert"),
        ("unknown", "aufgehoben", "Bitte zahlen Sie nicht erneut"),
        ("failed", "aufgehoben", "fehlgeschlagen"),
        ("canceled", "aufgehoben", "abgebrochen"),
        ("expired", "aufgehoben", "abgelaufen"),
        ("paid", "gebucht", "verbindlich gebucht und bezahlt"),
    ]:
        payment.update(payment=state, status=status, reference="TEST-123", checkout=checkout)
        page.goto(origin + "/zahlung/?vorgang=test")
        expect(section).to_contain_text(message)
        expect(section).to_contain_text("TEST-123")
        expect(section.locator(f'a[href="{checkout}"]')).to_have_count(int(state == "open"))
        expect(section.locator('a[href="mailto:info@huepfburg-haimhausen.de"]')).to_have_count(
            int(state in ("unknown", "authorized", "pending")))
        expect(section.locator('a[href="/huepfburgen/"]')).to_have_count(
            int(state in ("failed", "expired", "canceled")))
        print(state, "OK")
    browser.close()
