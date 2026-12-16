"""Aufruf: python bilder.py http://127.0.0.1:PORT/ bildordner"""
import sys, os
from io import BytesIO
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright
url=sys.argv[1]
out=Path(sys.argv[2])
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),env={**os.environ,'LANG':'de_DE.UTF-8','LC_ALL':'de_DE.UTF-8'},args=['--lang=de-DE'])
    print(browser.version)
    for width,height in [(360,740),(768,1024),(1024,768),(1366,850),(360,780)]:
        page=browser.new_page(locale='de-DE',timezone_id='Europe/Berlin',has_touch=True,viewport=dict(width=width,height=height))
        page.set_default_timeout(4000)
        loc=page.locator
        def save(name,full=True):
            page.wait_for_timeout(300)
            Image.open(BytesIO(page.screenshot(full_page=full))).save(out/(name+'.webp'),lossless=True)
            over=page.evaluate("""()=>[...document.querySelectorAll('button,dialog[open],.metric,.condition,.stock-values,header')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>[e.className,e.scrollWidth,e.clientWidth])""")
            print(width,name,over)
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            assert not over
        page.goto(url)
        loc('[name=example]').select_option('R6')
        loc('#simulation button').tap()
        loc('.overview.short').wait_for()
        assert '11:00' in loc('.overview').inner_text()
        page.evaluate('scrollTo(0,0)')
        if height==780:
            loc('.overview').tap()
            loc('[data-action=move]').tap()
            loc('.lform [name=reason]').fill('Einkauf')
            btn=loc('.lform [type=submit]')
            btn.tap()
            loc('[data-preview]').wait_for()
            for _ in range(3): page.keyboard.press('Tab')
            assert btn.evaluate("e=>e===document.activeElement && e.matches(':focus-visible')")
            assert btn.evaluate("e=>{let r=document.createRange();r.selectNodeContents(e);return r.getClientRects().length===1}")
            print(btn.inner_text(),btn.bounding_box())
            save('e-r03',False)
            page.keyboard.press('Escape')
        else:
            save(f'r6-{width}')
            loc('.overview').press('Enter')
            loc('.stock-values').wait_for()
            save(f'detail-{width}')
        page.close()
    browser.close()
