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
    page.wait_for_timeout(600)
    result = page.evaluate("""async()=>{
      const c=document.createElement('canvas'); c.width=160;c.height=210;
      const dataUrl=c.toDataURL();
      const old={id:123,title:'original',folder:'Genel',tags:['audit'],pages:[{dataUrl}],pageCount:1};
      await SmartScanDB.putDoc(old);archiveDocsCache=[old];
      await openArchivedDocument(old);
      const put=SmartScanDB.putDoc;
      SmartScanDB.putDoc=async()=>false;
      let logs=[];showToast=msg=>logs.push(msg);
      docTitleInput.value='new title';
      applyFilterSaveBtn.click();
      await new Promise(r=>setTimeout(r,300));
      await returnToHomeDashboard();
      const fail={logs:logs.slice(),left:pages.length,resume:lastClosedDocSnapshot.title};
      const id=await saveEditedPdfToArchive([{dataUrl}],'ghost.pdf',1);
      const ghost={id,cache:archiveDocsCache.some(d=>d.id===id),stored:(await SmartScanDB.getAllDocs()).some(d=>d.id===id)};
      SmartScanDB.putDoc=put;
      await returnToHomeDashboard();
      await handleImportedFiles([new File([await (await fetch(dataUrl)).blob()],'other.png',{type:'image/png'})]);
      const inherited={tags:currentDocTags,saved:isCurrentDocSaved};
      await returnToHomeDashboard();
      const docs=(await SmartScanDB.getAllDocs()).map(d=>[d.title,d.tags]);
      const kv=SmartScanDB.setKV;
      SmartScanDB.setKV=async()=>false;
      await moveDocumentToTrash(old);
      const trash={db:(await SmartScanDB.getAllDocs()).some(d=>d.id===123),inMemory:trashDocsCache.some(d=>d.id===123)};
      return {fail,ghost,inherited,docs,trash};
    }""")
    assert result['fail']['left']==1 and not any("ayarları kaydedildi" in x for x in result['fail']['logs'])
    assert result['ghost']==dict(id=None,cache=False,stored=False)
    assert result['inherited']==dict(tags=[],saved=False)
    assert result['trash']==dict(db=True,inMemory=False)
    page.reload(wait_until="domcontentloaded")
    page.wait_for_timeout(600)
    page.evaluate("""async()=>{
        const pdf = new jspdf.jsPDF();
        pdf.text('First page',20,40);
        pdf.addPage();
        pdf.text('Second page',25,55);
        await handleImportedFiles([new File([pdf.output('blob')],'test.pdf',{type:'application/pdf'})]);
    }""")
    result = page.evaluate("""async()=>{
        const raw=new jspdf.jsPDF();raw.text('First page',20,40);raw.addPage();raw.text('Second page',25,55);
        const bytes=new Uint8Array(raw.output('arraybuffer'));
        const rec=pages.map(p=>({dataUrl:p.processedDataUrl,ocrText:p.ocrText,inlineLines:p.inlineLines}));
        const id=await saveEditedPdfToArchive(rec,'audit.pdf',2,null,bytes);
        const oldRecord=(await SmartScanDB.getAllDocs()).find(d=>d.id===id);
        await openArchivedDocument({...oldRecord,pages:oldRecord.pages.slice(0,1)});
        if (pages.length!==2 || !pages[1].inlineLines?.length) throw Error('Incomplete legacy PDF');
        const before=pages.map(p=>p.ocrText);
        await movePageOrder(0,1);
        window.gotBlob=null;
        deliverGeneratedFile=async blob=>{window.gotBlob=blob};
        confirmExportBtn.click();
        for(let i=0;!gotBlob && i<100;i++) await new Promise(r=>setTimeout(r,50));
        const out=new Uint8Array(await gotBlob.arrayBuffer());
        return {before,after:pages.map(p=>p.ocrText),same:bytes.length===out.length&&bytes.every((v,i)=>v===out[i]),stale:currentDocVectorPdfStale,lines:rec.map(p=>p.inlineLines?.length),savedLines:(await SmartScanDB.getAllDocs()).find(d=>d.id===id).pages.map(p=>p.inlineLines?.length)}
    }""")
    assert result["after"]==result["before"][::-1] and not result["same"]
    assert result["lines"]==result["savedLines"]
    result = page.evaluate("""async()=>{
        switchStudioPageTo(0);
        const next=pages[1].id;
        splitBookPageBtn.click();
        for(let i=0;pages.length===2 && i<100;i++) await new Promise(r=>setTimeout(r,50));
        return {nextIndex:pages.findIndex(p=>p.id===next),activePageIndex,len:pages.length}
    }""")
    assert result==dict(nextIndex=2,activePageIndex=0,len=3)
    browser.close()
