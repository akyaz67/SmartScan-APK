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
    page.wait_for_timeout(700)
    page.evaluate("""()=>{
      fbAuth={currentUser:{emailVerified:true,uid:'test',getIdToken:async()=>'demo'}};
      pages=[{ocrText:'Slayt 1: Örnek sayfa metni.'},{ocrText:'Slayt 2: Başka sayfa'}];activePageIndex=0;
      window.calls=[];window.fetch=async (u,p)=>{if(!p.body)return Response.json({service:'SmartScan AI',configured:true});calls.push(JSON.parse(p.body));return Response.json({items:[{page:1,quote:'Örnek sayfa',text:'Özet'}]})};
      aiOpen.click()
    }""")
    page.set_viewport_size(dict(width=360,height=740))
    page.once('dialog',lambda d:d.dismiss())
    page.click('#aiRun')
    assert page.evaluate('calls.length')==0
    page.once('dialog',lambda d:d.accept())
    page.click('#aiRun')
    page.wait_for_selector('#aiOutput section')
    assert page.evaluate('calls[0].pages.length===1 && aiDialog.scrollWidth<=aiDialog.clientWidth')
    assert page.evaluate("calls[0].mode==='balanced' && aiOutput.querySelector('button').hidden")
    page.check('#aiQuotes')
    assert page.is_visible('#aiOutput button')
    page.select_option('#aiScope','all')
    for mode in ['study','quick']:
        page.select_option('#aiMode',mode)
        page.once('dialog',lambda d:d.accept())
        page.click('#aiRun')
        page.wait_for_selector('#aiOutput section')
        assert page.evaluate('calls.at(-1).mode')==mode
        assert page.evaluate('calls.at(-1).pages.length')==2
        assert page.locator('#aiOutput details').count()==int(mode=='study')
        assert 'sayfalar: 2' in page.inner_text('#aiStatus')
    print('UI OK')
    browser.close()
