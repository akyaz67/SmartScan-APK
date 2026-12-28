"""Serve the repo on localhost:8111 and pass a PDF with at least three pages as the first argument."""
from shutil import which
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which('chromium'))
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    page.set_default_timeout(10000)
    page.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1:8111/') else r.abort())
    page.goto('http://127.0.0.1:8111/', wait_until='domcontentloaded')
    page.add_style_tag(content='#authWelcomeModal {display:none!important}')
    page.wait_for_timeout(500)
    page.on('pageerror',lambda e: print(e))
    page.locator('[data-home-section=recent]').click()
    import sys
    page.set_input_files('#recentPdfs input',sys.argv[1])
    page.wait_for_selector('.rp-scroll canvas')
    field=page.locator('#rp-reader input')
    field.fill('3')
    field.press('Enter')
    page.wait_for_timeout(500)
    page.click('#rp-reader button:first-child')
    page.wait_for_selector('.rp-item')
    print(page.inner_text('.rp-item'))
    assert 'Sayfa 3 /' in page.inner_text('.rp-item')
    page.reload(wait_until='domcontentloaded')
    page.add_style_tag(content='#authWelcomeModal {display:none!important}')
    page.wait_for_timeout(500)
    page.locator('[data-home-section=recent]').click()
    page.click('.rp-item')
    page.wait_for_selector('.rp-scroll canvas')
    assert field.input_value()=='3'
    page.keyboard.press('Escape')
    page.wait_for_selector('#rp-reader',state='hidden')
    page.on('dialog',lambda d:d.accept())
    page.click('.rp-remove')
    page.wait_for_selector('.rp-item',state='detached')
    assert page.evaluate('pages.length===0')
