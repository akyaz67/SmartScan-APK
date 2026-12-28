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
        else slider.value = center*100/w;
        return {gray, paper, top, bottom, center, w, h};
    }

    function split(source, sample) {
        const {paper, top, bottom, center, w, h} = sample;
        const cut = Math.round(source.width*center/w);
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
        const x = overlay.width/2+(center/w-.5)*video.videoWidth*scale;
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
        if (stable >= 6) {
            moving = stable = 0;
            captureFrameFromCamera();
        }
    }

    function capture(canvas) {
        const sample = analyze(canvas);
        const pair = split(canvas,sample);
        const index = activePageIndex;
        const count = pages.length;
        try {
            for (const img of pair) addImageAsPage(img,true,'',true,'book');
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
