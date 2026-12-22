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
    page.evaluate("""async()=>{
        const pdf = new jspdf.jsPDF();
        pdf.text('First page',20,40);
        pdf.addPage();
        pdf.text('Second page',25,55);
        await handleImportedFiles([new File([pdf.output('blob')],'test.pdf',{type:'application/pdf'})]);
    }""")
    assert page.evaluate('activePageIndex') == 0
    page.evaluate('switchStudioPageTo(1)')
    page.evaluate('''async()=>{
        await saveCurrentDocumentToArchive();
        await openArchivedDocument((await SmartScanDB.getAllDocs())[0]);
    }''')
    assert page.evaluate('activePageIndex') == 0
    page.locator('#switchToReaderModeBtn').click()
    page.wait_for_timeout(500)
    assert page.evaluate('activePageIndex') == 0
    def vertical():
        a,b = page.locator('[data-reader-page]').evaluate_all(
            "nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON())")
        return b['top'] >= a['bottom'] and a['height']>0
    assert vertical()
    for snap in [False, True]:
        page.evaluate("""snap=>{
            readerPrefs.pageByPage=snap;
            readerPrefs.autoRotateLandscape=true;
            document.querySelector('[data-read-dir="horizontal"]').click();
            scrollReaderToPage(1,false);
        }""",snap)
        page.wait_for_timeout(450)
        assert not vertical()
        page.locator('#readerFullscreenBtn').click()
        page.wait_for_timeout(600)
        assert vertical()
        assert page.evaluate('isReaderFullscreen && activePageIndex===1')
        page.set_viewport_size({'width':850,'height':490})
        page.wait_for_timeout(400)
        assert vertical()
        page.locator('#readerFullscreenBtn').click()
        page.wait_for_timeout(500)
        assert not vertical()
        page.set_viewport_size({'width':1600,'height':950})
    browser.close()
