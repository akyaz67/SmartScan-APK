// Studio corrections use the current page, independent of the full PDF editor.
(() => {
    const toggle = document.getElementById('studioEditText');
    const label = toggle.querySelector('span');
    const stage = editorCanvas.parentElement;
    let session;

    function stop() {
        if (!session) return;
        session.job?.cancel();
        session.observer?.disconnect();
        session.layer.remove();
        session = null;
        toggle.setAttribute('aria-pressed','false');
        label.textContent = 'PDF Yazısını Düzenle';
    }
    window.stopStudioEdit = stop;

    async function getLines(s) {
        const page = s.page;
        if (page.inlineLines?.length) return page.inlineLines;
        if (currentDocId != null && !currentDocVectorPdfStale && !page.redactions.length) {
            const file = await SmartScanDB.getPdfBlob(currentDocId);
            if (file?.bytes && session === s) {
                let doc;
                try {
                    doc = await pdfjsLib.getDocument({data:file.bytes.slice(0)}).promise;
                    if (session !== s) return [];
                    const pdfPage = await doc.getPage(activePageIndex+1);
                    const lines = await SmartScanPdfEditor.studioLines(pdfPage,editorCanvas);
                    if (lines.length) return lines;
                } catch { /* Fall back to the visible pixels. */ }
                finally { await doc?.destroy(); }
            }
        }
        if (session !== s) return [];
        let words = page.ocrLayout?.text === page.ocrText ? page.ocrLayout?.words : null;
        if (!words?.length) {
            label.textContent = 'Metin okunuyor · İptal';
            const input = await loadImageFromSrc(page.processedDataUrl);
            if (session !== s) return [];
            const {data} = await Tesseract.recognize(input,document.getElementById('ocrLangSelect').value || 'tur');
            words = (data.words || []).filter(w=>w.bbox && w.text.trim()).map(({text,bbox:b})=>({
                text,left:b.x0/input.width,bottom:b.y1/input.height,
                width:(b.x1-b.x0)/input.width,height:(b.y1-b.y0)/input.height
            }));
        }
        return (words || []).map(w=>({
            text:w.text,nx:w.left,ny:w.bottom-w.height,nw:w.width,nh:w.height,
            baselineNy:w.bottom,em:w.height*1.05
        }));
    }

    function choose(s,line) {
        s.layer.querySelector('form')?.remove();
        const form = document.createElement('form');
        form.style.cssText = 'position:absolute;z-index:2;display:flex;gap:5px;flex-wrap:wrap;padding:8px;border:1px solid #10a37f;background:white;color:#172335;box-shadow:0 5px 20px #0002;border-radius:10px;font-size:13px;width:min(100%,420px)';
        form.style.left = Math.max(0,Math.min(line.nx*s.layer.clientWidth,s.layer.clientWidth-420))+'px';
        form.style.top = Math.max(0,Math.min((line.ny+line.nh)*s.layer.clientHeight+4,s.layer.clientHeight-100))+'px';
        form.innerHTML = '<input aria-label="Seçilen yazı" style="width:100%;padding:5px;border:1px solid #b5c6cb;border-radius:5px;font-size:16px"><button type="submit" style="background:#08795e;color:white;padding:5px 14px;border-radius:5px">Uygula</button><button type="button" style="padding:5px 10px">İptal</button>';
        const field = form.querySelector('input');
        if (archiveDocsCache.some(d=>d.id===currentDocId && d.hasEditablePdf)) {
            const note=document.createElement('small');
            note.textContent='Kaydedildiğinde arşivdeki PDF görüntü tabanlı olur.';
            form.prepend(note);
        }
        field.value = line.text;
        form.lastElementChild.onclick = ()=>form.remove();
        form.onkeydown = e=>{
            e.stopPropagation();
            if (e.key==='Escape') form.remove();
        };
        form.onsubmit = async e=>{
            e.preventDefault();
            const text = field.value.trim();
            if (text===line.text) return form.remove();
            form.querySelector('button').disabled = true;
            try { await apply(s,line,text,form); }
            catch { showToast('Düzeltme uygulanamadı.','error'); }
            finally { form.querySelector('button').disabled=false; }
        };
        s.layer.append(form);
        field.focus();
        field.select();
    }

    async function apply(s,line,text,form) {
        const page = s.page;
        const canvas = document.createElement('canvas');
        const w = canvas.width = page.originalImg.width;
        const h = canvas.height = page.originalImg.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(page.originalImg,0,0);
        const x = (line.textStartNx ?? line.nx)*w;
        const width = (line.textRightNx ?? line.nx+line.nw)*w-x;
        ctx.fillStyle = line.bgHex || '#fff';
        ctx.fillRect(line.nx*w,line.ny*h,line.nw*w,line.nh*h);
        const family = line.fontFamily==='serif' ? 'serif' : line.fontFamily==='mono' ? 'monospace' : 'sans-serif';
        ctx.font = [line.isItalic?'italic':'normal',line.isBold?'bold':'normal',line.em*h+'px',family].join(' ');
        ctx.fillStyle = line.fgHex || '#111827';
        ctx.fillText(text,x,line.baselineNy*h,width);
        const image = await loadImageFromSrc(canvas.toDataURL('image/png'));
        if (session!==s || !form.isConnected || page!==pages[activePageIndex]) return;
        page.history[page.historyIndex] = clonePageSnapshot(page);
        page.originalImg = image;
        page.inlineLines = s.lines.map(item=>item===line ? {...item,text} : item);
        page.ocrText = page.inlineLines.map((item,i,lines)=>{
            const prev = lines[i-1];
            const newRow = prev && Math.abs(item.baselineNy-prev.baselineNy)>item.nh*.45;
            return (newRow ? '\n' : ' ')+item.text;
        }).join('').trim();
        page.ocrLayout = {text:page.ocrText,words:page.inlineLines.filter(item=>item.text).map(item=>({
            text:item.text,left:item.nx,bottom:item.baselineNy,height:item.nh,width:item.nw
        }))};
        cachedBaseState = {key:'',canvas:null};
        pushPageHistory(page);
        stop();
        renderProcessedCanvas(false);
        renderPageThumbnails();
        syncStudioOcrPreview(page);
        showToast('Yazı düzeltildi. Belgeyi kaydedebilirsiniz.');
    }

    toggle.onclick = async ()=>{
        if (session) return stop();
        const page = pages[activePageIndex];
        if (!page) return showToast('Önce bir belge açın.');
        if (page.straighten) return showToast('Önce perspektif düzeltmesini uygulayın.');
        if (window.innerWidth<1024) {
            closeAllDrawers();
            setMobileInspectorCollapsed(true);
        }
        const layer = document.createElement('div');
        layer.style.cssText='position:absolute;z-index:15;overflow:hidden;touch-action:manipulation';
        const s = session = {page,layer};
        toggle.setAttribute('aria-pressed','true');
        label.textContent='Hazırlanıyor · İptal';
        try {
            s.lines = (await getLines(s)).filter(l=>l.nw>0 && l.nh>0);
            if (s!==session || page!==pages[activePageIndex]) return;
            if (!s.lines.length) {
                stop();
                return showToast('Düzenlenebilir yazı bulunamadı. OCR dilini kontrol edin.');
            }
            label.textContent='Düzenlemeyi bitir';
            const position = ()=>{
                const a=editorCanvas.getBoundingClientRect(), b=stage.getBoundingClientRect();
                Object.assign(layer.style,{left:a.left-b.left+'px',top:a.top-b.top+'px',width:a.width+'px',height:a.height+'px'});
            };
            s.observer=new ResizeObserver(position);
            s.observer.observe(stage);
            s.observer.observe(editorCanvas);
            stage.append(layer);
            position();
            layer.onclick=e=>{if(e.target===layer) stop();};
            for (const line of s.lines) {
                const hit=document.createElement('button');
                hit.type='button';
                hit.setAttribute('aria-label',line.text || 'Silinen yazıyı düzenle');
                hit.style.cssText='position:absolute;background:#10a37f0c;outline:1px solid #10a37f44;border-radius:2px;cursor:text';
                Object.assign(hit.style,{left:line.nx*100+'%',top:line.ny*100+'%',width:line.nw*100+'%',height:line.nh*100+'%'});
                hit.onmouseenter=()=>hit.style.background='#10a37f30';
                hit.onmouseleave=()=>hit.style.background='#10a37f0c';
                hit.onclick=()=>choose(s,line);
                layer.append(hit);
            }
            showToast('Düzeltmek istediğiniz yazıya dokunun.');
        } catch {
            if (session===s) {
                stop();
                showToast('Yazı okunamadı. OCR dil paketini kontrol edin.','error');
            }
        }
    };
})();
