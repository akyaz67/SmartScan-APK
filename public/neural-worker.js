const base=new URL('./vendor/ort-1.20.1/',self.location.href).href;
importScripts(base+'ort.wasm.min.js');
ort.env.wasm.wasmPaths=base;
ort.env.wasm.numThreads=1;
const models=Promise.all(['paper-v1','stroke-v1'].map(name=>
    ort.InferenceSession.create(new URL('./models/'+name+'.onnx',self.location.href).href,
        {executionProviders:['wasm']})));

async function run(model,data,w,h) {
    const result=await model.run({input:new ort.Tensor('float32',data,[1,1,h,w])});
    return result[model.outputNames[0]].data;
}
const clamp=(n,max)=>Math.max(0,Math.min(n,max));
async function enhance({data,width:w,height:h}) {
    const [paper,stroke]=await models;
    const light=new Float32Array(w*h);
    // Build a local paper map from the upper part of each tile's tone range.
    const size=Math.max(4,Math.ceil(Math.max(w,h)/128));
    const cols=Math.ceil(w/size),rows=Math.ceil(h/size);
    const peaks=new Float32Array(rows*cols);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
        const p=y*w+x,i=4*p,t=Math.floor(y/size)*cols+Math.floor(x/size);
        light[p]=(data[i]+2*data[i+1]+data[i+2])/1020;
        peaks[t]=Math.max(peaks[t],light[p]);
    }
    const input=new Float32Array((cols+6)*(rows+6));
    for(let y=0;y<rows+6;y++) for(let x=0;x<cols+6;x++)
        input[y*(cols+6)+x]=peaks[clamp(y-3,rows-1)*cols+clamp(x-3,cols-1)];
    const bg=await run(paper,input,cols+6,rows+6);
    // Bound peak inference memory by processing strips with a one-pixel halo.
    for(let top=0;top<h;top+=96) {
        const n=Math.min(96,h-top), strip=new Float32Array((w+2)*(n+2));
        for(let y=0;y<n+2;y++) for(let x=0;x<w+2;x++)
            strip[y*(w+2)+x]=light[clamp(y+top-1,h-1)*w+clamp(x-1,w-1)];
        const detail=await run(stroke,strip,w+2,n+2);
        for(let y=top;y<top+n;y++) for(let x=0;x<w;x++) {
            const u=clamp(x/size-.5,cols-1),v=clamp(y/size-.5,rows-1);
            const a=Math.floor(v)*cols,b=Math.ceil(v)*cols,l=Math.floor(u),r=Math.ceil(u);
            const s=u-l,t=v-Math.floor(v);
            const local=(1-t)*(bg[a+l]*(1-s)+bg[a+r]*s)+t*(bg[b+l]*(1-s)+bg[b+r]*s);
            const i=(y*w+x)*4;
            // Do not brighten dark or saturated artwork as if it were paper.
            const chroma=Math.max(data[i],data[i+1],data[i+2])-Math.min(data[i],data[i+1],data[i+2]);
            const amount=clamp((local-.32)*5,1)*clamp((110-chroma)/70,1);
            const gain=1+amount*clamp(.99/Math.max(local,.45)-1,.85);
            const residual=detail[(y-top)*w+x];
            if(!Number.isFinite(gain+residual)) throw Error('Invalid prediction');
            const delta=Math.max(-18,Math.min(18,residual*190));
            for(let k=i;k<i+3;k++) data[k]=data[k]*gain+delta;
        }
    }
}
self.onmessage=async ({data:image})=>{
    try {
        await enhance(image);
        self.postMessage(image,[image.data.buffer]);
    } catch(err) { self.postMessage({error:String(err)}); }
};
