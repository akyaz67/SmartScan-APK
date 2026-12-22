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
    page.evaluate("""async()=>{
        const pdf = new jspdf.jsPDF();
        pdf.text('First page',20,40);
        pdf.addPage();
        pdf.text('Second page',25,55);
        await handleImportedFiles([new File([pdf.output('blob')],'test.pdf',{type:'application/pdf'})]);
        activePageIndex=1;
        loadActivePageToEditor();
        activateEditorTab('ocr');
    }""")
    downloads = []
    page.on('download', lambda d: downloads.append(d))
    page.evaluate("""()=>{
        window.nativeDownloads=0;
        window.AndroidApp={saveBase64File(){window.nativeDownloads++}};
        document.getElementById('exportFormatSelect').value='pdf';
        document.getElementById('confirmExportBtn').click();
    }""")
    save = page.locator('#readyArchiveBtn')
    save.click()
    page.wait_for_function("document.querySelector('#readyArchiveBtn span').textContent==='Arşive kaydedildi'")
    assert page.evaluate('window.nativeDownloads') == 0
    assert not downloads
    assert save.is_disabled()
    page.locator('#closeFileReadyModalBtn').click()
    page.reload(wait_until='domcontentloaded')
    assert page.evaluate("""async()=>{
        const docs=await SmartScanDB.getAllDocs();
        if (docs.length!==1) return false;
        await openArchivedDocument(docs[0]);
        return pages.length===2 && pages[1].ocrText==='Second page';
    }""")
    page.evaluate("""()=>{
        window.nativeDownloads=0;
        window.AndroidApp={saveBase64File(){window.nativeDownloads++}};
        document.getElementById('readerQuickPdfBtn').click();
    }""")
    page.add_style_tag(content='#authWelcomeModal {display:none!important}')
    page.locator('#readyPrintSavePdfBtn').click()
    assert page.evaluate('window.nativeDownloads') == 1
    browser.close()
