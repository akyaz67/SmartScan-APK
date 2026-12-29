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
    import base64
    import subprocess
    raw = page.evaluate("""async () => {
        const canvas = document.createElement('canvas');
        for (const [w,h] of [[2520,3564],[420,594]]) {
            canvas.width=w;
            canvas.height=h;
            pages.push({processedDataUrl:canvas.toDataURL('image/jpeg')});
        }
        const quality = Number(document.getElementById('pdfQualitySelect').value);
        return blobToBase64Raw(await buildPdfBlobFromPageIndices([0,1],quality));
    }""")
    listing = subprocess.check_output(['pdfimages','-list','-'],input=base64.b64decode(raw))
    large, small = [line.split() for line in listing.decode().splitlines()[2:]]
    assert large[3:5] == ['2480','3508'] and large[12:14] == ['300','300'], large
    assert small[3:5] == ['420','594'], small
    browser.close()
