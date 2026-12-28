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
    def start(mode):
        page.evaluate("openDocumentCamera()")
        page.evaluate("paint('red')")
        page.wait_for_function('cameraVideo.videoWidth>0')
        page.click('#captureModes [data-mode='+mode+']')
    def shoot():
        page.wait_for_timeout(300)
        page.click('#capturePhotoBtn')
        page.wait_for_function('!isCapturingFrame')
    start('code')
    for key in ['QR','Code128']:
        opts={'barWidth':3,'barHeight':120} if key=='Code128' else {'width':280,'height':280}
        svg=createBarcodeDrawing(key,value='12345678',**opts).asString('svg')
        if isinstance(svg,str): svg=svg.encode()
        page.evaluate("""async url=>{
            const img=new Image();
            img.src=url;
            await img.decode();
            paint('white');
            mockCamera.getContext('2d').drawImage(img,200,100);
        }""",'data:image/svg+xml;base64,'+b64encode(svg).decode())
        if key=='QR':
            page.wait_for_selector('#codeResult textarea')
        else:
            shoot()
        assert page.input_value('#codeResult textarea')=='12345678', key
    page.click('#captureModes [data-mode=identity]')
    page.evaluate("paint('red')")
    shoot()
    assert page.evaluate('pages.length===0')
    page.evaluate("paint('blue')")
    shoot()
    assert page.evaluate("""()=>{
        const img=pages[0].originalImg, c=document.createElement('canvas');
        c.width=img.width;c.height=img.height;
        const ctx=c.getContext('2d'); ctx.drawImage(img,0,0);
        return c.width===1680 && c.height===2376 && ctx.getImageData(800,800,1,1).data[0]>230 && ctx.getImageData(800,1400,1,1).data[2]>230;
    }""")
    for mode,expected in [('passport','identity'),('board','board'),('batch','magic'),('ocr','professional')]:
        start(mode)
        shoot()
        assert page.evaluate('pages.at(-1).filter')==expected
        if mode=='batch':
            assert page.evaluate('!!cameraStream')
            page.click('#closeCameraBtn')
    assert page.is_visible('#ocrModal')
