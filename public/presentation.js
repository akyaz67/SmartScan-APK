import { PptxRenderer } from './vendor/pptx-browser.js';

export async function openPresentation(file, toStudio) {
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
    </style>
    <header><b>PPTX</b><strong></strong><a>Orijinali indir</a><button data-studio>Stüdyoya aktar</button><button data-close>Kapat</button></header>
    <article><canvas></canvas><output role="status">Sunum açılıyor…</output><button>Tam ekrandan çık</button></article>
    <footer><button data-back disabled>‹ Önceki</button><select aria-label="Slayta git"></select><button data-next disabled>Sonraki ›</button><button data-full>Tam ekran</button></footer>`;
    const get = selector => dialog.querySelector(selector);
    const deck = new PptxRenderer();
    const link = get('a'), select = get('select'), stage = get('article'), message = get('output');
    const prev = get('[data-back]'), next = get('[data-next]'), full = get('[data-full]');
    link.href = URL.createObjectURL(file);
    link.download = get('strong').textContent = file.name;
    let target = 0, shown = -1, rendering = false, ready = false;
    const syncFull = () => full.textContent = document.fullscreenElement === stage ? 'Küçült' : 'Tam ekran';
    full.hidden = !document.fullscreenEnabled;
    full.onclick = async () => {
        try {
            if (document.fullscreenElement === stage) await document.exitFullscreen();
            else await stage.requestFullscreen();
        } catch { message.textContent = 'Tam ekran açılamadı.'; }
    };
    stage.onfullscreenchange = syncFull;
    stage.ondblclick = () => full.click();
    get("article button").onclick = () => document.exitFullscreen();
    get('[data-close]').onclick = () => dialog.close();
    get('[data-studio]').onclick = () => {
        dialog.close();
        toStudio(file);
    };
    dialog.onclose = () => {
        URL.revokeObjectURL(link.href);
        if (ready && !rendering) deck.destroy();
        dialog.remove();
    };
    async function go(index) {
        if (!ready || !dialog.open) return;
        target = Math.min(deck.slideCount-1, Math.max(0,index));
        select.value = String(target);
        prev.disabled = target === 0;
        next.disabled = target === deck.slideCount-1;
        if (rendering) return;
        rendering = true;
        try {
            while (dialog.open && target !== shown) {
                const i = target;
                message.textContent = 'Slayt ' + (i+1) + ' açılıyor…';
                const canvas = document.createElement('canvas');
                const ratio = deck.slideSize.cy / deck.slideSize.cx;
                await deck.renderSlide(i,canvas,Math.round(2048/Math.max(1,ratio)));
                if (!dialog.open) break;
                shown = i;
                get('canvas').replaceWith(canvas);
                message.textContent = '';
            }
        } catch {
            shown = -1;
            get('canvas').hidden = true;
            message.textContent = 'Slayt görüntülenemedi. Orijinal dosyayı PowerPoint ile açabilirsiniz.';
        } finally {
            rendering = false;
            if (!dialog.open) deck.destroy();
        }
    }
    prev.onclick = () => go(target-1);
    next.onclick = () => go(target+1);
    select.onchange = () => go(Number(select.value));
    dialog.onkeydown = e => {
        e.stopPropagation();
        if (e.target === select) return;
        const step = {ArrowLeft:-1,ArrowRight:1,PageUp:-1,PageDown:1}[e.key];
        if (step) { e.preventDefault(); go(target+step); }
    };
    let start;
    stage.ontouchstart = e => { start = e.touches.length===1 ? e.touches[0].clientX : null; };
    stage.ontouchend = e => {
        if (start == null) return;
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
        ready = true;
        await go(0);
    } catch {
        deck.destroy();
        message.textContent = 'Sunum açılamadı. Dosyanın geçerli bir PPTX olduğunu kontrol edin.';
    }
}
