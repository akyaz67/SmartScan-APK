// OpenCV 4.10.0 from https://docs.opencv.org/4.10.0/opencv.js
// Keep WebAssembly initialization and all Mat allocations off the UI thread.
importScripts('./vendor/opencv-4.10.0.js');

function detect(gray, own) {
    const w=gray.cols, h=gray.rows;
    const edges=own(new cv.Mat()), smooth=own(new cv.Mat());
    cv.GaussianBlur(gray,smooth,new cv.Size(5,5),1.1);
    cv.Canny(smooth,edges,28,86);
    const kernel=own(cv.Mat.ones(3,3,cv.CV_8U));
    cv.morphologyEx(edges,edges,cv.MORPH_CLOSE,kernel);
    const contours=own(new cv.MatVector()), hierarchy=own(new cv.Mat());
    cv.findContours(edges,contours,hierarchy,cv.RETR_LIST,cv.CHAIN_APPROX_SIMPLE);
    const poly=own(new cv.Mat());
    let best=null, largest=.16*w*h;
    for(let i=0;i<contours.size();i++) {
        const contour=contours.get(i);
        try {
            const area=cv.contourArea(contour);
            if(area<=largest || area>.965*w*h) continue;
            cv.approxPolyDP(contour,poly,.019*cv.arcLength(contour,true),true);
            if(poly.rows!==4 || !cv.isContourConvex(poly)) continue;
            const xy=poly.data32S;
            const pts=Array.from({length:4},(_,k)=>({x:xy[2*k],y:xy[2*k+1]}));
            let first=0;
            for(let k=1;k<4;k++) if(pts[k].x+pts[k].y<pts[first].x+pts[first].y) first=k;
            const q=pts.slice(first).concat(pts.slice(0,first));
            const [a,b,,d]=q;
            if((b.x-a.x)*(d.y-a.y)<(d.x-a.x)*(b.y-a.y)) { q.reverse(); q.unshift(q.pop()); }
            // Reject shadows, text clusters and narrow strips. Sample across each side.
            const valid=q.every((p,k)=>{
                const t=q[(k+1)%4], dx=t.x-p.x, dy=t.y-p.y, length=Math.hypot(dx,dy);
                if(length<.23*Math.min(w,h)) return false;
                const nx=-dy*4/length, ny=dx*4/length;
                let hits=0;
                for(let j=1;j<=16;j++) {
                    const x=p.x+dx*j/17,y=p.y+dy*j/17;
                    if(x<4||y<4||x>w-5||y>h-5) continue;
                    const inside=gray.data[Math.round(y+ny)*w+Math.round(x+nx)];
                    const outside=gray.data[Math.round(y-ny)*w+Math.round(x-nx)];
                    if(inside>outside+14) hits++;
                }
                return hits>=9;
            });
            if(valid) {
                largest=area;
                best=q.map(p=>({x:p.x/w,y:p.y/h}));
            }
        } finally { contour.delete(); }
    }
    return best;
}

function processFrame({pixels,preview}) {
    const mats=[];
    const own=m=>{mats.push(m);return m;};
    try {
        const src=own(cv.matFromImageData(pixels)), gray=own(new cv.Mat());
        cv.cvtColor(src,gray,cv.COLOR_RGBA2GRAY);
        const ratio=Math.min(1,640/Math.max(src.cols,src.rows));
        const small=own(new cv.Mat());
        cv.resize(gray,small,new cv.Size(Math.round(src.cols*ratio),Math.round(src.rows*ratio)),0,0,cv.INTER_AREA);
        const corners=detect(small,own);
        if(preview || !corners) return {corners};
        const pts=corners.map(p=>[p.x*src.cols,p.y*src.rows]);
        const dist=(a,b)=>Math.hypot(pts[a][0]-pts[b][0],pts[a][1]-pts[b][1]);
        const w=Math.round(Math.max(dist(0,1),dist(2,3))), h=Math.round(Math.max(dist(1,2),dist(3,0)));
        const from=own(cv.matFromArray(4,1,cv.CV_32FC2,pts.flat()));
        const to=own(cv.matFromArray(4,1,cv.CV_32FC2,[0,0,w-1,0,w-1,h-1,0,h-1]));
        const transform=own(cv.getPerspectiveTransform(from,to));
        const out=own(new cv.Mat());
        cv.warpPerspective(src,out,transform,new cv.Size(w,h),cv.INTER_LINEAR,cv.BORDER_REPLICATE);
        const data=new Uint8ClampedArray(out.data);
        return {corners,image:new ImageData(data,w,h)};
    } finally { while(mats.length) mats.pop().delete(); }
}

self.onmessage=({data})=>{
    try {
        const result=processFrame(data);
        self.postMessage({id:data.id,...result},result.image?[result.image.data.buffer]:[]);
    } catch(error) { self.postMessage({error:String(error)}); }
};
cv.then(()=>self.postMessage({ready:true}));
