// Sample a light paper background separately from the darker printed rows.
const BookScan = (() => {
    const byId = id => document.getElementById(id);
    const toggle = byId('bookScan');
    const batch = byId('batchScanToggle');
    const slider = byId('bookDivider');
    let last, previous, moving, stable, savedBatch, manual;

    function reset() {
        last = previous = null;
        stable = moving = 0;
        manual = false;
        slider.value = 50;
    }

    function mode() {
        reset();
        if (toggle.checked) {
            savedBatch = batch.checked;
            batch.checked = true;
        } else batch.checked = savedBatch;
        batch.disabled = toggle.checked;
        byId('bookTools').hidden = !toggle.checked;
        stopCameraEdgeDetectionLoop();
        if (cameraStream) startCameraEdgeDetectionLoop();
    }
    toggle.onchange = mode;
    slider.oninput = () => { manual = true; stable = 0; };
    byId('bookFind').onclick = () => { manual = false; stable = 0; };

    const precision = byId('bookPrecision');
    precision.onchange = () => { stable = 0; };

    // Refine the coarse estimate within a narrow strip at native horizontal resolution.
    function refine(source, fraction) {
        const width = source.videoWidth || source.width;
        const radius = Math.max(1, Math.round(width / 100));
        const start = Math.round(width * fraction) - radius;
        const strip = document.createElement('canvas');
        strip.width = radius * 2 + 1;
        strip.height = 96;
        const ctx = strip.getContext('2d');
        ctx.drawImage(source,start,0,strip.width,source.videoHeight || source.height,0,0,strip.width,96);
        const pixels = ctx.getImageData(0,0,strip.width,96).data;
        let best = Infinity, axis = radius;
        for (let x=0; x<strip.width; x++) {
            let sum = 0;
            for (let i=x*4; i<pixels.length; i+=strip.width*4) sum += pixels[i+1];
            const score = sum/96 + 5*Math.abs(x-radius)/radius;
            if (score < best) { best = score; axis = x; }
        }
        return (start+axis)/width;
    }

    function analyze(source) {
        const w = 240, h = 144;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(source, 0, 0, w, h);
        const pixels = ctx.getImageData(0, 0, w, h).data;
        const gray = new Uint8Array(w*h);
        const paper = [], top = [], bottom = [];
        for (let i=0; i<gray.length; i++)
            gray[i] = (pixels[4*i]+2*pixels[4*i+1]+pixels[4*i+2])/4;
        for (let x=0; x<w; x++) {
            const column = [];
            for (let y=0; y<h; y++) column.push(gray[y*w+x]);
            const light = column.slice().sort((a,b)=>a-b)[115];
            paper.push(light);
            const bright = v => v > light * .77;
            top.push(column.findIndex(bright));
            bottom.push(h-1-column.reverse().findIndex(bright));
        }
        let best = 10, center = 120;
        for (let x=84; x<=156; x++) {
            const contrast = Math.min(paper[x-18],paper[x+18]) -
                (paper[x-1]+2*paper[x]+paper[x+1])/4 - Math.abs(x-120)*.25;
            if (contrast > best) { best = contrast; center = x; }
        }
        if (manual) center = Math.round(slider.value*w/100);
        let fraction = center/w;
        if (precision.checked) {
            if (manual) fraction = Number(slider.value)/100;
            else if (best > 10) fraction = refine(source, fraction);
            center = Math.round(fraction*w);
        }
        if (!manual) slider.value = fraction*100;
        return {gray, paper, top, bottom, center, fraction, w, h};
    }

    function split(source, sample) {
        const {paper, top, bottom, center, w, h} = sample;
        const cut = Math.round(source.width*sample.fraction);
        const out = [];
        // Smooth the two page contours to straighten bends near the binding.
        const median = (row,x) => row.slice(x-4,x+5).sort((a,b)=>a-b)[4];
        for (const side of [-1,1]) {
            const page = document.createElement('canvas');
            page.width = side < 0 ? cut : source.width-cut;
            page.height = source.height;
            const ctx = page.getContext('2d');
            ctx.fillStyle = '#fff';
            ctx.fillRect(0,0,page.width,page.height);
            const ref = center+side*34;
            const light = median(paper,ref);
            for (let i=0; i<page.width; i++) {
                const x = side < 0 ? i : cut+i;
                const pos = x*w/source.width;
                const weight = Math.max(0,1-Math.abs(pos-center)/34);
                const col = Math.floor(pos);
                const delta = row => {
                    const at = k => median(row,k)-median(row,ref);
                    const bend = at(col)+(at(col+1)-at(col))*(pos-col);
                    return Math.max(-7,Math.min(7,bend))*weight*page.height/h;
                };
                const a = weight ? delta(top) : 0;
                const b = weight ? delta(bottom) : 0;
                ctx.drawImage(source,x,a,1,page.height+b-a,i,0,1,page.height);
            }
            // Lift only the inner margin, retaining dark ink.
            const width = Math.ceil(34*source.width/w);
            const start = side < 0 ? page.width-width : 0;
            const strip = ctx.getImageData(start,0,width,page.height);
            for (let x=0; x<width; x++) {
                const distance = side < 0 ? width-1-x : x;
                const bg = paper[center+side*Math.round(distance*w/source.width)];
                const gain = 1+Math.max(0,Math.min(.65,light/Math.max(1,bg)-1))*(1-distance/width);
                for (let i=x*4; i<strip.data.length; i+=4*width)
                    for (let c=0;c<3;c++) strip.data[i+c] *= gain;
            }
            ctx.putImageData(strip,start,0);
            out.push(page);
        }
        return out;
    }

    function difference(a,b) {
        // Ignore uniform changes from camera auto-exposure.
        let shift=0;
        for (let i=0;i<a.length;i++) shift+=a[i]-b[i];
        shift/=a.length;
        let sum=0;
        for (let i=0;i<a.length;i++) sum+=Math.abs(a[i]-b[i]-shift);
        return sum/a.length;
    }

    function tick(video) {
        if (isCapturingFrame || document.hidden) return;
        const sample = analyze(video);
        const {gray,center,w} = sample;
        const overlay = byId('cameraEdgeOverlay');
        overlay.width = overlay.clientWidth;
        overlay.height = overlay.clientHeight;
        const ctx = overlay.getContext('2d');
        const scale = Math.min(overlay.width/video.videoWidth,overlay.height/video.videoHeight);
        const x = overlay.width/2+(sample.fraction-.5)*video.videoWidth*scale;
        ctx.fillStyle = '#34d399';
        ctx.fillRect(x-1,(overlay.height-video.videoHeight*scale)/2,2,video.videoHeight*scale);
        const motion = previous ? difference(previous,gray) : 0;
        previous = gray;
        const auto = byId('autoCaptureScanToggle').checked;
        const hint = byId('cameraStatusHint');
        hint.textContent = !last ? 'Sırtı çizgiye hizalayıp çekin' :
            auto ? 'Sayfayı çevirin ve sabit tutun' : 'Yeni sayfalar için çekin';
        if (!last || !auto) { moving = stable = 0; return; }
        if (motion > 9) moving = 45;
        if (!moving) return;
        moving--;
        stable = motion < 3 && difference(last,gray)>6 ? stable+1 : 0;
        if (stable >= (precision.checked ? 10 : 6) && !ScanQuality.blocked()) {
            moving = stable = 0;
            captureFrameFromCamera();
        }
    }

    // Match ink density profiles from the flat part of the page towards the spine.
    function straighten(page,left) {
        const probe=document.createElement('canvas');
        const w=probe.width=180,h=probe.height=320;
        const ctx=probe.getContext('2d');
        ctx.drawImage(page,0,0,w,h);
        const data=ctx.getImageData(0,0,w,h).data;
        function profile(bin) {
            const rows=new Float32Array(h);
            for(let y=0;y<h;y++) for(let x=bin*10;x<bin*10+10;x++) {
                const i=4*(y*w+(left?x:w-1-x));
                rows[y]+=Math.max(0,155-data[i+1]);
            }
            return rows;
        }
        const base=profile(9), shifts=[0];
        if(base.filter(v=>v>100).length<10) return;
        for(let bin=10;bin<=16;bin++) {
            const row=profile(bin);
            let best=.52, offset=shifts.at(-1);
            for(let d=offset-3;d<=offset+3;d++) {
                if(Math.abs(d)>12) continue;
                let dot=0,a=0,b=0;
                for(let y=20;y<h-20;y++) {
                    dot+=base[y]*row[y+d]; a+=base[y]**2; b+=row[y+d]**2;
                }
                const score=dot/Math.sqrt(a*b+1)-.015*Math.abs(d-shifts.at(-1));
                if(score>best) { best=score; offset=d; }
            }
            shifts.push(offset);
        }
        if(Math.abs(shifts.at(-1))<2) return;
        const dest=page.getContext('2d');
        const copy=document.createElement('canvas');
        copy.width=page.width; copy.height=page.height;
        copy.getContext('2d').drawImage(page,0,0);
        for(let x=0;x<page.width;x++) {
            const u=Math.min(7,18*(left?x:page.width-1-x)/page.width-9.5);
            if(u<=0) continue;
            const k=Math.floor(u);
            const delta=(shifts[k]+(shifts[Math.ceil(u)]-shifts[k])*(u-k))*page.height/h;
            // Taper at top and bottom to preserve the page boundaries.
            for(let j=0;j<3;j++) {
                const a=[0,.12,.88,1][j], b=[0,.12,.88,1][j+1];
                const y=Math.round(a*page.height), end=Math.round(b*page.height);
                const start=y+(j?delta:0);
                dest.drawImage(copy,x,start,1,end+(j===2?0:delta)-start,x,y,1,end-y);
            }
        }
    }

    // Optional cleanup only for short warm-coloured shapes touching the outer edge.
    function cleanMargin(page,left) {
        const w=Math.ceil(page.width*.16), h=page.height;
        const ctx=page.getContext('2d'), x0=left?0:page.width-w;
        const strip=ctx.getImageData(x0,0,w,h), d=strip.data;
        const at=(x,y)=>4*(y*w+(left?x:w-1-x));
        const ends=new Int32Array(h);
        for(let y=0;y<h;y++) {
            let x=0;
            for(;x<w-3;x++) {
                const i=at(x,y),r=d[i],g=d[i+1],b=d[i+2];
                if(!(r>70 && r-g>17 && g>=b && r-b>30 && g>r*.42)) break;
            }
            if(x<3 || x>=w-4) continue;
            const ref=at(x+2,y);
            if(Math.min(d[ref],d[ref+1],d[ref+2])>165) ends[y]=x;
        }
        for(let y=0;y<h;y++) {
            if(!ends[y]) continue;
            const from=y;
            while(y<h && ends[y]) y++;
            if(y-from<h*.025 || y-from>h*.32) continue;
            for(let row=from;row<y;row++) {
                const ref=at(ends[row]+2,row);
                for(let x=0;x<ends[row];x++) {
                    const i=at(x,row);
                    for(let c=0;c<3;c++) d[i+c]=d[ref+c];
                }
            }
        }
        ctx.putImageData(strip,x0,0);
    }

    function capture(canvas) {
        const sample = analyze(canvas);
        const pair = split(canvas,sample);
        const index = activePageIndex;
        const count = pages.length;
        try {
            for (const [i,img] of pair.entries()) {
                const original=document.createElement('canvas');
                original.width=img.width; original.height=img.height;
                original.getContext('2d').drawImage(canvas,i?canvas.width-img.width:0,0,img.width,img.height,0,0,img.width,img.height);
                if(byId('bookCurve').checked) straighten(img,i===0);
                if(byId('bookFinger').checked) cleanMargin(img,i===0);
                addImageAsPage(img,true,'',true,'book');
                const page=pages.at(-1);
                page.history.unshift({...page.history[0],originalImg:original,filter:'original'});
                page.historyIndex++;
            }
        } catch (error) {
            pages.splice(count);
            activePageIndex = index;
            throw error;
        }
        last = previous = analyze(byId('cameraVideo')).gray;
        stable = moving = 0;
        currentDocVectorPdfStale = true;
        activePageIndex = index >= 0 ? index : count;
        batchCounter += 2;
        byId('batchCountBadge').textContent = batchCounter;
        renderPageThumbnails();
        loadActivePageToEditor();
        showToast('İki sayfa eklendi.');
    }
    return {tick,capture,reset,enabled:()=>toggle.checked,open(idCard) {
        toggle.parentElement.style.display = idCard ? 'none' : '';
        if (idCard && toggle.checked) { toggle.checked=false; mode(); }
        reset();
    }};
})();
