"""Serve the app on 8112 and pass a PPTX path as argument."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import base64,sys,shutil,subprocess,tempfile
from reportlab.pdfgen.canvas import Canvas
from xml.etree import ElementTree as ET
from zipfile import ZipFile
with tempfile.TemporaryDirectory() as td, sync_playwright() as pw:
    root=Path(td)
    source=root/'vector.pdf'
    c=Canvas(str(source))
    c.drawString(50,750,'Vector document')
    c.circle(100,200,45)
    c.save()
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
    page=browser.new_page(service_workers='block',viewport={'width':390,'height':800})
    page.set_default_timeout(15000)
    origin='http://127.0.0.1:8112/'
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin) else r.abort())
    page.on('pageerror',lambda e:print('JS',e))
    page.goto(origin,wait_until='domcontentloaded')
    page.wait_for_timeout(800)
    if page.is_visible('#authHeaderSkipBtn'): page.click('#authHeaderSkipBtn')
    page.click('[data-home-section="tools"]')
    with page.expect_file_chooser() as chooser: page.click('#openPptxBtn')
    chooser.value.set_files(sys.argv[1])
    page.click('#pptReader [data-more]')
    with page.expect_download(timeout=60000) as download: page.click('#pptReader [data-pdf]')
    info=subprocess.check_output(['pdfinfo',download.value.path()]).decode()
    with ZipFile(sys.argv[1]) as deck:
        manifest=ET.fromstring(deck.read('ppt/presentation.xml'))
    assert int(info.split('Pages:')[1].split()[0])==len(manifest.find('{*}sldIdLst'))
    dims=info.split('Page size:')[1].split()
    assert all(abs(float(dims[i])-int(manifest.find('{*}sldSz').get(k))/12700)<1 for i,k in [(0,'cx'),(2,'cy')])
    print('PPTX OK',dims[:4])
    page.click('#pptReader [data-close]')
    page.wait_for_selector('#pptReader', state='detached')
    # Separate the PPTX download and PDF-import scenarios. Retain a
    # reference to the async import until it completes in the fresh page.
    page.close()
    page = browser.new_page(service_workers='block', viewport={'width':390,'height':800})
    page.set_default_timeout(15000)
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin) else r.abort())
    page.on('pageerror',lambda e:print('JS',e))
    page.goto(origin,wait_until='domcontentloaded')
    page.add_style_tag(content='#authWelcomeModal {display:none!important}')
    page.wait_for_function("typeof handleImportedFiles==='function' && !!window.pdfjsLib")
    page.evaluate("""data=>{
        window.ciPdfImportState='pending';
        window.ciPdfImport=handleImportedFiles([new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],"vector.pdf",{type:'application/pdf'})])
            .then(()=>{window.ciPdfImportState='done'},error=>{window.ciPdfImportState=String(error)});
    }""",base64.b64encode(source.read_bytes()).decode())
    page.wait_for_function("window.ciPdfImportState!=='pending'")
    assert page.evaluate('window.ciPdfImportState')=='done'
    assert page.evaluate('pages.length')==1
    page.evaluate("showDocumentDialog('exportModal')")
    assert page.input_value('#pdfMode')=='original'
    page.click('#confirmExportBtn')
    page.wait_for_selector('#fileReadyModal')
    assert base64.b64decode(page.evaluate('lastPendingFileData.base64Raw'))==source.read_bytes()
    def text(mode):
        raw=page.evaluate("""async mode=>blobToBase64Raw(await buildPdfBlobFromPageIndices([0],.85,'',0,'',mode))""",mode)
        return subprocess.check_output(['pdftotext','-','-'],input=base64.b64decode(raw)).decode().strip()
    assert not text('scan')
    assert 'Vector' in text('search')
    page.evaluate("""pages[0].ocrText=Array.from({length:100},(_,i)=>'Türkçe ölçü '+i).join('\\n')""")
    result=text('search')
    print('last',result[-60:])
    assert 'Türkçe ölçü 99' in result
    page.evaluate("""()=>{
        pages[0].ocrText='';
        Tesseract.recognize=async()=>({data:{text:'Örnek',words:[{text:'Örnek',bbox:{x0:40,y0:50,x1:240,y1:100}}]}});
    }""")
    assert 'Örnek' in text('search')
    page.on('dialog',lambda d:d.accept())
    page.evaluate("pages[0].redactions.push({x:0,y:0,w:1,h:1})")
    assert page.evaluate('originalPdfSource()===null')
    assert not text('search')
    print('PDF modes OK')
