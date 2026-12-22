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
    page.evaluate("""async()=>{
        const c=document.createElement('canvas');
        c.width=400;c.height=550;
        const ctx=c.getContext('2d');
        ctx.fillStyle='white';ctx.fillRect(0,0,400,550);
        ctx.fillStyle='#132439';ctx.font='bold 24px Arial';ctx.fillText('Havuz çeşitleri',25,50);
        for(let i=0;i<20;i++) ctx.fillRect(25,90+i*18,300-i%3*40,5);
        const img=await loadImageFromSrc(c.toDataURL());
        currentCloudUser={uid:'demo'};
        currentCloudProfile={};
        cloudFriendsList=[{displayName:'Deniz Yılmaz',friendUid:'1',friendCode:'SS-ABCD-1234'},
            {displayName:'Ece Kaya',friendUid:'2',friendCode:'SS-ABCD-5678'}];
        archiveDocsCache=[{id:7,title:'Ders notları',pages:[{dataUrl:c.toDataURL()}]}];
        pages=Array.from({length:4},()=>({processedDataUrl:img.src}));
        document.getElementById('docTitleInput').value='Havuz çeşitleri';
        openSendDocToFriendModal({preferOpenDoc:true});
    }""")
    sheet=page.locator('.send-sheet')
    page.locator('#sendPreview').wait_for()
    assert page.locator('#sendDetails').inner_text()=='Açık belge · 4 sayfa'
    sheet.screenshot(path='/tmp/send-light.png')
    page.set_viewport_size({'width':360,'height':640})
    page.evaluate("document.documentElement.classList.add('dark')")
    page.select_option('#sendTargetFriendSelect','2')
    page.select_option('#sendSourceDocSelect','ARCHIVE:7')
    assert page.locator('#sendName').inner_text()=='Ece Kaya'
    assert page.locator('#sendDetails').inner_text()=='Arşiv · 1 sayfa'
    assert sheet.evaluate('e=>e.scrollWidth<=e.clientWidth')
    sheet.screenshot(path='/tmp/send-dark.png')
    browser.close()
