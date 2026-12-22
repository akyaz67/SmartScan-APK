"""Serve the repo on port 8111 and run with Python Playwright."""
from shutil import which
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which('chromium'))
    page = browser.new_page()
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith('http://127.0.0.1:8111/') else r.abort())
    page.goto('http://127.0.0.1:8111/',wait_until='domcontentloaded')
    page.wait_for_timeout(500)
    page.evaluate("""async()=>{
        currentCloudUser={uid:'recipient'};
        window.alertTestUser=currentCloudUser;
        const doc={shareId:'abc',recipientUid:'recipient',senderUid:'sender',senderName:'Deniz',title:'Ödev',status:'sent'};
        cloudInboxList=[doc];
        renderSharedDocsListsUI();
        await notifyIncomingDocuments('recipient',[doc]);
        await notifyIncomingDocuments('recipient',[doc]);
        await notifyIncomingDocuments('recipient',[{...doc,shareId:'old',status:'received'}]);
        await notifyIncomingDocuments('other',[{...doc,shareId:'other'}]);
        window.testDoc=doc;
        window.testList=document.getElementById('notificationListContainer').textContent;
        window.testBar=document.getElementById('appNotificationBarText').textContent;
    }""")
    assert page.locator('#toastBox').get_by_text('Yeni belge geldi · Deniz — Ödev').count()==1
    assert 'Ödev' in page.evaluate('testList')
    assert 'Yeni belge geldi' in page.evaluate('testBar')
    assert page.evaluate("""async()=>{
        const notices=[];
        Object.defineProperty(document,'hidden',{value:true});
        Object.defineProperty(window,'Notification',{value:{permission:'granted'}});
        navigator.serviceWorker.getRegistration=async()=>({showNotification:(title,opts)=>notices.push([title,opts.body])});
        localStorage.setItem(alertPreference,'on');
        currentCloudUser=window.alertTestUser;
        const next={...window.testDoc,shareId:'xyz'};
        await notifyIncomingDocuments('recipient',[next]);
        alertedInbox.clear();
        await notifyIncomingDocuments('recipient',[next]);
        return notices.length===1 && notices[0][0]==='Yeni belge geldi' && !notices[0][1].includes('Ödev');
    }""")
    browser.close()
