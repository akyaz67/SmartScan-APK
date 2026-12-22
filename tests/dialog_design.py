"""Run with Python Playwright and Chromium, serving the repo on localhost:8111."""
from shutil import which
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which('chromium'))
    page = browser.new_page(viewport={'width': 1600, 'height': 950})
    page.set_default_timeout(10000)
    page.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1:8111/') else r.abort())
    page.goto('http://127.0.0.1:8111/', wait_until='domcontentloaded')
    page.add_style_tag(content='#authWelcomeModal {display:none!important}')
    page.wait_for_timeout(500)
    assert page.locator('.studio-dialog').count() >= 30
    page.evaluate("""() => {
        pages = Array(4).fill({processedDataUrl: document.createElement('canvas').toDataURL()});
        docTitleInput.value = 'Ders notları';
    }""")
    for width in [390, 1280]:
        page.set_viewport_size({'width': width, 'height': 830})
        page.evaluate("dark => document.documentElement.classList.toggle('dark', dark)", width == 390)
        overflow = page.evaluate("""() => [...document.querySelectorAll('.studio-dialog')].filter(d => {
            d.classList.remove('hidden');
            const sheet = d.firstElementChild;
            const wide = sheet.scrollWidth > sheet.clientWidth + 3;
            d.classList.add('hidden');
            return wide;
        }).map(d => d.id)""")
        assert not overflow, (width, overflow)
        for modal in ['exportModal', 'renameDocModal', 'splitPdfModal', 'compressPdfModal']:
            page.evaluate('id => showDocumentDialog(id)', modal)
            summary = page.locator(f'#{modal} .dialog-document')
            assert summary.locator('strong').text_content() == 'Ders notları'
            assert summary.locator('small').text_content() == '4 sayfa'
            summary.locator('img').wait_for(state='visible')
            page.evaluate("id => document.getElementById(id).classList.add('hidden')", modal)
    browser.close()
