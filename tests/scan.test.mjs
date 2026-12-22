import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read = path => readFileSync(path,'utf8');
const context = {window:{},Tesseract:{}};
const tools = runInNewContext(read('public/scan-tools.js')+';ScanTools',context);
const assistant = runInNewContext(read('public/document-assistant.js')+';DocumentAssistant',context);

test('reuse one worker and cancel pending recognition',async()=>{
    let started=0, stopped=0;
    context.Tesseract.createWorker=async()=>{
        started++;
        return {recognize:async input=>input || new Promise(()=>{}),terminate:()=>stopped++};
    };
    const job=tools.batch('tur');
    assert.equal(await job.read('bir'),'bir');
    assert.equal(await job.read('iki'),'iki');
    const pending=job.read(null);
    job.cancel();
    await assert.rejects(pending);
    job.close();
    assert.equal(started,1);
    assert.equal(stopped,1);
});

test('OCR padding, Turkish text and redaction',()=>{
    const text='İğne';
    const layout=tools.layout({words:[{text,bbox:{x0:44,x1:84,y0:34,y1:44}}]},
        {width:148,height:148},text);
    const calls=[];
    const pdf={setFontSize(){},getTextWidth:()=>20,text:(...args)=>calls.push(args)};
    const page={ocrText:text,ocrLayout:layout};
    tools.textLayer(pdf,page,0,0,100,100);
    assert.deepEqual(calls[0].slice(0,3),[text,20,20]);
    page.redactions=[{}];
    tools.textLayer(pdf,page,0,0,100,100);
    assert.equal(calls.length,1);
});

test('focus and local assistant fallback',async()=>{
    const frame=new Uint8Array(64*64*4);
    assert.equal(tools.blurry(frame,64,64),true);
    for(let i=0;i<4096;i+=2) frame[i*4+1]=255;
    assert.equal(tools.blurry(frame,64,64),false);
    assert.equal(assistant.title('--- Sayfa 1 ---\nŞişli Okulu'),'Şişli Okulu');
    assert.match(await assistant.run('receipt','KDV 22\nToplam 145 TL'),/145 TL/);
    assert.match(await assistant.run('ask','Öğrenci adı Ali.','Öğrenci'),/Ali/);
});

test('parse inline scripts and service worker',()=>{
    for(const match of read('index.html').matchAll(/<script>([\s\S]*?)<\/script>/g))
        new Function(match[1]);
    new Function(read('sw.js'));
});
