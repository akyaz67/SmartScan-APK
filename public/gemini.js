(() => {
    const endpoint='https://smartscan-ai.emrahakyaz7.workers.dev/';
    const el=id=>document.getElementById(id);
    const dialog=el('aiDialog'), output=el('aiOutput'), status=el('aiStatus');
    const run=el('aiRun'), task=el('aiTask'), question=el('aiQuestion'), scope=el('aiScope');
    const mode=el('aiMode'), quotes=el('aiQuotes');
    quotes.onchange=()=>output.querySelectorAll('button').forEach(b=>b.hidden=!quotes.checked);
    let pending;
    function reset(){
        pending?.abort();
        pending=null;
        run.disabled=false;
        el('aiOptions').hidden=task.value!=='summary';
        el('aiRefs').hidden=true;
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
    for(const field of [scope,task,question,mode]) field.oninput=reset;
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
        const study=task.value==='summary'&&mode.value==='study';
        const payload=JSON.stringify({action:task.value,mode:mode.value,pages:selected,question:study?'Her slayttaki özgün bilgileri ayrı ayrı incele. Sadece sınıflandırma listesini verme. Alt türleri, amaçlarını, aralarındaki farkları ve ölçüleri açıkla. Her farklı konu için ilgili slayttan alıntı ver.':q});
        run.disabled=true;
        status.textContent='Bağlantı kontrol ediliyor…';
        try{
            const health=await fetch(endpoint,{signal:job.signal,redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'});
            const info=await health.json();
            if(info.service!=='SmartScan AI'||!info.configured) throw Error('Worker');
            const token=await user.getIdToken();
            if(job.signal.aborted || user.uid!==fbAuth?.currentUser?.uid) return;
            status.textContent='Gemini yanıtı hazırlanıyor…';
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
                cite.hidden=task.value==='summary'&&!quotes.checked;
                cite.onclick=()=>{dialog.close();switchStudioPageTo(item.page-1);};
                block.append(text,cite);
                output.append(block);
            }
            el('aiPrint').hidden=!output.childElementCount;
            el('aiRefs').hidden=task.value!=='summary'||!output.childElementCount;
            const notes=[output.childElementCount?'Alıntılar kaynak metinde bulundu. Bilgileri kaynaktan kontrol edin.':'Belgede yeterli kanıt bulunamadı.'];
            if(task.value==='summary'){
                if(!(info.version>=5)) notes.push('Eski Worker madde sayısını sınırlayabilir. V5 güncellemesi gerekli.');
                const cited=new Set(data.items.filter(i=>i.quote && selected.some(p=>p.page===i.page && norm(p.text).includes(norm(i.quote)))).map(i=>i.page));
                const missing=selected.filter(p=>!cited.has(p.page)).map(p=>p.page);
                if(missing.length) notes.push('Doğrudan alıntı bulunmayan sayfalar: '+missing.join(', ')+'.');
                if(study&&output.childElementCount){
                    const slides=[];
                    for(const page of selected){
                        const parts=page.text.split(/(?:^|\n)\s*Slayt\s+(\d+):\s*/i);
                        if(slides.length) slides.at(-1).body+=' '+parts[0];
                        for(let i=1;i<parts.length;i+=2) slides.push({id:parts[i],body:parts[i+1]});
                    }
                    const absent=slides.filter(s=>!data.items.some(i=>i.quote&&norm(s.body).includes(norm(i.quote).replace(/^Slayt \d+: /i,''))));
                    if(absent.length){
                        notes.push('Metninde eşleşen alıntı bulunmayan slaytlar: '+absent.map(s=>s.id).join(', ')+'. Aşağıda kaynak metinleri ayrıca verilmiştir.');
                        const extra=document.createElement('details');
                        const heading=document.createElement('summary');
                        heading.textContent='Ek okuma · Alıntı bulunmayan slaytların özgün metni';
                        extra.append(heading);
                        for(const slide of absent){
                            const para=document.createElement('p');
                            para.textContent='Slayt '+slide.id+' · '+(norm(slide.body)||'Metin bulunamadı.');
                            para.style.margin='12px 0';
                            extra.append(para);
                        }
                        output.append(extra);
                    }
                }
                if(data.removed) notes.push(data.removed+' ifade kaynakla eşleşmediği için çıkarıldı.');
                if(data.missingParts) notes.push('Bazı bölümler için doğrulanabilir alıntı bulunamadı. Özet eksik olabilir.');
            }
            status.textContent=notes.join(' ');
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
        const style=w.document.createElement('style');
        style.textContent='@page{margin:0} body{margin:0;color:#16263b} h1{color:#06745e;font-size:22px;border-bottom:2px solid;padding-bottom:10px} section{break-inside:avoid;margin:14px 0} small{display:block;color:#546478;margin-top:4px} @media print{main{display:table;width:90%;margin:auto!important} header,footer{height:14mm} header{display:table-header-group} footer{display:table-footer-group}}';
        w.document.head.append(style);
        const add=(parent,tag,value='')=>{const n=w.document.createElement(tag);n.textContent=value;parent.append(n);return n;};
        add(main,'header');
        const content=add(main,'div');
        add(content,'h1',task.value==='summary'?'SmartScan · Belge özeti':w.document.title);
        if(task.value==='summary') add(content,'small',status.textContent);
        if(!question.hidden) add(content,'strong',question.value);
        Array.from(output.children).forEach((block,i)=>{
            if(block.tagName==='DETAILS'){
                add(content,'h2',block.firstChild.textContent);
                block.querySelectorAll('p').forEach(p=>add(content,'section',p.textContent));
                return;
            }
            const row=add(content,'section',(i+1)+'. '+block.firstChild.textContent);
            if(!block.lastChild.hidden) add(row,'small',block.lastChild.textContent);
        });
        add(main,'footer');
        w.document.body.append(main);
        w.print();
    };
})();
