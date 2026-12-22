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
    pickers = []
    page.on('filechooser', lambda event: pickers.append(event))
    for selector in ['#docSheetEditPdfBtn', '[data-convert-tool="pdf-edit"]']:
        page.eval_on_selector(selector, 'button => button.click()')
        page.locator('#editorCanvasStage button[aria-label="Second page"]').wait_for()
        assert not page.locator('#pdfTextEditorModal').is_visible()
        page.locator('#studioEditText').click()
    original = page.evaluate('editorCanvas.toDataURL()')
    page.locator('#studioEditText').click()
    assert not page.locator('#pdfTextEditorModal').is_visible()
    line = page.locator('#editorCanvasStage button[aria-label="Second page"]')
    line.click()
    field = page.get_by_label('Seçilen yazı')
    field.fill('Discard')
    field.press('Escape')
    assert page.evaluate('editorCanvas.toDataURL()') == original
    line.click()
    field.fill('Şişli 2')
    field.press('Enter')
    page.wait_for_function("pages[1].ocrText==='Şişli 2'")
    assert page.evaluate('editorCanvas.toDataURL()') != original
    assert len(page.context.pages) == 1
    assert page.evaluate("""async()=>{
        const result=[activePageIndex,pages[0].ocrText,pages[1].ocrText];
        undoPageAction();
        result.push(pages[1].ocrText);
        redoPageAction();
        result.push(pages[1].ocrText);
        result.push(await saveCurrentDocumentToArchive());
        const saved=await SmartScanDB.getAllDocs();
        await openArchivedDocument(saved[0]);
        result.push(pages[1].ocrText,pages[1].inlineLines[0].text);
        return result;
    }""") == [1,'First page','Şişli 2','Second page','Şişli 2',True,'Şişli 2','Şişli 2']
    assert not pickers
    browser.close()
