(() => {
    const section = document.getElementById('recentPdfs');
    section.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <h1 class="font-display font-bold text-xl">PDF Okuyucu</h1>
        <button class="rp-open">＋ PDF Aç</button>
      </div>
      <p class="text-xs leading-relaxed text-slate-500 my-4">Son 20 PDF’nin bir kopyası ve kaldığınız sayfa bu tarayıcıda saklanır. Listeden kaldırmak asıl dosyayı silmez.</p>
      <input hidden type="file" accept=".pdf,application/pdf">
      <div role="status"></div><div class="rp-list"></div>`;
    const dialog = document.createElement('dialog');
    dialog.id = 'rp-reader';
    dialog.innerHTML = `<header><button aria-label="Okuyucuyu kapat">←</button><strong></strong>
      <button aria-label="Uzaklaştır">−</button><button aria-label="Yakınlaştır">＋</button></header>
      <div role="status"></div><div class="rp-scroll" tabindex="0"><div></div></div>
      <footer><input type="number" min="1" aria-label="Sayfaya git"> / <span></span></footer>`;
    document.body.append(dialog);
    const input = section.querySelector('input'), list = section.querySelector('.rp-list');
    const status = section.querySelector('[role=status]');
    const view = dialog.querySelector('.rp-scroll'), stack = view.firstElementChild;
    const field = dialog.querySelector('input'), notice = dialog.querySelector('[role=status]');
    const owner = () => fbAuth?.currentUser?.uid || 'guest';
    let database, active, revision = 0;

    function db() {
        return database ||= new Promise((resolve,reject) => {
            const req = indexedDB.open('smartscan-pdf-reader',1);
            req.onupgradeneeded = () => {
                req.result.createObjectStore('info',{keyPath:'id'}).createIndex('owner','owner');
                req.result.createObjectStore('files');
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
    }
    function read(req) {
        return new Promise((resolve,reject) => {
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
    }
    async function records(uid) {
        const store = (await db()).transaction('info').objectStore('info');
        return (await read(store.index('owner').getAll(uid))).sort((a,b)=>b.time-a.time);
    }
    async function write(info,file,remove=[]) {
        const tx = (await db()).transaction(['info','files'],'readwrite');
        const meta = tx.objectStore('info'), files = tx.objectStore('files');
        if (info) meta.put(info);
        if (file) files.put(file,info.id);
        for (const id of remove) { meta.delete(id); files.delete(id); }
        return new Promise((resolve,reject) => {
            tx.oncomplete = resolve;
            tx.onabort = () => reject(tx.error);
        });
    }
    async function refresh() {
        const version = ++revision, uid = owner();
        list.replaceChildren();
        status.textContent = '';
        try {
            const items = await records(uid);
            if (uid !== owner() || version !== revision) return;
            if (!items.length) status.textContent = 'Henüz PDF açmadınız. Başlamak için PDF Aç’a dokunun.';
            for (const item of items) {
                const row = document.createElement('div');
                row.innerHTML = `<button class="rp-item"><b>PDF</b><div><strong></strong><small></small><progress></progress></div></button>
                    <button class="rp-remove" title="Listeden kaldır">×</button>`;
                row.querySelector('strong').textContent = item.name;
                row.querySelector('small').textContent = 'Sayfa '+item.page+' / '+item.total+' · '+new Date(item.time).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'});
                row.querySelector('progress').value = item.page/item.total;
                row.firstElementChild.onclick = () => openPdf(null,item);
                row.lastElementChild.setAttribute('aria-label',item.name+' listeden kaldır');
                row.lastElementChild.onclick = async () => {
                    if (owner() !== uid || !confirm('“'+item.name+'” ve yerel okuma kaydı listeden kaldırılsın mı?')) return;
                    try { await write(null,null,[item.id]); refresh(); }
                    catch { status.textContent = 'Kayıt kaldırılamadı.'; }
                };
                list.append(row);
            }
        } catch { status.textContent = 'Geçmiş kullanılamıyor. PDF açarak okumaya devam edebilirsiniz.'; }
    }
    function save(s) {
        if (!s.saved) return;
        write({...s.info}).catch(()=>{ if(active===s) notice.textContent='Sayfa kaydedilemedi.'; });
    }
    function close() {
        const s = active;
        if (!s) return;
        active = null;
        clearTimeout(s.timer);
        s.observer?.disconnect();
        s.task?.destroy().catch(()=>{});
        stack.replaceChildren();
        dialog.close();
        save(s);
        refresh();
    }
    function jump(n) {
        const s = active;
        if (!s?.info) return;
        const page = Math.max(1,Math.min(s.info.total,Math.round(n)||1));
        stack.style.paddingBottom = Math.max(0,view.clientHeight-stack.lastElementChild.offsetHeight)+"px";
        view.scrollTop = stack.children[page-1].offsetTop;
        field.value = page;
        s.info.page = page;
    }
    function observe(s) {
        s.observer?.disconnect();
        const observer = s.observer = new IntersectionObserver(entries => {
            if (s !== active || s.observer !== observer) return;
            for (const {target:box,isIntersecting} of entries) {
                if (!isIntersecting) {
                    box.renderTask?.cancel();
                    box.replaceChildren();
                } else if (!box.childElementCount) draw(s,box);
            }
        },{root:view, rootMargin:'400px 0px'});
        for (const box of stack.children) observer.observe(box);
    }
    async function draw(s,box) {
        const canvas = document.createElement('canvas');
        box.replaceChildren(canvas);
        try {
            const page = await s.pdf.getPage(+box.dataset.page);
            if (!canvas.isConnected || active !== s) return;
            const base = page.getViewport({scale:1});
            box.style.aspectRatio = base.width+'/'+base.height;
            const scale = Math.min(box.clientWidth*Math.min(devicePixelRatio,2)/base.width,Math.sqrt(5000000/(base.width*base.height)));
            const viewport = page.getViewport({scale});
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            box.renderTask = page.render({canvasContext:canvas.getContext('2d'),viewport});
            await box.renderTask.promise;
        } catch {
            if (canvas.isConnected) box.textContent = 'Bu sayfa görüntülenemedi.';
        }
    }
    async function openPdf(file,item) {
        if (active || (item && item.owner!==owner())) return;
        const uid = owner(), s = active = {};
        notice.textContent = 'PDF açılıyor…';
        dialog.querySelector('strong').textContent = file?.name || item.name;
        field.value = 1;
        dialog.querySelector('span').textContent = '…';
        dialog.showModal();
        pushAppBackStep('pdf-reader');
        try {
            const blob = file || await read((await db()).transaction('files').objectStore('files').get(item.id));
            const bytes = await blob.arrayBuffer();
            const digest = await crypto.subtle.digest("SHA-256",bytes);
            if (active!==s) return;
            s.task = pdfjsLib.getDocument({data:bytes,isEvalSupported:false});
            s.pdf = await s.task.promise;
            const first = (await s.pdf.getPage(1)).getViewport({scale:1});
            const id = uid+':'+Array.from(new Uint8Array(digest)).join('-');
            const items = await records(uid).catch(()=>[]);
            if (active!==s) return;
            if (owner()!==uid) return close();
            const total = s.pdf.numPages;
            s.info = {id,owner:uid,name:file?.name||item.name,total,time:Date.now(),page:items.find(x=>x.id===id)?.page||1};
            field.max = total;
            dialog.querySelector('span').textContent = total;
            s.zoom = 1;
            stack.style.width = '100%';
            for (let i=1;i<=total;i++) {
                const box = document.createElement('div');
                box.dataset.page = i;
                box.style.aspectRatio = first.width+'/'+first.height;
                stack.append(box);
            }
            notice.textContent = '';
            jump(s.info.page);
            observe(s);
            view.focus({preventScroll:true});
            try {
                await write(s.info,file,items.filter(x=>x.id!==id).slice(19).map(x=>x.id));
                s.saved = true;
                if (active!==s) refresh();
            } catch {
                if (active===s) notice.textContent = 'Cihazda saklanamadı. Bu oturumda okuyabilirsiniz.';
            }
        } catch (err) {
            if (active===s) notice.textContent = err.name==='PasswordException' ? 'Şifreli PDF desteklenmiyor.' : 'PDF açılamadı. Dosyayı kontrol edin.';
        }
    }
    view.onscroll = () => {
        const s = active;
        if (!s?.info) return;
        let lo=0, hi=stack.children.length;
        while (lo+1<hi) {
            const mid = (lo+hi)>>1;
            if (stack.children[mid].offsetTop <= view.scrollTop+Math.min(view.clientHeight*0.25,stack.children[0].clientHeight*0.45)) lo=mid;
            else hi=mid;
        }
        if (s.info.page===lo+1) return;
        s.info.page = lo+1;
        if (document.activeElement!==field) field.value = lo+1;
        clearTimeout(s.timer);
        s.timer=setTimeout(()=>save(s),400);
    };
    field.onchange = () => jump(+field.value);
    field.onkeydown = e => { if(e.key==='Enter') field.blur(); };
    const [back,minus,plus] = dialog.querySelectorAll('button');
    back.onclick = () => history.state?.smartscanStep==='pdf-reader' ? history.back() : close();
    dialog.oncancel = e => { e.preventDefault(); back.click(); };
    for (const btn of [minus,plus]) btn.onclick = () => {
        const s=active;
        if (!s?.info) return;
        s.zoom=Math.max(0.75,Math.min(3,s.zoom+(btn===plus?0.25:-0.25)));
        stack.style.width = s.zoom*100+'%';
        for (const box of stack.children) { box.renderTask?.cancel(); box.replaceChildren(); }
        jump(s.info.page);
        observe(s);
    };
    section.querySelector('button').onclick = () => input.click();
    input.onchange = () => {
        const file=input.files[0];
        input.value='';
        if (file) openPdf(file);
    };
    window.pdfShelf = {refresh,close,dialog};
})();
