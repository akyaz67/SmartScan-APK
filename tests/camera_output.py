"""Run with Python Playwright and Chromium, serving the repo on localhost:8111."""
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
    page.on('pageerror', lambda error: print(error))
    from reportlab.graphics.barcode import createBarcodeDrawing
    from base64 import b64encode
    page.evaluate("""() => {
        const c=window.mockCamera=document.createElement('canvas');
        c.width=960; c.height=576;
        navigator.mediaDevices.getUserMedia=async()=>c.captureStream(15);
        window.paint=color=>{
            const ctx=c.getContext('2d');
            ctx.fillStyle=color; ctx.fillRect(0,0,c.width,c.height);
        };
        paint('red');
    }""")
    page.set_default_timeout(25000)
    page.on('console',lambda msg:print(msg.text[:150]) if msg.type=='error' else None)
    page.evaluate("""async ()=>{
        await openDocumentCamera();
        window.drawSheet=()=>{
            paint('#222');
            const ctx=mockCamera.getContext('2d');
            ctx.fillStyle='white';
            ctx.beginPath();
            ctx.moveTo(80,60);ctx.lineTo(880,40);ctx.lineTo(850,530);ctx.lineTo(110,510);ctx.fill();
            ctx.fillStyle='black';
            ctx.font='bold 50px Arial';
            ctx.fillText('SMARTSCAN BELGE',190,250);
            ctx.fillText('TARAMA TEST 12345',190,340);
        };
        drawSheet();
    }""")
    page.click('[data-mode=batch]')
    page.wait_for_function('pages.length===1')
    assert page.evaluate('pages[0].originalImg.width<900 && !!pages[0].preCropImg')
    page.wait_for_timeout(3100)
    assert page.evaluate('pages.length===1')
    page.click('[data-mode=ocr]')
    page.click('#capturePhotoBtn')
    page.wait_for_function("ocrResultTextarea.value.includes('12345')")
    print(page.inner_text('#ocrStatusText'),page.input_value('#ocrResultTextarea'))
    assert '12345' in page.input_value('#ocrResultTextarea')
