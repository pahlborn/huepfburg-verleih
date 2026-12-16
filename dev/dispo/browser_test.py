"""PK-27 · unabhängige Browserprobe HB-DIS-US02 R01, synthetischer DEV-Bestand."""
import hashlib
import os
from importlib.metadata import version
import re
import sys
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

source = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/Disposition-DEV.html").resolve()
out = Path(tempfile.mkdtemp(prefix="pk27-"))
html = out / source.name
html.write_bytes(source.read_bytes())
print(out, hashlib.sha256(html.read_bytes()).hexdigest(), "Playwright", version("playwright"))


def probe(browser, width, touch):
    page = browser.new_page(viewport={"width": width, "height": 800}, has_touch=touch,
                            is_mobile=touch, offline=True, timezone_id="Europe/Berlin")
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: errors.append(r.url) if r.url.startswith("http") else None)
    page.set_default_timeout(2000)
    page.goto(html.as_uri())
    dialog = page.locator("dialog[open]")
    slot = page.locator('.calendar button.slot[aria-label*="Partyburg"][aria-label*="11."]')
    mats = dialog.locator("div.check").filter(has_text=re.compile("matte", re.I))
    qty = mats.get_by_role("spinbutton")
    single = mats.get_by_role("checkbox")
    all_items = dialog.get_by_role("checkbox", name="Alle auswählen")
    enabled = dialog.locator("div.check input[type=checkbox]:enabled")

    def btn(name):
        return dialog.get_by_role("button", name=name, exact=True)

    def act(target):
        if touch:
            target.tap()
        else:
            target.focus()
            page.keyboard.press("Space" if target.get_attribute("type") == "checkbox" else "Enter")

    def capture(name):
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert dialog.evaluate("d => d.scrollWidth <= d.clientWidth")
        page.screenshot(path=out / f"{width}-{name}.png")

    for _ in range(6):
        if slot.is_visible():
            break
        act(page.get_by_role("button", name=re.compile("weiter|nächste|vorwärts", re.I)).first)
    act(slot)
    expect(dialog).to_contain_text("PK-27")
    before = dialog.inner_text()
    for action, available, amount in [("Ausgabe", 6, 4), ("Rückgabe", 4, 3)]:
        act(btn(action))
        expect(qty).to_have_value(str(available))
        act(all_items)
        assert enabled.count() >= 1
        assert all(box.is_checked() for box in enabled.all())
        qty.fill(str(amount))
        act(btn("Abbrechen"))
        expect(btn(action)).to_be_focused()
        assert dialog.inner_text() == before
        act(btn(action))
        expect(single).not_to_be_checked()
        act(single)
        expect(qty).to_have_value(str(available))
        confirm = btn(action + " bestätigen")
        for invalid in ("0", "-1", "1.5", str(available + 1)):
            qty.fill(invalid)
            if confirm.is_enabled():
                act(confirm)
            expect(single).to_be_checked()
        act(btn("Abbrechen"))
        act(btn(action))
        act(single)
        qty.fill(str(amount))
        capture(action)
        if touch:
            act(confirm)
        else:
            confirm.dblclick()
        expect(btn(action)).to_be_visible()
        before = dialog.inner_text()
        print(width, action, before)
        act(btn(action))
        expect(qty).to_have_value(str(available - amount))
        expect(single).not_to_be_checked()
        act(btn("Abbrechen"))
        assert dialog.inner_text() == before
        page.keyboard.press("Escape")
        expect(slot).to_be_focused()
        act(slot)
        assert dialog.inner_text() == before
    capture("Rest")
    expect(dialog).to_contain_text("Gebucht 6 · Ausgegeben 4 · Zurück 3")
    expect(dialog).to_contain_text("Noch auszugeben 2 · Noch draußen 1")
    expect(dialog).to_contain_text("Gesamtbestand unverändert · 6 Fallschutzmatten")
    expect(dialog).to_contain_text("Verlauf (2)")
    act(btn("Kontrolle abschließen"))
    expect(dialog).to_contain_text("Wieder einsatzbereit · 0 von 3")
    act(btn("Freigeben"))
    expect(dialog).to_contain_text("Wieder einsatzbereit · 3 von 3")
    act(btn("Ausgabe"))
    act(all_items)
    expect(qty).to_have_value("2")
    expect(dialog.locator("div.check").filter(has_text="fan-1")).to_have_count(0)
    act(btn("Ausgabe bestätigen"))
    act(btn("Stückliste wechseln"))
    act(btn("Rückgabe"))
    act(all_items)
    expect(qty).to_have_value("3")
    expect(dialog.locator("div.check").filter(has_text="fan-2").get_by_role("checkbox")).to_be_checked()
    expect(dialog.locator("div.check").filter(has_text="fan-1")).to_have_count(0)
    capture("Ersatz")
    act(btn("Rückgabe bestätigen"))
    expect(dialog).to_contain_text("Gebucht 6 · Ausgegeben 6 · Zurück 6")
    expect(dialog).to_contain_text("Wieder einsatzbereit · 3 von 6")
    for action in ("Ausgabe", "Rückgabe"):
        act(btn(action))
        expect(enabled).to_have_count(0)
        expect(all_items).to_be_disabled()
        expect(btn(action + " bestätigen")).to_be_disabled()
        act(btn("Abbrechen"))
    assert not errors, errors
    page.close()


with sync_playwright() as pw:
    chromium = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM", "/usr/bin/chromium"))
    print("Chromium", chromium.version)
    for w, mobile in ((1366, False), (360, True)):
        probe(chromium, w, mobile)
        print("passed", w)
    chromium.close()
assert source.read_bytes() == html.read_bytes(), "Build während der Prüfung gewechselt"
