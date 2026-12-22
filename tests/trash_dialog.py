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
    for width,height in [(1600,950),(390,844)]:
        page.set_viewport_size({'width':width,'height':height})
        page.evaluate("""()=>{
            trashDocsCache=[{id:1,title:'Test A'},{id:2,title:'Test B'}];
            openTrashModal();
        }""")
        page.locator('#emptyTrashBtn').click()
        page.locator('#confirmModalCancelBtn').click()
        assert page.locator('#trashModal').is_visible()
        assert page.evaluate('trashDocsCache.length') == 2
        page.locator('#emptyTrashBtn').click()
        page.locator('#confirmModalOkBtn').click()
        page.get_by_text('Çöp kutusu boş.',exact=True).wait_for()
        assert page.evaluate('trashDocsCache.length') == 0
        page.locator('#closeTrashModalBtn').click()
    browser.close()
