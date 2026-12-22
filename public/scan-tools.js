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
    return {installFont,textLayer,blurry};
})();
