"""Run after pnpm run build:booking with Python Playwright and CHROMIUM."""
import os
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import urlsplit, unquote

from playwright.sync_api import expect, sync_playwright

root = Path("out").resolve()
origin = "https://booking.invalid"
day = date.today() + timedelta(days=30)
url = f"{origin}/huepfburgen/mini-zirkus/?datum={day}#buchung"


def exercise(browser, width, mobile):
    page = browser.new_page(viewport={"width": width, "height": 844},
                            is_mobile=mobile, has_touch=mobile, service_workers="block")
    page.set_default_timeout(4000)
    posts, pending, errors = [], [], []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def respond(route):
        target = urlsplit(route.request.url)
        if target.hostname != "booking.invalid":
            return route.abort()
        if target.path == "/api/termine":
            return route.fulfill(json=dict(days=[], winter=[], mode="test", directAvailable=True))
        if route.request.method == "POST":
            assert target.path == "/api/bestellen"
            posts.append(route.request.post_data_json)
            pending.append(route)
            return
        path = (root / unquote(target.path).lstrip("/")).resolve()
        if path.is_dir():
            path /= "index.html"
        if path.is_relative_to(root) and path.is_file():
            return route.fulfill(path=path)
        route.abort()

    page.route("**/*", respond)
    page.goto(origin + "/faq/")
    page.goto(url)
    cart = page.locator('aside[aria-labelledby="warenkorb"]')
    clear = cart.locator('button[aria-haspopup="dialog"]')
    dialog = page.get_by_role("dialog")
    remove = cart.get_by_role("button", name="Safety-Set 1 entfernen")
    safety = page.locator('[value="safety-set-1"]')
    hard = page.locator('[value="safety-set-2"]')
    surface = page.locator("select[name=surface]")
    unclear = page.locator('#field-anchoringUnclear')
    terms = page.locator('#field-termsAccepted')
    estimate = cart.get_by_text("Richtpreis", exact=True).locator("..").locator("dd")
    payment = cart.locator('[name=payment]')
    direct = payment.last
    sound = page.locator('[value="schallschutz"]')
    total = cart.get_by_text("Gesamtpreis", exact=True).locator("..").locator("dd")
    submit = cart.locator('button[type="submit"]')

    def fill():
        for key, value in dict(firstName="Test", lastName="Beispiel", deliveryStreet="Testweg 1",
                               deliveryCity="Haimhausen", addressPostal="85778",
                               email="cart@example.invalid", phone="000000000").items():
            page.locator("#field-" + key).fill(value)
        page.locator("select[name=timeSlot]").select_option("mittag")
        surface.select_option("rasen")
        for field in ("termsAccepted", "privacyAccepted"):
            page.locator("#field-" + field).check()
        expect(safety).to_be_checked()
        expect(total).to_have_text("227 €")

    def snapshot():
        return page.locator("form:has(#warenkorb)").evaluate(
            "form => Array.from(form.elements, e => [e.name, e.value, e.checked])")

    fill()
    expect(cart.locator("dl button")).to_have_count(1)
    expect(remove).to_have_attribute("type", "button")
    box = remove.bounding_box()
    assert min(box["width"], box["height"]) >= 44
    assert cart.evaluate("el => el.scrollWidth <= el.clientWidth")
    sound.check()
    expect(estimate).to_have_text("242 €")
    expect(payment).to_have_count(0)
    cart.get_by_role("button", name="Gebläse-Schallschutz entfernen").click()
    expect(sound).not_to_be_checked()
    expect(total).to_have_text("227 €")
    terms.check()
    direct.check()
    submit.click()
    expect(submit).to_have_text("Verbindlich buchen und Testzahlung starten")
    if mobile:
        remove.tap()
    else:
        clear.focus()
        page.keyboard.press("Tab")
        expect(remove).to_be_focused()
        assert remove.evaluate("el => parseFloat(getComputedStyle(el).outlineWidth)") >= 2
        page.keyboard.press("Enter")
    expect(safety).not_to_be_checked()
    expect(total).to_have_text("169 €")
    # Grass with or without S1 permits the same payment choice.
    expect(direct).to_be_checked()
    safety.check()
    expect(total).to_have_text("227 €")
    payment.first.check()
    submit.click()
    before = snapshot()
    clear.press("Space")
    expect(dialog).to_have_accessible_name("Warenkorb leeren?")
    expect(dialog).to_have_accessible_description(
        "Die Hüpfburg, das Zubehör und Ihre bisherigen Angaben werden entfernt.")
    expect(dialog.get_by_text("Abbrechen")).to_be_focused()
    page.keyboard.press("Escape")
    expect(clear).to_be_focused()
    clear.click()
    dialog.get_by_text("Abbrechen").click()
    assert snapshot() == before
    expect(submit).to_have_text("Testbuchung abschließen")
    clear.click()
    dialog.get_by_role("button", name="Warenkorb leeren").click()
    page.wait_for_url(origin + "/huepfburgen/")
    page.go_back()
    expect(page).to_have_url(origin + "/faq/")
    assert not posts

    page.goto(url)
    expect(page.locator("#field-firstName")).to_have_value("")
    expect(total).to_have_text("169 €")
    fill()
    if mobile:
        cart.locator('[name=payment]').last.check()
    submit.click()
    submit.click()
    expect(remove).to_be_disabled()
    expect(clear).to_be_disabled()
    expect(safety).to_be_disabled()
    expect(submit).to_be_disabled()
    assert len(posts) == 1
    pending.pop().abort()
    expect(submit).to_have_text("Denselben Vorgang erneut aufrufen")
    expect(clear).to_be_disabled()
    expect(remove).to_be_disabled()
    expect(cart.get_by_text("uns zur Klärung kontaktieren")).to_be_visible()
    submit.click()
    expect(submit).to_be_disabled()
    assert len(posts) == 2 and posts[0]["key"] and posts[0] == posts[1]
    if mobile:
        pending.pop().fulfill(json={"checkout": origin + "/zahlung/"})
        page.wait_for_url(origin + "/zahlung/")
    else:
        pending.pop().fulfill(json={"reference": "TEST", "mail": "Test"})
        expect(page.locator("#bestaetigt")).to_be_visible()
        expect(cart).to_have_count(0)
    if not mobile:
        page.goto(url.replace("#buchung", f"&bis={day + timedelta(days=1)}"))
        expect(total).to_have_text("287,30 €")
        page.locator("select[name=surface]").select_option("rasen")
        expect(total).to_have_text("385,90 €")
        cart.get_by_role("button", name="Safety-Set 1 entfernen").click()
        expect(total).to_have_text("287,30 €")
        page.locator("#field-addressPostal").fill("85778")
        page.locator('[name=fulfilment][value=delivery]').check()
        expect(cart.get_by_text("1 Folgetag", exact=False).first).to_be_visible()
        expect(cart.locator("dt").filter(has_text="Lieferung mit Aufbau")).to_have_count(1)
        expect(cart.locator("dl button")).to_have_count(0)
        assert len(posts) == 2

        page.goto(url)
        fill()
        submit.click()
        submit.click()
        expect(submit).to_be_disabled()
        pending.pop().fulfill(status=409, json={"code": "availability", "message": "Belegt"})
        expect(submit).to_have_text("Buchung prüfen")
        expect(remove).to_be_enabled()
        expect(clear).to_be_enabled()
        # A04-05: returning to the cart after a definitive conflict permits a
        # new request. An ambiguous failure above must instead reuse its key.
        remove.click()
        submit.click()
        expect(submit).to_have_text("Testbuchung abschließen")
        submit.click()
        expect(submit).to_be_disabled()
        assert posts[-1]["key"] != posts[-2]["key"]
        assert posts[-1]["selection"]["extras"] == []
        pending.pop().fulfill(json=dict(reference="TEST", mail="Test"))
        expect(page.locator("#bestaetigt")).to_be_visible()
    # Hard ground never defaults to a ballast solution. Switching back to grass
    # requires a fresh payment choice and explicit acceptance of the terms.
    page.goto(origin + "/faq/")
    page.goto(url)
    fill()
    direct.check()
    remove.click()
    expect(direct).to_be_checked()
    surface.select_option("hartflaeche")
    expect(hard).not_to_be_checked()
    expect(payment).to_have_count(0)
    expect(estimate).to_have_text("169 €")
    expect(total).to_have_count(0)
    expect(terms).not_to_be_checked()
    terms.check()
    surface.select_option("rasen")
    expect(direct).not_to_be_checked()
    expect(terms).not_to_be_checked()
    direct.check()
    surface.select_option("hartflaeche")
    hard.check()
    expect(estimate).to_have_text("301 €")
    remove_hard = cart.get_by_role("button", name="Safety-Set 2 für harten Boden entfernen")
    remove_hard.click()
    expect(estimate).to_have_text("169 €")
    expect(payment).to_have_count(0)
    surface.select_option("rasen")
    expect(unclear).to_be_checked()
    expect(payment).to_have_count(0)
    page.goto(origin + "/faq/")
    page.go_back()
    surface.select_option("rasen")
    expect(unclear).to_be_checked()
    expect(payment).to_have_count(0)
    unclear.uncheck()
    expect(direct).not_to_be_checked()

    # Start a new order. A lost reply must never turn an inquiry into a booking.
    page.goto(origin + "/faq/")
    page.goto(url)
    fill()
    surface.select_option("hartflaeche")
    terms.check()
    note = "Eigene Lösung" if mobile else ""
    page.locator("textarea[name=notes]").fill(note)
    expect(submit).to_have_text("Anfrage prüfen")
    count = len(posts)
    submit.click()
    expect(submit).to_have_text("Unverbindlich anfragen")
    assert len(posts) == count
    assert cart.evaluate("el => el.scrollWidth <= el.clientWidth")
    with page.expect_request("**/api/bestellen"):
        submit.evaluate("button => { button.click(); button.click() }")
    expect(submit).to_be_disabled()
    page.wait_for_function("() => document.querySelector('aside button[type=submit]').disabled")
    with page.expect_request("**/api/bestellen"):
        pending.pop().abort()
        expect(submit).to_have_text("Denselben Vorgang erneut aufrufen")
        submit.click()
    assert len(posts) == count + 2 and posts[-2] == posts[-1]
    request = posts[-1]
    assert request["key"] and request["key"] not in {post["key"] for post in posts[:-2]}
    assert request["paymentMethod"] == "inquiry" and request["totalCents"] == 16900
    assert request["selection"]["extras"] == [] and request["values"]["notes"] == note
    assert request["values"]["surface"] == "hartflaeche"
    pending.pop().fulfill(json=dict(reference="TEST", inquiry=True, mail="Test"))
    expect(page.locator("#bestaetigt")).to_have_text("Vielen Dank für Ihre Anfrage")
    expect(page.locator("#bestaetigt").locator("..")).to_contain_text("frei buchbar")
    expect(page.get_by_text("Bitte rufen Sie uns", exact=False)).to_have_count(0)
    assert page.url == url
    assert not errors, errors
    page.close()
    print(width, "OK")


with sync_playwright() as runtime:
    browser = runtime.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
    for width in (1440, 390, 320):
        exercise(browser, width, width < 600)
    browser.close()
