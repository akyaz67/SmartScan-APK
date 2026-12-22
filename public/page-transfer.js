// Small atomic Firestore writes. Publish the first group last so a visible
// document always points to a complete, immutable set of remaining groups.
const PageTransfer = (() => {
    const size = 8;
    const isPart = id => id.startsWith('part_');
    const sharedCount = meta => Number(meta.shareId.match(/_n(\d+)$/)?.[1] || meta.pageCount);
    const versionOf = rows => rows.find(r => r.id?.startsWith('v_'))?.id.match(/^v_([a-f0-9]+)_(\d+)_0$/);
    const partId = (key, offset) => 'part_' + key + '_' + offset;

    function connection(path, field, uid) {
        const {doc, collection, query, where, getDocs, writeBatch} = window.FirebaseSDK;
        const db = fbDb;
        const ref = (...args) => doc(db,...path,...args);
        const read = async id => (await getDocs(query(collection(db,...path,id,'pages'),where(field,'==',uid)))).docs;
        async function remove(id, rows) {
            const batch = writeBatch(db);
            for (const row of rows) batch.delete(row.ref);
            batch.delete(ref(id));
            await batch.commit();
        }
        async function clean(key, count) {
            for (let offset=size;offset<count;offset+=size) {
                const id = partId(key,offset);
                await remove(id,await read(id));
            }
        }
        return {ref,read,remove,clean,batch:()=>writeBatch(db)};
    }

    function describe(meta, rows) {
        if (meta.shareId) {
            const count = sharedCount(meta);
            return {key:meta.shareId,count,group:meta.shareId.endsWith('_n'+count)?size:count};
        }
        const tag = versionOf(rows);
        return tag ? {key:tag[1],count:Number(tag[2]),group:size}
                   : {key:null,count:meta.pageCount,group:meta.pageCount};
    }

    async function download(conn,meta) {
        const root = meta.shareId || meta.docId;
        let rows = await conn.read(root);
        const {count,key,group} = describe(meta,rows);
        const result = [];
        if (!Number.isSafeInteger(count) || count < 1 || !group) return null;
        for (let offset=0;offset<count;offset+=group) {
            const id = offset ? partId(key,offset) : root;
            if (offset) rows = await conn.read(id);
            if (rows.length !== Math.min(group,count-offset)) return null;
            const sorted = rows.map(row=>row.data()).sort((a,b)=>a.pageIndex-b.pageIndex);
            for (const [i,page] of sorted.entries()) {
                if (page.pageIndex !== i || !page.imageData) return null;
                if (meta.shareId ? (page.shareId !== id || page.senderUid !== meta.senderUid || page.recipientUid !== meta.recipientUid)
                                 : (page.docId !== id || page.ownerUid !== meta.ownerUid)) return null;
                result.push({dataUrl:page.imageData,ocrText:page.ocrText || ''});
            }
        }
        return result;
    }

    async function upload(conn,meta,pages,old=null) {
        const shared = Boolean(meta.shareId);
        const root = meta.shareId || meta.docId;
        const key = shared ? root : crypto.randomUUID().replaceAll('-','');
        const field = shared ? 'shareId' : 'docId';
        const owner = shared ? {senderUid:meta.senderUid,recipientUid:meta.recipientUid} : {ownerUid:meta.ownerUid};
        const staged = [];
        if (!pages.length) throw Error('Boş belge');
        try {
            for (let offset=Math.floor((pages.length-1)/size)*size;offset>=0;offset-=size) {
                const id = offset ? partId(key,offset) : root;
                const batch = conn.batch();
                const chunk = pages.slice(offset,offset+size);
                const header = {...meta,[field]:id,pageCount:chunk.length};
                if (!offset && old) {
                    for (const row of old) batch.delete(row.ref);
                    const {createdAt,localId,ownerUid,docId,...changes} = header;
                    batch.update(conn.ref(id),changes);
                } else batch.set(conn.ref(id),header);
                for (const [i,page] of chunk.entries()) {
                    if (!page.imageData || page.imageData.length > 900000) throw Error('Geçersiz sayfa');
                    const pageId = shared ? 'p_'+String(i).padStart(3,'0') : 'v_'+key+'_'+pages.length+'_'+i;
                    batch.set(conn.ref(id,'pages',pageId),{
                        ...owner,[field]:id,pageIndex:i,imageData:page.imageData,
                        ocrText:page.ocrText,createdAt:meta.updatedAt
                    });
                }
                await batch.commit();
                if (offset) staged.push(id);
            }
        } catch (error) {
            for (const id of staged) {
                try { await conn.remove(id,await conn.read(id)); } catch (e) { console.warn(e); }
            }
            throw error;
        }
        const previous = old && versionOf(old);
        if (previous) await conn.clean(previous[1],Number(previous[2])).catch(console.warn);
    }

    async function erase(conn,meta) {
        const id = meta.shareId || meta.docId;
        const rows = await conn.read(id);
        const {key,count,group} = describe(meta,rows);
        if (group===size && count>size) await conn.clean(key,count);
        await conn.remove(id,rows);
    }
    return {upload,download,erase,isPart,sharedCount,
        shared:(field,uid)=>connection(['sharedDocuments'],field,uid),
        backup:uid=>connection(['users',uid,'documents'],'ownerUid',uid)};
})();
