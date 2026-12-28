const NeuralScan=(()=>{
    const results=new WeakMap();
    const button=document.getElementById('neuralScan');
    const status=document.getElementById('neuralStatus');
    let cancel;
    function process(source) {
        return new Promise((resolve,reject)=>{
            const scale=Math.min(1,1600/Math.max(source.width,source.height));
            const canvas=document.createElement('canvas');
            canvas.width=Math.max(1,Math.round(source.width*scale));
            canvas.height=Math.max(1,Math.round(source.height*scale));
            const ctx=canvas.getContext('2d');
            ctx.drawImage(source,0,0,canvas.width,canvas.height);
            const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
            const worker=new Worker('./public/neural-worker.js?v=1');
            const timer=setTimeout(()=>finish(false),30000);
            function finish(ok) {
                clearTimeout(timer);
                worker.terminate();
                cancel=null;
                if(ok) resolve(canvas); else reject(Error('ONNX'));
            }
            cancel=()=>finish(false);
            worker.onerror=()=>finish(false);
            worker.onmessage=({data})=>{
                if(data.error) return finish(false);
                ctx.putImageData(data,0,0);
                finish(true);
            };
            worker.postMessage(pixels,[pixels.data.buffer]);
        });
    }
    function reset() {
        cancel?.();
        button.textContent='✦ Yapay zekâ ile netleştir';
        status.textContent='';
    }
    button.onclick=async ()=>{
        if(cancel) return reset();
        const page=pages[activePageIndex];
        if(!page) return;
        const source=page.originalImg;
        if(results.has(source)) return apply(page);
        button.textContent='İptal et';
        status.textContent='Sayfa cihazda işleniyor…';
        try {
            const output=await process(source);
            if(page!==pages[activePageIndex] || page.originalImg!==source) return;
            results.set(source,output);
            apply(page);
        } catch {
            if(status.textContent) {
                reset();
                status.textContent='Model yüklenemedi veya zaman aşımına uğradı. Önceki görüntü korundu.';
            }
        }
    };
    function apply(page) {
        if(page.filter!=='neural') {
            page.filter='neural';
            cachedBaseState={key:'',canvas:null};
            pushPageHistory(page);
        }
        loadActivePageToEditor();
    }
    function sync(page) {
        reset();
        if(page.filter==='neural' && !results.has(page.originalImg)) page.filter='original';
        button.setAttribute('aria-pressed',String(page.filter==='neural'));
        if(page.filter==='neural') status.textContent='Uygulandı. Karşılaştırmak için Orijinal’e dokunun.';
    }
    return {sync,image:page=>page.filter==='neural' ? results.get(page.originalImg)||page.originalImg : page.originalImg};
})();
