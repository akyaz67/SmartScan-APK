"""Run with Python Playwright and Chromium, serving the repo on localhost:8111."""
from shutil import which
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which('chromium'))
    page = browser.new_page(viewport={'width': 1600, 'height': 950})
    page.set_default_timeout(10000)
    page.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1:8111/') else r.abort())
    page.goto('http://127.0.0.1:8111/', wait_until='domcontentloaded')
    page.add_style_tag(content='#authWelcomeModal {display:none!important}')
    page.wait_for_timeout(600)
    result = page.evaluate("""async()=>{
        const store=new Map(), logs=[];
        const path=(_, ...parts)=>parts.join('/');
        let failAt=-1, received=0;
        fbDb={};
        window.FirebaseSDK={
            collection:path,doc:path,query:p=>p,where:()=>null,serverTimestamp:()=>1,
            updateDoc:async()=>received++,
            getDocs:async prefix=>({docs:[...store].filter(([k])=>k.startsWith(prefix+'/')).map(([ref,v])=>({ref,id:ref.split('/').pop(),data:()=>v}))}),
            writeBatch:()=>{
                const ops=[];
                return {
                    set:(k,v)=>ops.push(()=>store.set(k,v)),
                    update:(k,v)=>ops.push(()=>store.set(k,{...store.get(k),...v})),
                    delete:k=>ops.push(()=>store.delete(k)),
                    commit:async()=>{
                        if (--failAt===0) throw Error('Interrupted');
                        ops.forEach(op=>op());
                    }
                };
            }
        };
        showToast=t=>logs.push(t);
        currentCloudUser={uid:'A'};currentCloudProfile={displayName:'A',friendCode:'A'};
        cloudFriendsList=[{displayName:'B',friendUid:'B',friendCode:'B'}];
        const dataUrl=document.createElement('canvas').toDataURL('image/jpeg');
        const source=Array.from({length:100},(_,i)=>({dataUrl,ocrText:String(i)}));
        archiveDocsCache=[{id:11,title:'test',pages:source}];
        openSendDocToFriendModal();
        await handleConfirmSendDocToFriend();
        const meta=[...store.values()].find(v=>v.shareId?.startsWith('sh_') && v.pageCount);
        if (!meta) throw Error(logs.join());
        const count=PageTransfer.sharedCount(meta);
        currentCloudUser={uid:'B'};cloudInboxList=[meta];
        const key=[...store.keys()].find(k=>k.includes('/part_') && k.includes('/pages/'));
        const missing=store.get(key);
        store.delete(key);
        await openSharedDocumentById(meta.shareId);
        if (received || pages.length) throw Error('Partial delivery');
        store.set(key,missing);
        await openSharedDocumentById(meta.shareId);
        const ordered=pages.every((p,i)=>p.ocrText===String(i));
        await PageTransfer.erase(PageTransfer.shared('recipientUid','B'),meta);
        if(store.size) throw Error('Remaining share');
        const conn=PageTransfer.backup('B'), root={ownerUid:'B',docId:'d_1',updatedAt:1};
        const payload=source.map(p=>({imageData:p.dataUrl,ocrText:p.ocrText}));
        await PageTransfer.upload(conn,root,payload);
        const old=await conn.read(root.docId);
        failAt=3;
        try { await PageTransfer.upload(conn,root,payload.slice(0,25),old); } catch(e) {
            if(e.message!=='Interrupted') throw e;
        }
        const restored=await PageTransfer.download(conn,root);
        await PageTransfer.upload(conn,root,payload.slice(0,3),old);
        const shorter=await PageTransfer.download(conn,root);
        await PageTransfer.erase(conn,root);
        return {count,received,opened:pages.length,ordered,restored:restored.length,
                last:restored.at(-1).ocrText,shorter:shorter.length,left:store.size};
    }""")
    assert result == dict(count=100,received=1,opened=100,ordered=True,restored=100,last='99',shorter=3,left=0), result
    browser.close()
