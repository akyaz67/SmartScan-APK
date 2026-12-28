// @zxing/library 0.21.3 UMD, Apache-2.0 (vendor/zxing-LICENSE.txt).
const CameraModes = (() => {
    const el = id => document.getElementById(id);
    const video = el('cameraVideo'), bar = el('captureModes'), book = el('bookScan');
    const hint = el('cameraStatusHint'), frame = el('captureGuide'), result = el('codeResult');
    const labels = {document:'Belge',batch:'Toplu',book:'Kitap',identity:'Kimlik',passport:'Pasaport',board:'Beyaz tahta',ocr:'OCR',code:'QR / Barkod'};
    let mode, front, target;
    const ratios = {identity:85.6/53.98,passport:125/88};
    function select(key) {
        ScanQuality.reset();
        mode = key;
        el('modeTitle').textContent = labels[key];
        lastShot=null;
        front = null;
        result.hidden = true;
        result.querySelector('textarea').value = '';
        frame.hidden = !ratios[key];
        el('retryFace').hidden = true;
        el('autoCaptureScanToggle').parentElement.style.display = ratios[key] || key==='code' ? 'none' : '';
        el('batchCountBadge').parentElement.hidden = !['batch','book'].includes(key);
        if (book.checked !== (key==='book')) {
            book.checked = key==='book';
            book.dispatchEvent(new Event('change'));
        }
        el('batchScanToggle').checked = key==='batch'||key==='book';
        for (const btn of bar.children) {
            const selected = btn.dataset.mode===key;
            btn.setAttribute('aria-pressed',selected);
            if (selected) bar.scrollLeft=btn.offsetLeft-(bar.clientWidth-btn.offsetWidth)/2;
        }
        hint.textContent = key==='identity' ? (target==='back'?'Arka':'Ön')+' yüzü çerçeveye yerleştirin'
            : key==='passport'?'Fotoğraflı sayfayı çerçeveye yerleştirin'
            : key==='code'?'Kodu ortalayın ve çekim tuşuna basın':'Belgeyi kadraja hizalayın';
        stopCameraEdgeDetectionLoop();
        if (cameraStream) startCameraEdgeDetectionLoop();
    }
    for (const [key,label] of Object.entries(labels)) {
        const btn = document.createElement('button');
        btn.type='button';
        btn.dataset.mode=key;
        btn.textContent=label;
        btn.onclick=()=>{ if (!isCapturingFrame) select(key); };
        bar.append(btn);
    }
    let touch;
    video.addEventListener('touchstart', e => {
        touch = e.touches.length===1 ? e.touches[0] : null;
    }, {passive:true});
    video.addEventListener('touchend', e => {
        if (!touch || target || isCapturingFrame) return;
        const dx=e.changedTouches[0].clientX-touch.clientX;
        const dy=e.changedTouches[0].clientY-touch.clientY;
        touch=null;
        if (Math.abs(dx)<50 || Math.abs(dx)<Math.abs(dy)*1.5) return;
        const keys=Object.keys(labels);
        const next=keys[keys.indexOf(mode)-Math.sign(dx)];
        if (next) select(next);
    }, {passive:true});
    el('retryFace').onclick=()=>select('identity');
    result.querySelector('button').onclick=async () => {
        const text=result.querySelector('textarea');
        try { await navigator.clipboard.writeText(text.value); hint.textContent='Kopyalandı'; }
        catch { text.select(); hint.textContent='Metni basılı tutarak kopyalayın'; }
    };
    // The video uses object-fit: contain. Compute both preview and crop in source pixels.
    function bounds(w,h) {
        const ratio=ratios[mode];
        const width=Math.min(w*.91,h*.82*ratio), height=width/ratio;
        return [(w-width)/2,(h-height)/2,width,height];
    }
    function guide(v) {
        if (!ratios[mode]) return mode==='code';
        const scale=Math.min(v.clientWidth/v.videoWidth,v.clientHeight/v.videoHeight);
        const [,,w,h]=bounds(v.videoWidth,v.videoHeight);
        frame.style.width=w*scale+'px';
        frame.style.height=h*scale+'px';
        return true;
    }
    function canvas(w,h) {
        const c=document.createElement('canvas');
        c.width=Math.round(w); c.height=Math.round(h);
        return c;
    }
    // Confirm four continuous edges on the actual shot. Text alone can also
    // produce a large bounding quadrilateral in the low resolution preview.
    function paper(source) {
        const scale=Math.min(1,400/Math.max(source.width,source.height));
        const probe=canvas(source.width*scale,source.height*scale);
        const {width:w,height:h}=probe;
        const ctx=probe.getContext('2d');
        ctx.drawImage(source,0,0,w,h);
        const pixels=ctx.getImageData(0,0,w,h).data;
        const quad=detectQuadFromPixels(pixels,w,h);
        if (!quad) return null;
        const gray=(x,y)=>{
            const i=4*(Math.round(y)*w+Math.round(x));
            return (pixels[i]+2*pixels[i+1]+pixels[i+2])/4;
        };
        for (let k=0;k<4;k++) {
            const a=quad[k], b=quad[(k+1)%4];
            const dx=(b.x-a.x)*w, dy=(b.y-a.y)*h, len=Math.hypot(dx,dy);
            if (len<Math.min(w,h)*0.22) return null;
            const nx=-dy*3/len, ny=dx*3/len;
            let matches=0;
            for (let j=1;j<=20;j++) {
                const x=a.x*w+dx*j/21, y=a.y*h+dy*j/21;
                if (Math.abs(gray(x+nx,y+ny)-gray(x-nx,y-ny))>24) matches++;
            }
            if (matches<13) return null;
        }
        return quad;
    }
    let lastShot, nextProbe=0;
    function remember() {
        if (mode!=='batch') return;
        const sample=canvas(96,96);
        const ctx=sample.getContext('2d');
        ctx.drawImage(video,0,0,96,96);
        lastShot=ctx.getImageData(0,0,96,96).data;
    }
    function waiting(v,ts) {
        if (mode==='code' && result.hidden && ts>nextProbe && window.ZXing) {
            nextProbe=ts+850;
            const scale=Math.min(1,800/Math.max(v.videoWidth,v.videoHeight));
            const c=canvas(v.videoWidth*scale,v.videoHeight*scale);
            c.getContext('2d').drawImage(v,0,0,c.width,c.height);
            readCode(c,true);
        }
        if (!lastShot) return false;
        const sample=canvas(96,96);
        const ctx=sample.getContext('2d');
        ctx.drawImage(v,0,0,96,96);
        const now=ctx.getImageData(0,0,96,96).data;
        let changed=0;
        for (let i=1;i<now.length;i+=4) if (Math.abs(now[i]-lastShot[i])>35) changed++;
        if (changed>550) { lastShot=null; return false; }
        hint.textContent='Sayfayı değiştirin veya tekrar çekmek için dokunun';
        return true;
    }
    function readCode(source,quiet=false) {
        const scale=Math.min(1,1600/Math.max(source.width,source.height));
        const c=canvas(source.width*scale,source.height*scale);
        c.getContext('2d').drawImage(source,0,0,c.width,c.height);
        result.hidden=true;
        try {
            const bitmap=new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(new ZXing.HTMLCanvasElementLuminanceSource(c)));
            const value=new ZXing.MultiFormatReader().decode(bitmap).getText();
            result.querySelector('textarea').value=value;
            result.hidden=false;
            hint.textContent='Kod okundu';
        } catch {
            if (!quiet) hint.textContent='Kod okunamadı. Yaklaştırıp tekrar çekin.';
        }
    }
    async function capture(source) {
        if(mode==='code') { readCode(source); return null; }
        if(!ratios[mode]) return source;
        const [x,y,w,h]=bounds(source.width,source.height);
        const card=canvas(w,h);
        // Only rectify a card if all four verified corners surround the guide.
        const quad=paper(source);
        const guideCorners=[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
        const aligned=quad && quad.every((p,i)=>
            Math.abs(p.x*source.width-guideCorners[i][0])<w*0.12 &&
            Math.abs(p.y*source.height-guideCorners[i][1])<h*0.12);
        const stream=cameraStream;
        const corrected=aligned && await warpPerspectiveToImage(source,quad);
        if (stream!==cameraStream) return null;
        const cardCtx=card.getContext('2d');
        if (corrected) cardCtx.drawImage(corrected,0,0,card.width,card.height);
        else cardCtx.drawImage(source,x,y,w,h,0,0,card.width,card.height);
        if(mode==='passport'||target) return card;
        if(!front) {
            front=card;
            hint.textContent='Şimdi arka yüzü çekin';
            el('retryFace').hidden=false;
            return null;
        }
        const sheet=canvas(1680,2376), ctx=sheet.getContext('2d');
        ctx.fillStyle='white';
        ctx.fillRect(0,0,sheet.width,sheet.height);
        [front,card].forEach((side,i)=>ctx.drawImage(side,498,650+i*620,684,432));
        return sheet;
    }
    return {paper,remember,waiting,guide,capture,get mode(){return mode;},
        open(face) {
            target=face;
            bar.hidden=!!face;
            select(face?'identity':'document');
        },
        clear() {
            lastShot=null;
            front=null;
            result.querySelector('textarea').value='';
            result.hidden=true;
        }
    };
})();
