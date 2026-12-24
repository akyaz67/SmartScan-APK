"""python tests/pptx.py presentation.pptx with the app served on port 8112."""
from pathlib import Path
import base64, sys, zipfile, shutil
from xml.etree import ElementTree
from playwright.sync_api import sync_playwright

source = Path(sys.argv[1])
with zipfile.ZipFile(source) as deck:
    count = len(ElementTree.fromstring(deck.read('ppt/presentation.xml')).find('{*}sldIdLst'))
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
    page = browser.new_page()
    origin = 'http://127.0.0.1:8112/'
    page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
    page.goto(origin, wait_until='domcontentloaded')
    page.wait_for_timeout(800)
    page.evaluate("""data=>handleImportedFiles([new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],'test.pptx')])""",
                  base64.b64encode(source.read_bytes()).decode())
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
