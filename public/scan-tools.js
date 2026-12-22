const ScanTools = (() => {
    let font;
    async function installFont(pdf) {
        if (!font) {
            const response = await fetch('./public/fonts/NotoSans-Regular.ttf');
            if (!response.ok) throw Error('PDF yazı tipi yüklenemedi');
            const bytes = new Uint8Array(await response.arrayBuffer());
            let binary = '';
            for (let i=0; i<bytes.length; i+=8192)
                binary += String.fromCharCode(...bytes.subarray(i,i+8192));
            font = btoa(binary);
        }
        pdf.addFileToVFS('Noto.ttf', font);
        pdf.addFont('Noto.ttf','Noto','normal');
        pdf.setFont('Noto','normal');
    }

    function textLayer(pdf, page, x,y,w,h) {
        if (page.redactions?.length || !page.ocrText?.trim()) return;
        const layout = page.ocrLayout;
        const invisible = {renderingMode:'invisible'};
        if (layout?.text === page.ocrText && layout.words.length) {
            for (const {text,left,bottom,height,width} of layout.words) {
                pdf.setFontSize(Math.max(1,height*h*2.8));
                const scale = width*w / pdf.getTextWidth(text);
                if (Number.isFinite(scale) && scale>0)
                    pdf.text(text,x+left*w,y+bottom*h,{...invisible,horizontalScale:scale});
            }
            return;
        }
        pdf.setFontSize(10);
        const lines = pdf.splitTextToSize(page.ocrText,w*.96);
        const step = Math.min(4.5,h*.98/lines.length);
        pdf.setFontSize(step*2.2);
        lines.forEach((line,i)=>pdf.text(line,x+w*.02,y+(i+1)*step,invisible));
    }
    // Measure high-frequency contrast in the central area of the preview.
    function blurry(data,w,h) {
        let sum=0, count=0;
        for(let y=Math.floor(h*.2); y<h*.8; y+=2) {
            for(let x=Math.floor(w*.2); x<w*.8; x+=2) {
                const i=4*(y*w+x)+1;
                const lap=4*data[i]-data[i-4]-data[i+4]-data[i-w*4]-data[i+w*4];
                sum+=lap*lap;
                count++;
            }
        }
        return count>0 && sum/count<45;
    }
    function layout(data,canvas,text) {
        const w = canvas.width-48, h = canvas.height-48;
        const words = (data.words || []).filter(word=>word.bbox && word.text.trim()).map(word=>{
            const {x0,y0,x1,y1} = word.bbox;
            return {text:word.text,left:(x0-24)/w,bottom:(y1-24)/h,width:(x1-x0)/w,height:(y1-y0)/h};
        });
        const compact = value => value.replace(/\s/g,'');
        return compact(words.map(word=>word.text).join('')) === compact(text) ? {words,text} : null;
    }

    function batch(language) {
        let worker, closed=false, interrupt;
        const stop = new Promise(resolve=>{interrupt=resolve});
        return {
            cancelled:false,
            async read(image) {
                if (closed) throw new Error('OCR durdu');
                if (!worker) {
                    const ready = Tesseract.createWorker(language,1,{workerPath:'./public/vendor/tesseract-worker.min.js'});
                    ready.then(instance=>{if(closed) instance.terminate()},()=>{});
                    worker = await Promise.race([ready,stop]);
                }
                if (closed) throw new Error('OCR durdu');
                const result = await Promise.race([worker.recognize(image),stop]);
                if (closed) throw new Error('OCR durdu');
                return result;
            },
            cancel() { this.cancelled=true; this.close(); },
            close() {
                if (closed) return;
                closed=true;
                interrupt();
                worker?.terminate();
            }
        };
    }
    async function book(img,curve,load) {
        const output=[];
        const split=Math.floor(img.width/2);
        for (const right of [false,true]) {
            const canvas=document.createElement('canvas');
            const width=canvas.width=right ? img.width-split : split;
            const height=canvas.height=img.height;
            const ctx=canvas.getContext('2d');
            ctx.fillStyle='white';
            ctx.fillRect(0,0,width,height);
            // Vary the vertical scale towards the binding.
            for(let x=0;x<width;x++) {
                const nearSpine=right ? 1-x/width : x/width;
                const offset=curve/100*height*nearSpine**3;
                ctx.drawImage(img,(right?split:0)+x,0,1,height,x,-offset,1,height+2*offset);
            }
            output.push(await load(canvas.toDataURL('image/jpeg',.94)));
        }
        return output;
    }
    return {book,installFont,textLayer,blurry,batch,layout};
})();
