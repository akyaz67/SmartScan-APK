"""Run with Python Playwright and Chromium, serving the repo on localhost:8111."""
from shutil import which
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which('chromium'))
    page = browser.new_page(service_workers='block',viewport={'width': 390, 'height': 844})
    page.set_default_timeout(10000)
    page.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1:8111/') else r.abort())
    page.goto('http://127.0.0.1:8111/', wait_until='domcontentloaded')
    page.add_style_tag(content='#authWelcomeModal {display:none!important}')
    page.wait_for_timeout(500)
    page.on('pageerror', lambda error: print(error))
    page.on('console',lambda m:print(m.text[:200]) if m.type=='error' else None)
    page.set_default_timeout(35000)
    page.evaluate("""()=>{
        const c=document.createElement('canvas');
        c.width=1200;c.height=900;
        const ctx=c.getContext('2d');
        const gradient=ctx.createLinearGradient(0,0,1200,0);
        gradient.addColorStop(0,'#999');gradient.addColorStop(1,'#eee');
        ctx.fillStyle=gradient;ctx.fillRect(0,0,1200,900);
        ctx.fillStyle='#151515';ctx.font='bold 60px Arial';
        ctx.fillText('SmartScan 12345',130,400);
        ctx.fillRect(120,150,25,80);
        addImageAsPage(c,true);
        window.start=performance.now();
        window.before=pages[0].processedDataUrl;
        neuralScan.click();
    }""")
    page.wait_for_function("neuralScan.textContent!=='İptal et'")
    print(page.evaluate('[neuralStatus.textContent,performance.now()-start]'))
    assert page.evaluate("pages[0].filter==='neural' && pages[0].processedDataUrl!==before")
    values=page.evaluate("""()=>{
        const ctx=NeuralScan.image(pages[0]).getContext('2d');
        return [60,130,1100].map(x=>ctx.getImageData(x,170,1,1).data[0]);
    }""")
    print(values)
    assert values[0]>210 and values[1]<65 and abs(values[2]-values[0])<30
    page.evaluate('undoPageAction()')
    assert page.evaluate('pages[0].processedDataUrl===before')
    page.evaluate('redoPageAction()')
    assert page.evaluate("pages[0].filter==='neural'")
    page.evaluate("""()=>{
        document.querySelector('[data-filter="original"]').click();
        addImageAsPage(pages[0].originalImg.cloneNode(),true);
        neuralScan.click();
        neuralScan.click();
    }""")
    assert page.evaluate("pages[1].filter==='original' && !neuralStatus.textContent")
    page.route('**/paper-v1.onnx',lambda route:route.abort())
    page.evaluate('neuralScan.click()')
    page.wait_for_function("neuralStatus.textContent.includes('korundu')")
    assert page.evaluate("pages[1].filter==='original'")
