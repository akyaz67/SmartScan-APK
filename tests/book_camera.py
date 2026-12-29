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
    page.on('pageerror', lambda error: print(error))
    page.on('console', lambda msg: print(msg.text) if msg.type=='error' and 'resource' not in msg.text else None)
    page.evaluate("""async () => {
        const canvas = document.createElement('canvas');
        canvas.width=960; canvas.height=576;
        const ctx=canvas.getContext('2d');
        window.drawBook = offset => {
            ctx.fillStyle='#fff'; ctx.fillRect(0,0,960,576);
            ctx.fillStyle='#aaa'; ctx.fillRect(420,0,24,576);
            ctx.fillStyle='#444'; ctx.fillRect(428,0,8,576);
            ctx.fillStyle='#112233';
            for(let y=30+offset;y<560;y+=24){
                ctx.fillRect(24,y,350,5);
                ctx.fillRect(490,y,420,5);
            }
        };
        drawBook(0);
        navigator.mediaDevices.getUserMedia=async()=>canvas.captureStream(10);
        await openDocumentCamera();
    }""")
    page.click('[data-mode="book"]')
    page.wait_for_function("Math.abs(bookDivider.value-45)<1")
    page.click('#capturePhotoBtn')
    page.wait_for_function('pages.length===2')
    assert page.evaluate('Math.abs(pages[0].originalImg.width-432)<6 && pages[1].originalImg.width>520')
    assert page.evaluate("pages[0].originalImg.getContext('2d').getImageData(422,100,1,1).data[0]>185")
    page.wait_for_timeout(1800)
    assert page.evaluate('pages.length===2')
    page.evaluate('drawBook(12)')
    page.wait_for_function('pages.length===4')
    page.wait_for_timeout(1700)
    assert page.evaluate('pages.length===4 && activePageIndex===0')
    page.fill('#bookDivider','52')
    page.click('#capturePhotoBtn')
    assert page.evaluate('pages.length===6 && pages[4].originalImg.width===500')
    page.check("#bookPrecision")
    page.fill("#bookDivider", "52.2")
    page.click("#capturePhotoBtn")
    assert page.evaluate("pages[6].originalImg.width===501 && pages[7].originalImg.width===459")
    page.click('#closeCameraBtn')
    assert page.evaluate('cameraStream===null')
    browser.close()
