"""Run against local server on 8111. No account or outbound sharing required."""
from shutil import which
from urllib.parse import parse_qs, urlparse
from playwright.sync_api import sync_playwright

url = 'http://127.0.0.1:8111/'
entry = 'https://akyaz67.github.io/SmartScan-APK/?entry=login'
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which('chromium'))
    page = browser.new_page(service_workers='block')
    page.set_default_timeout(10000)
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
    page.goto(url+'?v=123#private',wait_until='domcontentloaded')
    page.evaluate("""async()=>{
        localStorage.setItem('smartscan_custom_share_url_v1','https://example.org/private');
        localStorage.setItem('smartscan_auth_onboarding_dismissed_v1','1');
        navigator.share=async data=>window.sent=data.url;
        Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>window.copied=value}});
        window.open=link=>window.wa=link;
        profileShareAppBtn.click();
        nativeShareAppBtn.click();
        whatsappShareAppBtn.click();
        copyAppLinkBtn.click();
    }""")
    assert page.evaluate('[window.sent,window.copied,appShareLinkInput.value]')==[entry]*3
    assert parse_qs(urlparse(page.evaluate('appShareQrImg.src')).query)['data']==[entry]
    assert parse_qs(urlparse(page.evaluate('window.wa')).query)['text'][0].endswith(entry)
    page.route('**/firebase-sdk.js',lambda r:r.fulfill(content_type='application/javascript',body="""
        window.FirebaseSDK={
            initializeApp:()=>({}),getAuth:()=>({currentUser:{uid:'existing'}}),
            getFirestore:()=>({}),doc:()=>({}),getDocFromServer:async()=>({}),
            onAuthStateChanged:(auth,cb)=>cb(auth.currentUser),
            signInWithEmailAndPassword:async()=>({user:{uid:'recipient'}})
        };
    """))
    for width in [390,1280]:
        page.set_viewport_size({'width':width,'height':800})
        page.goto(url+'?entry=login',wait_until='domcontentloaded')
        page.wait_for_selector('#authWelcomeModal')
        assert page.inner_text('#authSubmitBtn')=='Giriş Yap'
        assert not page.is_visible('#authSkipGuestBtn') and not page.is_visible('#authHeaderSkipBtn')
        assert not page.is_visible('#desktopHeroCameraBtn')
        assert page.evaluate('currentCloudUser===null')
        page.click('#authTabRegisterBtn')
        assert page.is_visible('#authFullNameGroup')
        page.click('#authTabLoginBtn')
    page.fill('#authEmailInput','recipient@example.org')
    page.fill('#authPasswordInput','sample123')
    page.click('#authSubmitBtn')
    page.wait_for_url(url)
    browser.close()
