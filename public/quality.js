// Low-resolution live checks. Warnings never disable the manual shutter.
const ScanQuality = (() => {
    const badge=document.getElementById('scanAdvice');
    const suggest=document.getElementById('suggestMode');
    const canvas=document.createElement('canvas');
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    let previous, last=0, warning='', candidate='', hits=0;
    function reset() {
        last=0; previous=null; hits=0; candidate=warning='';
        badge.hidden=suggest.hidden=true;
    }
    function inspect(source) {
        const width=source.videoWidth||source.width, height=source.videoHeight||source.height;
        const scale=Math.min(1,480/Math.max(width,height));
        const w=canvas.width=Math.round(width*scale), h=canvas.height=Math.round(height*scale);
        ctx.drawImage(source,0,0,w,h);
        const data=ctx.getImageData(0,0,w,h).data;
        const gray=new Uint8Array(w*h), columns=new Float32Array(w);
        const tiles=new Uint32Array(144);
        let light=0, white=0, sharp=0, gradients=0, motion=0;
        for(let i=0;i<gray.length;i++) {
            const g=gray[i]=(data[4*i]+2*data[4*i+1]+data[4*i+2])>>2;
            light+=g;
            if(g>=252) {
                white++;
                tiles[Math.floor(i%w*12/w)+12*Math.floor(Math.floor(i/w)*12/h)]++;
            }
            columns[i%w]+=g/h;
            if(previous?.length===gray.length) motion+=Math.abs(g-previous[i]);
        }
        previous=gray;
        for(let y=Math.floor(h*.12);y<h*.88;y++) for(let x=Math.floor(w*.12);x<w*.88;x++) {
            const i=y*w+x;
            const diff=Math.max(Math.abs(gray[i]-gray[i+1]),Math.abs(gray[i]-gray[i+w]));
            if(diff>6) gradients++;
            if(diff>42) sharp++;
        }
        const n=w*h, mean=light/n;
        let hotspot=false;
        for(let i=13;i<131;i++) {
            if(i%12===0 || i%12===11) continue;
            if(tiles[i]>.65*n/144 && [i-1,i+1,i-12,i+12].some(k=>tiles[k]<.2*n/144)) hotspot=true;
        }
        const issue=mean<54?'Işık yetersiz · Aydınlatmayı artırın':
            motion/n>16?'Hareket var · Sabit tutun':
            gradients>n*.007 && sharp<gradients*.045?'Görüntü bulanık · Netlemek için uzaklığı değiştirin':
            hotspot && white/n<.22 && white/n>.006 && mean>115?'Parlama olabilir · Açıyı değiştirin':'';
        let type='';
        if(w>h*1.12 && mean>110) {
            const offset=Math.floor(.095*w);
            for(let x=Math.floor(.39*w);x<.61*w;x++) {
                if(Math.min(columns[x-offset],columns[x+offset])-columns[x]>52 &&
                    Math.min(columns[x-1],columns[x+1])<columns[x]+22) { type='book'; break; }
            }
        }
        if(!type) {
            const quad=CameraModes.paper(canvas);
            if(quad) {
                const length=(a,b)=>Math.hypot((a.x-b.x)*w,(a.y-b.y)*h);
                const [a,b,c,d]=quad;
                const ratio=(length(a,b)+length(d,c))/(length(a,d)+length(b,c));
                if(ratio>1.53 && ratio<1.66) type='identity';
                if(ratio>1.38 && ratio<1.46) type='passport';
            }
        }
        return {issue,type};
    }
    function tick(video,ts,mode) {
        if(mode==='code') return;
        if(ts-last<340) return;
        last=ts;
        const {issue,type}=inspect(video);
        warning=issue;
        badge.textContent=issue;
        badge.hidden=!issue;
        hits=type===candidate?hits+1:1;
        candidate=type;
        suggest.hidden=!!issue || mode!=='document' || !type || hits<2;
        if(!suggest.hidden) {
            suggest.textContent=({book:'Kitap',identity:'Kimlik',passport:'Pasaport'})[type]+' olabilir · Moda geç';
            suggest.onclick=()=>document.querySelector('#captureModes [data-mode="'+type+'"]').click();
        }
    }
    function blocked() { return !!warning || !suggest.hidden; }
    return {tick,blocked,reset,inspect};
})();
