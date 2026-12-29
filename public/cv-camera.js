const CameraCV=(()=>{
    let worker, ready=false, disabled=false, next=0, startup, idle;
    const pending=new Map();
    function stop(failed=false) {
        clearTimeout(startup);
        clearTimeout(idle);
        worker?.terminate();
        worker=null;
        ready=false;
        disabled=failed;
        for(const job of pending.values()) { clearTimeout(job.timer); job.resolve(null); }
        pending.clear();
    }
    function open() {
        clearTimeout(idle);
        if(worker || disabled || !window.WebAssembly || !window.Worker) return;
        try {
            worker=new Worker('./public/cv-worker.js?v=1');
            startup=setTimeout(()=>stop(true),15000);
            worker.onerror=()=>stop(true);
            worker.onmessage=({data})=>{
                if(data.ready) { clearTimeout(startup); ready=true; return; }
                if(data.error) { stop(true); return; }
                const job=pending.get(data.id);
                if(!job) return;
                clearTimeout(job.timer);
                pending.delete(data.id);
                job.resolve(data);
            };
        } catch { stop(true); }
    }
    async function scan(source,preview=false) {
        if(!ready || (preview && pending.size)) return null;
        try {
            const w=source.videoWidth||source.width, h=source.videoHeight||source.height;
            const scale=Math.min(1,(preview?360:4032)/Math.max(w,h));
            const c=document.createElement('canvas');
            c.width=Math.round(w*scale); c.height=Math.round(h*scale);
            const ctx=c.getContext('2d');
            ctx.drawImage(source,0,0,c.width,c.height);
            const pixels=ctx.getImageData(0,0,c.width,c.height);
            const id=++next;
            const response=await new Promise(resolve=>{
                const timer=setTimeout(()=>stop(true),preview?160:3000);
                pending.set(id,{resolve,timer});
                worker.postMessage({id,pixels,preview},[pixels.data.buffer]);
            });
            if(!response?.image) return response;
            c.width=response.image.width; c.height=response.image.height;
            ctx.putImageData(response.image,0,0);
            return {corners:response.corners,image:c};
        } catch { stop(true); return null; }
    }
    return {open,scan,get ready(){return ready;},close(){
        if(worker) idle=setTimeout(()=>stop(),45000);
    }};
})();
