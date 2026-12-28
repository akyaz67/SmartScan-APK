import { PptxRenderer } from './vendor/pptx-browser.js';

export async function openPresentation(file, initialSlide = 0) {
    const dialog = document.createElement('dialog');
    dialog.id = 'pptReader';
    dialog.setAttribute('aria-label', 'PowerPoint okuyucu');
    dialog.innerHTML = `
    <style>
    #pptReader {margin:auto;padding:0;border:0;width:100vw;max-width:none;height:100dvh;max-height:none;background:#111827;color:#f8fafc;font:14px system-ui}
    #pptReader[open]{display:grid;grid-template-rows:auto minmax(0,1fr) auto}
    #pptReader header,#pptReader footer{display:flex;align-items:center;gap:10px;padding:12px 18px;background:#1e293b;flex-wrap:wrap}
    #pptReader footer{justify-content:center;padding-bottom:max(12px,env(safe-area-inset-bottom))}
    #pptReader strong{flex:1;min-width:90px;text-overflow:ellipsis;white-space:nowrap;overflow:hidden}
    #pptReader b{background:#bd441c;border-radius:6px;padding:5px 8px;font-size:12px}
    #pptReader button,#pptReader a,#pptReader select{color:white;background:#334155;border-radius:9px;padding:9px 12px;text-decoration:none;cursor:pointer}
    #pptReader button:disabled{opacity:.35}
    #pptReader button:hover:not(:disabled),#pptReader a:hover{background:#047857}
    #pptReader article{display:grid;place-items:center;min-height:0;min-width:0;overflow:auto;touch-action:pan-y pinch-zoom}
    #pptReader article{grid-template: minmax(0,1fr) / minmax(0,1fr)}
    #pptReader article button{display:none}
    #pptReader article:fullscreen button{display:block;position:absolute;right:12px;bottom:12px;opacity:.8}
    #pptReader canvas{max-width:100%;max-height:100%;object-fit:contain;box-shadow:0 6px 24px #0004}
    #pptReader output{position:absolute;top:48%;background:#111827dd;color:white;border-radius:10px;padding:12px}
    #pptReader output:empty{display:none}
    @media(max-width:600px){#pptReader header,#pptReader footer{padding:8px;gap:6px;font-size:12px}#pptReader strong{min-width:60%}#pptReader button,#pptReader select,#pptReader a{padding:9px}}
    #pptReader{background:#252525;font:14px "Segoe UI",system-ui}
    #pptReader header,#pptReader footer{background:#161616;padding:7px 14px;gap:8px}
    #pptReader footer{background:#242424;border-top:1px solid #454545}
    #pptReader header button,#pptReader footer button,#pptReader select,#pptReader a{background:#333;border-radius:5px;padding:7px 11px}
    #pptReader header button:hover,#pptReader footer button:hover,#pptReader a:hover{background:#505050}
    #pptReader .workspace{display:flex;min-height:0;position:relative}
    #pptReader article{flex:1;padding:14px;position:relative}
    #pptReader article:fullscreen{padding:0;background:black}
    #pptReader article canvas{width:100%;height:100%;box-shadow:none}
    #pptReader aside{width:clamp(194px,16vw,310px);overflow:auto;border-right:1px solid #505050;scrollbar-color:#888 #252525;overscroll-behavior:contain}
    #pptReader aside button{display:flex;gap:10px;width:100%;align-items:flex-start;background:transparent;padding:12px 18px 12px 4px;font-weight:400}
    #pptReader aside span{width:24px;flex:none;text-align:right}
    #pptReader aside canvas{width:calc(100% - 34px);background:white;box-shadow:0 1px 5px #111}
    #pptReader aside button:hover canvas{outline:2px solid #eca889}
    #pptReader aside button[aria-current=true] canvas{outline:3px solid #ff956e;outline-offset:2px}
    #pptReader aside button[aria-current=true]{color:#ffac8d}
    #pptReader [data-count]{margin-right:auto}
    #pptReader input{width:110px;accent-color:#ff966d}
    @media(max-width:700px){
      #pptReader aside{position:absolute;inset:0 auto 0 0;background:#242424;z-index:2}
      #pptReader header,#pptReader footer{padding:6px;gap:5px}
      #pptReader [data-count],#pptReader input,#pptReader [data-fit]{display:none}
      #pptReader article{padding:4px}
      #pptReader strong{min-width:50%}
    }
    #pptReader article.vertical{display:block;padding:0;overflow:hidden}
    #pptReader article.vertical>canvas,#pptReader article:not(.vertical) .stream{display:none}
    #pptReader .stream{width:100%;height:100%;overflow:auto;overscroll-behavior:contain;overflow-anchor:none}
    #pptReader .stream section{position:relative;margin:0 auto 3px;background:white;color:#555;display:grid;place-items:center}
    #pptReader .stream canvas{position:absolute;inset:0}
    #pptReader .stream section:after{content:attr(data-number);position:absolute;bottom:6px;right:6px;padding:2px 6px;border-radius:5px;background:#14171bbd;color:white;font:11px system-ui}
    #pptReader [data-mode]{background:#086e60}
    @media(max-width:700px){
        #pptReader strong{min-width:50px}
        #pptReader header b{display:none}
        #pptReader header a{display:none}
        #pptReader header.expanded a{display:block;order:5}
        #pptReader footer{padding:5px 3px;gap:4px;font-size:12px}
    }
    @media(min-width:701px){#pptReader [data-more]{display:none}}
    #pptReader footer [data-full]{display:grid;place-items:center;border-radius:24px;background:#303033;width:56px;height:42px;color:white}
    #pptReader footer [data-full]:hover{background:#086e60}
    #pptReader.presenting article{position:fixed;inset:0;z-index:10;padding:0;background:black;touch-action:manipulation;outline:none}
    #pptReader.presenting article button{display:block;position:absolute;right:12px;bottom:12px;opacity:.8}
    #pptReader.presenting header,#pptReader.presenting footer,#pptReader.presenting aside{visibility:hidden}
    #pptReader .file-actions{display:contents}
    @media(max-width:700px){
        #pptReader header{background:#16181b;gap:4px;padding:3px 6px;flex-wrap:nowrap;position:relative;z-index:4}
        #pptReader header strong{font-size:14px;font-weight:500;min-width:0}
        #pptReader header button,#pptReader header a{background:transparent;min-height:44px;min-width:44px;font-size:14px}
        #pptReader header [data-close]{order:-1;font-size:0}
        #pptReader header [data-close]:before{content:"←";font:24px system-ui}
        #pptReader .file-actions{display:none}
        #pptReader header.expanded .file-actions{display:grid;position:absolute;right:8px;top:calc(100% - 2px);padding:5px;background:#24272b;box-shadow:0 6px 20px #0004;border-radius:14px;min-width:194px}
        #pptReader .file-actions>*{text-align:left;padding:12px 16px}
        #pptReader .file-actions [data-panel]:after{content:"  Slayt listesi";white-space:pre}
        #pptReader .file-actions [data-mode]{background:transparent}
        #pptReader .file-actions>*:hover{background:#363a40}
        #pptReader footer{background:#16181b;border:0;padding:3px 0 max(3px,env(safe-area-inset-bottom));gap:0}
        #pptReader footer [data-full]{background:transparent;height:44px;color:#5ee4bf}
        #pptReader footer select{background:#16181b;color:#eee;font-size:14px;border:0;border-left:1px solid #42454b;border-radius:0;padding:3px 10px}
        #pptReader .stream section:after{display:none}
        #pptReader .stream section{margin-bottom:2px}
    }
    </style>
    <header><b>PPTX</b><strong></strong><button data-more aria-expanded="false" aria-label="Dosya seçenekleri">•••</button><div class="file-actions"><button data-panel aria-label="Slaytları göster veya gizle">☰</button><button data-mode disabled>Dikey oku</button><button data-pdf disabled>PDF’ye Dönüştür</button><a>Orijinali indir</a></div><button data-close aria-label="Kapat">Kapat</button></header>
    <div class="workspace"><aside aria-label="Slaytlar"></aside><article tabindex="-1"><canvas></canvas><div class="stream" tabindex="0" aria-label="Dikey slaytlar"></div><output role="status">Sunum açılıyor…</output><button>Tam ekrandan çık</button></article></div>
    <footer><span data-count></span><button disabled data-full title="Slayt gösterisini başlat" aria-label="Slayt gösterisini başlat"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 4 Q6 2 8 3 L21 11 Q22 12 21 13 L8 21 Q6 22 6 20 Z"/></svg></button><select aria-label="Slayta git"></select><input type="range" min="50" max="250" step="10" value="100" aria-label="Yakınlaştır"><button data-fit title="Ekrana sığdır">100%</button></footer>`;
    const get = selector => dialog.querySelector(selector);
    const deck = new PptxRenderer();
    const link = get('a'), select = get('select'), stage = get('article'), message = get('output');
    const full = get('[data-full]');
    link.href = URL.createObjectURL(file);
    link.download = get('strong').textContent = file.name;
    const rail = get('aside'), panel = get('[data-panel]'), zoom = get('input');
    const mobile = matchMedia('(max-width:700px)');
    rail.hidden = mobile.matches;
    panel.onclick = () => { rail.hidden = !rail.hidden; mark(); };
    const mark = () => {
        get('[data-count]').textContent = 'Slayt ' + (target+1) + ' / ' + deck.slideCount;
        rail.querySelector('[aria-current]')?.removeAttribute('aria-current');
        const row = rail.children[target];
        row?.setAttribute('aria-current','true');
        if (row && !rail.hidden) {
            const top = row.offsetTop, bottom = top+row.offsetHeight;
            if(top < rail.scrollTop || bottom > rail.scrollTop+rail.clientHeight)
                rail.scrollTop = top - (rail.clientHeight-row.offsetHeight)/2;
        }
    };
    const stream = get('.stream'), mode = get('[data-mode]');
    const more = get('[data-more]');
    function menu(open){
        get('header').classList.toggle('expanded',open);
        more.setAttribute('aria-expanded',String(open));
    }
    more.onclick = () => menu(!get('header').classList.contains('expanded'));
    dialog.addEventListener('click',e=>{ if(!more.contains(e.target)) menu(false); });
    dialog.addEventListener('cancel',e=>{
        if(get('header').classList.contains('expanded')){
            e.preventDefault();
            menu(false);
        }
    });
    let vertical = mobile.matches, drawing = false;
    const active = new Set();
    async function paintStream(){
        if(drawing) return;
        drawing=true;
        try {
            while(dialog.open && vertical){
                const section = [...active].find(el=>!el.firstElementChild && !el.dataset.failed);
                if(!section) break;
                const canvas = document.createElement('canvas');
                const width = Math.min(2048,Math.max(960,Math.round(stream.clientWidth*devicePixelRatio)));
                try {
                    await deck.renderSlide(Number(section.dataset.number)-1,canvas,width);
                    if(active.has(section) && dialog.open) section.replaceChildren(canvas);
                } catch {
                    section.dataset.failed='1';
                    section.textContent='Slayt yüklenemedi';
                }
            }
        } finally { drawing=false; }
    }
    function updateStream(){
        if(!vertical || !ready || !dialog.open) return;
        const stride=stream.children[0].getBoundingClientRect().height+3;
        const first=Math.min(deck.slideCount-1,Math.max(0,Math.floor((stream.scrollTop+2)/stride)));
        const last=Math.min(deck.slideCount-1,Math.ceil((stream.scrollTop+stream.clientHeight)/stride));
        const nextSet=new Set();
        for(let i=first;i<=last;i++) nextSet.add(stream.children[i]);
        if(first) nextSet.add(stream.children[first-1]);
        for(const el of active) if(!nextSet.has(el)){
            active.delete(el);
            el.replaceChildren();
            delete el.dataset.failed;
        }
        nextSet.forEach(el=>active.add(el));
        paintStream();
    }
    stream.onscroll=()=>{
        if(!vertical || !ready) return;
        const stride=stream.children[0].getBoundingClientRect().height+3;
        const end=stream.scrollTop+stream.clientHeight>=stream.scrollHeight-1;
        const i=end && stream.scrollTop>0 ? deck.slideCount-1 : Math.min(deck.slideCount-1,Math.floor((stream.scrollTop+stride*0.35)/stride));
        if(i!==target && !programmatic) { target=i; syncPosition(); }
        updateStream();
    };
    let programmatic=false;
    function jump(){
        programmatic=true;
        stream.scrollTop=target*(stream.children[0].getBoundingClientRect().height+3);
        requestAnimationFrame(()=>{programmatic=false;});
        updateStream();
    }
    const resize=new ResizeObserver(()=>{if(ready && vertical && dialog.open) jump();});
    resize.observe(stream);
    function changeView(){
        stage.classList.toggle('vertical',vertical);
        mode.textContent=vertical?'Tek slayt':'Dikey oku';
        if(!vertical){
            for(const el of active) el.replaceChildren();
            active.clear();
        }
        fit();
        return go(target);
    }
    mode.onclick=()=>{vertical=!vertical;changeView();};
    function fit(){
        const percent = presenting ? 100 : Number(zoom.value);
        if(vertical){
            stream.style.setProperty('--width',percent+'%');
            get('[data-fit]').textContent = percent+'%';
            if(ready) jump();
            return;
        }
        const page = get('article canvas');
        page.style.cssText = 'width:'+percent+'%;height:'+percent+'%;max-width:none;max-height:none';
        stage.style.placeItems = percent>100?'start':'center';
        get('[data-fit]').textContent = percent+'%';
    }
    zoom.oninput = fit;
    get('[data-fit]').onclick = () => { zoom.value=100; fit(); };
    let observer;
    const queue = new Set();
    let busy = false;
    async function previews(){
        if(busy) return;
        busy = true;
        while(queue.size && dialog.open){
            const canvas = queue.values().next().value;
            queue.delete(canvas);
            try {
                await deck.renderSlide(Number(canvas.dataset.index),canvas,400);
                observer.unobserve(canvas);
            } catch { canvas.title='Önizleme yüklenemedi'; }
            await new Promise(resolve=>setTimeout(resolve,0));
        }
        busy=false;
    }
    let target = 0, shown = -1, rendering = false, ready = false;
    let presenting=false, previousVertical=false;
    function restoreReader(){
        if(!presenting) return;
        presenting=false;
        dialog.classList.remove('presenting');
        vertical=previousVertical;
        changeView();
        full.focus({preventScroll:true});
    }
    function exitShow(){
        if(document.fullscreenElement===stage) document.exitFullscreen().catch(restoreReader);
        else restoreReader();
    }
    full.onclick = async () => {
        if(!ready || presenting) return;
        previousVertical=vertical;
        vertical=false;
        presenting=true;
        dialog.classList.add('presenting');
        changeView();
        stage.scrollTo(0,0);
        stage.focus({preventScroll:true});
        if(document.fullscreenEnabled){
            try { await stage.requestFullscreen(); }
            catch { /* Keep the viewport presentation on unsupported devices. */ }
        }
    };
    stage.onfullscreenchange = () => {
        if(document.fullscreenElement!==stage) restoreReader();
    };
    dialog.oncancel = e => {
        if(presenting){e.preventDefault();exitShow();}
    };
    stage.onclick = e => {
        if(presenting && !e.target.closest('button')) go(target+1);
    };
    get('article button').onclick = exitShow;
    get('[data-close]').onclick = () => dialog.close();
    const exportPdf = get('[data-pdf]');
    let converting = false;
    exportPdf.onclick = async () => {
        if (!ready || converting) return;
        converting = exportPdf.disabled = true;
        const canvas = document.createElement('canvas');
        try {
            const {cx,cy}=deck.slideSize;
            const size=[cx/12700,cy/12700];
            const orientation=cx>=cy?'landscape':'portrait';
            const pdf=new window.jspdf.jsPDF({unit:'pt',format:size,orientation});
            const width=Math.round(1920*cx/Math.max(cx,cy));
            for(let i=0;i<deck.slideCount;i++){
                if(!dialog.open) return;
                message.textContent='PDF hazırlanıyor · '+(i+1)+' / '+deck.slideCount;
                await deck.renderSlide(i,canvas,width);
                if(i) pdf.addPage(size,orientation);
                pdf.addImage(canvas.toDataURL('image/jpeg',.94),'JPEG',0,0,...size);
                await new Promise(resolve=>setTimeout(resolve,0));
            }
            if(!dialog.open) return;
            const download=document.createElement('a');
            download.href=URL.createObjectURL(pdf.output('blob'));
            download.download=file.name.replace(/\.pptx$/i,'')+'.pdf';
            dialog.append(download);
            download.click();
            download.remove();
            setTimeout(()=>URL.revokeObjectURL(download.href),60000);
            message.textContent='PDF hazır · '+deck.slideCount+' sayfa';
        } catch {
            message.textContent='PDF oluşturulamadı. Tekrar deneyin.';
        } finally {
            canvas.width=canvas.height=0;
            converting=exportPdf.disabled=false;
            setTimeout(()=>{if(!converting && message.textContent.startsWith('PDF')) message.textContent='';},3500);
        }
    };
    dialog.onclose = () => {
        resize.disconnect(); active.clear(); observer?.disconnect();
        queue.clear();
        URL.revokeObjectURL(link.href);
        if (ready && !rendering) deck.destroy();
        dialog.remove();
    };
    function syncPosition(){
        mark();
        select.value = String(target);
    }
    async function go(index) {
        if (!ready || !dialog.open) return;
        target = Math.min(deck.slideCount-1, Math.max(0,index));
        syncPosition();
        if(vertical) return jump();
        if (rendering) return;
        rendering = true;
        try {
            while (dialog.open && !vertical && target !== shown) {
                const i = target;
                message.textContent = 'Slayt ' + (i+1) + ' açılıyor…';
                const canvas = document.createElement('canvas');
                const ratio = deck.slideSize.cy / deck.slideSize.cx;
                await deck.renderSlide(i,canvas,Math.round(2048/Math.max(1,ratio)));
                if (!dialog.open) break;
                shown = i;
                get('article canvas').replaceWith(canvas);
                fit();
                message.textContent = '';
            }
        } catch {
            shown = -1;
            get('article canvas').hidden = true;
            message.textContent = 'Slayt görüntülenemedi. Orijinal dosyayı PowerPoint ile açabilirsiniz.';
        } finally {
            rendering = false;
            if (!dialog.open) deck.destroy();
        }
    }
    select.onchange = () => go(Number(select.value));
    dialog.onkeydown = e => {
        e.stopPropagation();
        if(presenting && e.key==='Enter' && !e.target.closest('button')){
            e.preventDefault();
            if(!e.repeat) go(target+1);
            return;
        }
        if (e.target === select || e.target === zoom) return;
        const step = {ArrowLeft:-1,ArrowRight:1,PageUp:-1,PageDown:1}[e.key];
        if (step) { e.preventDefault(); go(target+step); }
    };
    let start;
    stage.ontouchstart = e => { start = e.touches.length===1 ? e.touches[0].clientX : null; };
    stage.ontouchend = e => {
        if (vertical || start == null) return;
        const dx = e.changedTouches[0].clientX-start;
        if(Math.abs(dx)>60) go(target-Math.sign(dx));
        start = null;
    };
    document.body.append(dialog);
    dialog.showModal();
    try {
        await deck.load(file);
        if (!dialog.open) return deck.destroy();
        if (!deck.slideCount) throw Error('Empty deck');
        for(let i=0;i<deck.slideCount;i++) select.add(new Option((i+1)+' / '+deck.slideCount,i));
        observer = new IntersectionObserver(entries=>{
            for(const entry of entries) {
                if(entry.isIntersecting) queue.add(entry.target);
                else queue.delete(entry.target);
            }
            previews();
        },{root:rail,rootMargin:'320px'});
        for(let i=0;i<deck.slideCount;i++){
            const row=document.createElement('button'), label=document.createElement('span'), thumb=document.createElement('canvas');
            label.textContent=i+1;
            thumb.dataset.index=i;
            thumb.width=400;
            thumb.height=Math.round(400*deck.slideSize.cy/deck.slideSize.cx);
            row.setAttribute('aria-label','Slayt '+(i+1));
            row.onclick=()=>{ if(mobile.matches) rail.hidden=true; go(i); };
            row.append(label,thumb);
            const section=document.createElement('section');
            section.dataset.number=String(i+1);
            section.style.width='var(--width,100%)';
            section.style.aspectRatio=String(deck.slideSize.cx/deck.slideSize.cy);
            section.setAttribute('aria-label','Slayt '+(i+1));
            stream.append(section);
            rail.append(row);
            observer.observe(thumb);
        }
        target = Math.min(initialSlide, deck.slideCount-1);
        ready = true;
        full.disabled=false;
        exportPdf.disabled=false;
        mode.disabled=false;
        message.textContent='';
        await changeView();
    } catch {
        deck.destroy();
        message.textContent = 'Sunum açılamadı. Dosyanın geçerli bir PPTX olduğunu kontrol edin.';
    }
}
