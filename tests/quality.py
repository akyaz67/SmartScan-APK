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
    page.set_default_timeout(20000)
    results=page.evaluate("""async ()=>{
        const c=document.createElement('canvas'), ctx=c.getContext('2d');
        c.width=480;c.height=320;
        function fill(color){ctx.fillStyle=color;ctx.fillRect(0,0,480,320)}
        function check(){ScanQuality.reset();return ScanQuality.inspect(c)}
        fill('#222');
        const dark=check().issue;
        fill('#ccc');ctx.fillStyle='white';ctx.fillRect(120,108,90,65);
        const glare=check().issue;
        fill('#eee');ctx.fillStyle='#222';ctx.filter='blur(5px)';
        for(let y=25;y<300;y+=28)ctx.fillRect(50,y,380,10);
        ctx.filter='none';
        const blur=check().issue;
        fill('#333');ctx.fillStyle='#eee';ctx.fillRect(80,60,320,200);
        const card=check().type;
        fill('white');ctx.fillStyle='#555';ctx.fillRect(237,0,6,320);
        ctx.fillStyle='#111';
        for(let y=30;y<300;y+=28) {
            for(let x=28;x<222;x++)ctx.fillRect(x,y+Math.round(Math.max(0,x-120)*.07),1,5);
            ctx.fillRect(268,y,180,5);
        }
        ctx.fillStyle='#d8946c';ctx.fillRect(0,110,19,45);
        const book=check().type;
        navigator.mediaDevices.getUserMedia=async()=>c.captureStream(10);
        await openDocumentCamera();
        return [dark,glare,blur,card,book];
    }""")
    print(results,flush=True)
    assert results[0].startswith('Işık') and results[1].startswith('Parlama')
    assert 'bulanık' in results[2] and results[3:]==['identity','book']
    page.click('#suggestMode')
    page.check('#bookFinger')
    page.click('#capturePhotoBtn')
    page.wait_for_function('pages.length===2')
    readings=page.evaluate("""()=>{
        const sample=(img,x,y)=>img.getContext('2d').getImageData(x,y,1,1).data[1];
        const p=pages[0], img=p.originalImg;
        const raw=p.history[0].originalImg;
        const row=image=>Array.from({length:16},(_,i)=>i+105).find(y=>sample(image,207,y)<90);
        return [sample(img,5,125),sample(raw,5,125),row(img),row(raw)];
    }""")
    print(readings)
    assert readings[0]>225 and readings[1]<180 and readings[2]<readings[3]
    page.click('#closeCameraBtn')
    page.evaluate('undoPageAction()')
    assert page.evaluate('pages[0].originalImg===pages[0].history[0].originalImg')
