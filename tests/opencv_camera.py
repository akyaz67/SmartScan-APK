"""Run with Python Playwright and Chromium, serving the repo on localhost:8111."""
from shutil import which
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which('chromium'))
    page = browser.new_page(service_workers='block', viewport={'width': 390, 'height': 844})
    page.set_default_timeout(10000)
    page.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1:8111/') else r.abort())
    page.goto('http://127.0.0.1:8111/', wait_until='domcontentloaded')
    page.add_style_tag(content='#authWelcomeModal {display:none!important}')
    page.wait_for_timeout(500)
    page.on('pageerror', lambda error: print(error))
    page.on('console',lambda m: print(m.text[:150]) if m.type=='error' else None)
    page.evaluate('CameraCV.open()')
    page.wait_for_function('CameraCV.ready')
    results=page.evaluate("""async ()=>{
        const c=document.createElement('canvas'), ctx=c.getContext('2d');
        c.width=1200;c.height=900;
        const results=[];
        for(const coords of [
            [[130,65],[1070,120],[1020,820],[170,795]],
            [[360,90],[950,145],[870,840],[210,770]],
            [[115,160],[1030,50],[1100,730],[180,810]]
        ]) {
            ctx.fillStyle='#464239';ctx.fillRect(0,0,1200,900);
            ctx.fillStyle='#faf6ee';ctx.beginPath();
            for(const p of coords) ctx.lineTo(...p);
            ctx.closePath();ctx.fill();
            ctx.fillStyle='#141414';
            for(let y=230;y<650;y+=45) ctx.fillRect(390,y,420,8);
            ctx.fillStyle='white';ctx.fillRect(15,25,70,35);
            const start=performance.now();
            const result=await CameraCV.scan(c);
            const ms=performance.now()-start;
            if(!result?.image) throw Error('Missing warp, ready='+CameraCV.ready);
            const err=q=>q && Math.max(...q.map(({x,y},i)=>Math.hypot(1200*x-coords[i][0],900*y-coords[i][1])));
            const old=CameraModes.paper(c);
            results.push({ms,maxError:err(result.corners),fallback:err(old)});
        }
        ctx.fillStyle='white';ctx.fillRect(0,0,1200,900);
        if((await CameraCV.scan(c))?.corners) throw Error('blank');
        return results;
    }""")
    print(results)
    assert all(item['maxError']<12 for item in results)
    # Simulate a stalled worker and verify the camera still saves a rectified page.
    page.reload(wait_until='domcontentloaded')
    page.add_style_tag(content='#authWelcomeModal {display:none!important}')
    page.evaluate("""async ()=>{
        window.Worker=class {
            constructor(){setTimeout(()=>this.onmessage({data:{ready:true}}),20)}
            postMessage(){}
            terminate(){}
        };
        const c=document.createElement('canvas'), ctx=c.getContext('2d');
        c.width=960;c.height=576;
        navigator.mediaDevices.getUserMedia=async()=>c.captureStream(10);
        await openDocumentCamera();
        ctx.fillStyle='#222'; ctx.fillRect(0,0,960,576);
        ctx.fillStyle='white';ctx.fillRect(80,60,800,450);
    }""")
    page.wait_for_function('CameraCV.ready')
    page.wait_for_function('!CameraCV.ready')
    page.click('#capturePhotoBtn')
    page.wait_for_function('pages.length===1')
    assert page.evaluate('!!pages[0].preCropImg')
    # In a fresh context, block the worker's entry point (rather than a
    # potentially cached importScripts request) and verify it was requested.
    page.close()
    page = browser.new_page(service_workers='block', viewport={'width': 390, 'height': 844})
    origin = 'http://127.0.0.1:8111/'
    page.context.route('**/*', lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
    blocked = []
    def block_worker(route):
        blocked.append(route.request.url)
        route.abort()
    page.context.route('**/cv-worker.js*', block_worker)
    page.goto(origin, wait_until='domcontentloaded')
    page.evaluate('CameraCV.open()')
    for _ in range(50):
        if blocked:
            break
        page.wait_for_timeout(100)
    assert blocked, 'Expected the unavailable worker request to be intercepted'
    assert page.evaluate('!CameraCV.ready')
    assert page.evaluate("CameraCV.scan(document.createElement('canvas'))") is None
