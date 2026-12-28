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
    page.evaluate("""async () => {
        const canvas = document.createElement('canvas');
        canvas.width=960; canvas.height=576;
        const ctx=canvas.getContext('2d');
        const grad=ctx.createLinearGradient(0,0,960,0);
        grad.addColorStop(0,'rgb(155,145,128)');
        grad.addColorStop(1,'rgb(244,235,215)');
        ctx.fillStyle=grad;
        ctx.fillRect(0,0,960,576);
        ctx.fillStyle='#181818';
        ctx.fillRect(100,100,14,80);
        ctx.fillStyle='#1555ce';
        ctx.fillRect(200,100,14,80);
        for(const mode of ['magic','book','professional','bw','identity']) {
            const {data}=ctx.getImageData(0,0,960,576);
            enhanceScan(data,960,576,mode);
            const ink=(140*960+107)*4, blue=ink+100*4;
            if(data[ink]>60) throw Error('ink '+mode);
            if(mode==='identity' ? Math.abs(data[0]-155)>3 : data[0]<235)
                throw Error('paper '+mode+' '+data[0]);
            if(mode==='professional' && data[blue]!==data[blue+2]) throw Error('mono');
            if(mode==='bw' && data.some(v=>v!==0 && v!==255)) throw Error('binary');
            if(mode==='magic' && data[blue+2]-data[blue]<100) throw Error('colour');
        }
        navigator.mediaDevices.getUserMedia=async()=>canvas.captureStream(10);
        await openDocumentCamera();
    }""")
    page.wait_for_timeout(500)
    page.click('#capturePhotoBtn')
    page.wait_for_function("pages.length===1 && pages[0].filter==='magic'")
    assert page.evaluate("""async () => {
        const p=pages[0];
        const sample=async () => {
            const ctx=document.createElement('canvas').getContext('2d');
            ctx.drawImage(await loadImageFromSrc(p.processedDataUrl),0,0,100,100);
            return ctx.getImageData(10,10,1,1).data[0];
        };
        const before=await sample();
        for(const mode of ['professional','identity','book','original']){
            document.querySelector('[data-filter="'+mode+'"]').click();
            if(p.filter!==mode) return false;
        }
        const after=await sample();
        console.log(before,after);
        return before>230 && after<190;
    }""")
    browser.close()
