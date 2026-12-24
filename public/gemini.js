(() => {
    const endpoint='https://smartscan-ai.emrahakyaz7.workers.dev/';
    const el=id=>document.getElementById(id);
    const dialog=el('aiDialog'), output=el('aiOutput'), status=el('aiStatus');
    const run=el('aiRun'), task=el('aiTask'), question=el('aiQuestion'), scope=el('aiScope');
    let pending;
    function reset(){
        pending?.abort();
        pending=null;
        run.disabled=false;
        question.hidden=task.value!=='ask';
        output.replaceChildren();
        el('aiPrint').hidden=true;
        status.textContent='';
    }
    el('aiOpen').onclick=()=>{
        reset();
        question.value='';
        scope.value='current';
        dialog.showModal();
    };
    dialog.onclose=reset;
    for(const field of [scope,task,question]) field.oninput=reset;
    el('aiOcr').onclick=()=>{dialog.close();openOcrModal();};
    run.onclick=async()=>{
        reset();
        const user=fbAuth?.currentUser;
        if(!user?.emailVerified) return status.textContent='Önce e-postası doğrulanmış hesabınızla giriş yapın.';
        if(currentDocFolder==='Kilitli') return status.textContent='Kasa belgeleri gönderilemez.';
        const q=task.value==='ask'?question.value.trim():'';
        if(task.value==='ask'&&!q) return status.textContent='Sorunuzu yazın.';
        const selected=pages.map((p,i)=>({page:i+1,text:p.redactions?.length?'':(p.ocrText||'').trim()}))
            .filter(p=>scope.value==='all'||p.page===activePageIndex+1);
        if(!selected.length||selected.some(p=>!p.text)) return status.textContent='Metni eksik veya karartılmış sayfa var. Metin tanımayı çalıştırın ya da farklı bir sayfa seçin.';
        if(selected.length>100||JSON.stringify(selected).length>50000) return status.textContent='Metin çok uzun. Yalnızca açık sayfayı seçin.';
        if(!confirm(selected.length+' sayfanın metni ve varsa sorunuz Cloudflare üzerinden Google Gemini’ye gönderilecek. Ücretsiz hizmette içerikler model geliştirmede kullanılabilir. Kişisel veya gizli bilgi göndermeyin. Bu işlem için izin veriyor musunuz?')) return;
        const job=pending=new AbortController();
        const payload=JSON.stringify({action:task.value,pages:selected,question:q});
        run.disabled=true;
        status.textContent='Metin inceleniyor ve alıntılar kontrol ediliyor…';
        try{
            const health=await fetch(endpoint,{signal:job.signal,redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'});
            const info=await health.json();
            if(info.service!=='SmartScan AI'||!info.configured) throw Error('Worker');
            const token=await user.getIdToken();
            if(job.signal.aborted || user.uid!==fbAuth?.currentUser?.uid) return;
            const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:payload,signal:job.signal,referrerPolicy:'no-referrer',redirect:'error'});
            const data=await res.json();
            if(job.signal.aborted) return;
            if(!res.ok||!Array.isArray(data.items)){
                const messages={
                    key:'Gemini API anahtarı reddedildi. Worker ayarlarını kontrol edin.',
                    access:'Gemini erişimi reddetti. Proje izinlerini ve API kısıtlamalarını kontrol edin.',
                    model:'Uygun Gemini modeli bulunamadı. Worker model ayarını kontrol edin.',
                    request:'Gemini istek biçimini kabul etmedi.',
                    quota:'Gemini kullanım kotası doldu. Kotayı kontrol edin.',
                    timeout:'Gemini zaman aşımına uğradı. Daha kısa bir bölüm deneyin.',
                    busy:'Gemini şu an yoğun. Biraz sonra tekrar deneyin.',
                    blocked:'Gemini bu içerik için yanıt üretmedi.',
                    length:'Yanıt tamamlanamadı. Daha kısa bir bölüm seçin.',
                    empty:'Gemini boş yanıt döndürdü. Tekrar deneyin.',
                    format:'Gemini yanıtı okunamadı. Tekrar deneyin.'
                };
                status.textContent=(messages[data.error] || ({400:'Gönderilen metni kontrol edin.',401:'Hesabınızın erişimini kontrol edin.',403:'SmartScan’i resmi bağlantıdan açın.',413:'Metin çok büyük. Daha kısa bir bölüm seçin.',429:'İstek sınırına ulaşıldı. Bir dakika sonra tekrar deneyin.',503:'Gemini anahtarı yapılandırılmadı.'})[res.status] || 'Gemini işlemi tamamlanamadı.')+
                    ' ('+res.status+' · '+(data.error||'worker')+' · v'+(info.version||'1/2')+')';
                return;
            }
            const norm=s=>s.replace(/\s+/g,' ').trim();
            for(const item of data.items){
                const page=selected.find(p=>p.page===item.page);
                if(!page||!item.quote||!norm(page.text).includes(norm(item.quote))) continue;
                const block=document.createElement('section');
                const text=document.createElement('p'), cite=document.createElement('button');
                text.textContent=item.text;
                cite.textContent='Sayfa '+item.page+' · “'+item.quote+'”';
                cite.onclick=()=>{dialog.close();switchStudioPageTo(item.page-1);};
                block.append(text,cite);
                output.append(block);
            }
            el('aiPrint').hidden=!output.childElementCount;
            status.textContent=output.childElementCount?'Alıntılar metinle eşleşti. Yanıtı kontrol etmek için kaynağa dokunun.':'Belgede yeterli kanıt bulunamadı.';
        }catch{
            if(!job.signal.aborted) status.textContent='Asistana ulaşılamadı. İnternet bağlantısını ve Worker kurulumunu kontrol edin.';
        }finally{if(job===pending){pending=null;run.disabled=false;}}
    };
    el('aiPrint').onclick=()=>{
        const w=window.open('','_blank');
        if(!w) return status.textContent='Yazdırmak için açılır pencerelere izin verin.';
        w.opener=null;
        w.document.title='SmartScan • '+task.selectedOptions[0].textContent;
        const main=w.document.createElement('main');
        main.style.cssText='white-space:pre-wrap;font:16px/1.6 sans-serif;margin:32px;overflow-wrap:anywhere';
        main.textContent=[w.document.title,question.hidden?'':question.value,...Array.from(output.children,b=>b.firstChild.textContent+'\n'+b.lastChild.textContent)].filter(Boolean).join('\n\n');
        w.document.body.append(main);
        w.print();
    };
})();
