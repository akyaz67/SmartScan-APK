import base64
"""python tests/pptx.py presentation.pptx with the app served on port 8112."""
from pathlib import Path
import sys, zipfile, shutil
from xml.etree import ElementTree
from playwright.sync_api import sync_playwright

source = Path(sys.argv[1])
with zipfile.ZipFile(source) as deck:
    count = len(ElementTree.fromstring(deck.read('ppt/presentation.xml')).find('{*}sldIdLst'))
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
    page = browser.new_page(has_touch=True)
    origin = 'http://127.0.0.1:8112/'
    page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
    page.goto(origin, wait_until='domcontentloaded')
    page.wait_for_timeout(800)
    page.set_default_timeout(6000)
    if page.is_visible('#authHeaderSkipBtn'):
        page.click('#authHeaderSkipBtn')
    page.click('[data-home-section="tools"]')
    for width in (390,1280):
        page.set_viewport_size({'width':width,'height':800})
        with page.expect_file_chooser() as chooser:
            page.click('#openPptxBtn')
        chooser.value.set_files(source)
        page.wait_for_selector('#pptReader [data-full]:enabled')
        assert not page.locator('[data-studio]').count()
        assert page.locator('#pptReader strong').inner_text()==source.name
        if width==390:
            page.wait_for_selector('#pptReader .stream canvas')
            page.click('#pptReader [data-close]')
            page.wait_for_selector('#pptReader',state='detached')
            page.reload(wait_until='domcontentloaded')
            page.wait_for_timeout(800)
            if page.is_visible('#authHeaderSkipBtn'):
                page.click('#authHeaderSkipBtn')
            page.click('[data-home-section="tools"]')
    assert page.evaluate('pages.length') == 0
    assert page.locator('#pptReader select option').count() == count
    page.click("#pptReader [data-full]")
    page.wait_for_function("!!document.fullscreenElement")
    page.click("#pptReader article button")
    page.wait_for_function("!document.fullscreenElement")
    if count>1:
        page.keyboard.press('ArrowRight')
        page.wait_for_function("document.querySelector('#pptReader output').textContent===''")
        assert page.locator('#pptReader select').input_value() == '1'
    assert page.locator('#pptReader aside button').count() == count
    page.click('#pptReader aside button:last-child')
    page.wait_for_function("document.querySelector('#pptReader output').textContent===''")
    assert page.locator('#pptReader select').input_value()==str(count-1)
    page.locator('#pptReader input').fill('150')
    assert page.inner_text('#pptReader [data-fit]')=='150%'
    page.click('#pptReader [data-fit]')
    with page.expect_download() as event:
        page.click('#pptReader a')
    assert event.value.path().read_bytes()==source.read_bytes()
    page.set_viewport_size({'width':390,'height':780})
    page.wait_for_timeout(200)
    if not page.is_visible('#pptReader aside'):
        page.click('#pptReader [data-more]')
        page.click('#pptReader [data-panel]')
    page.click('#pptReader aside button:first-child')
    assert not page.is_visible('#pptReader aside')
    page.screenshot(path='/tmp/readerview.png')
    page.click('#pptReader [data-more]')
    page.click('#pptReader [data-mode]')
    page.wait_for_selector('#pptReader .stream section:first-child canvas')
    assert page.locator('#pptReader .stream section').count()==count
    if count>4:
        assert not page.locator('#pptReader [data-next],#pptReader [data-back]').count()
        page.select_option('#pptReader select','1')
        page.tap('#pptReader [data-full]')
        page.wait_for_function('!!document.fullscreenElement')
        page.keyboard.press('Enter')
        assert page.locator('#pptReader select').input_value()=='2'
        page.tap('#pptReader article canvas')
        assert page.locator('#pptReader select').input_value()=='3'
        page.tap('#pptReader article button')
        page.wait_for_selector('#pptReader .stream')
        assert page.locator('#pptReader select').input_value()=='3'
        page.eval_on_selector('#pptReader .stream','s=>s.scrollTop=s.scrollHeight')
        page.wait_for_selector('#pptReader .stream section:last-child canvas')
        assert page.locator('#pptReader select').input_value()==str(count-1)
        page.click('#pptReader [data-more]')
        page.click('#pptReader [data-mode]')
        assert page.locator('#pptReader select').input_value()==str(count-1)
    page.click('#pptReader [data-more]')
    page.click('#pptReader [data-close]')
    page.wait_for_selector('#pptReader',state='detached')
    assert page.evaluate('pages.length') == 0
    # Explicit merge/conversion still needs page rendering.
    page.evaluate('''data=>handleImportedFiles([new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],"test.pptx")],true)''',base64.b64encode(source.read_bytes()).decode())
    page.wait_for_timeout(500)
    assert page.evaluate('pages.length') == count
    assert page.evaluate('activePageIndex') == 0
    assert page.evaluate("""()=>pages.every(({ocrText,originalImg},i)=>{
        if (!ocrText) return true;
        const canvas=document.createElement('canvas');
        const ctx=canvas.getContext('2d');
        ctx.drawImage(originalImg,0,0,300,150);
        return ocrText.startsWith('Slayt '+(i+1)+': ') &&
            ctx.getImageData(0,0,300,150).data.some(v=>v<200);
    })""")
    print(count, 'slides OK')
    browser.close()
