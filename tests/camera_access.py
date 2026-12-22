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
    page.wait_for_timeout(500)
    files = []
    page.on('filechooser', lambda chooser: files.append(chooser))
    for button, reason, message in [
        ('desktopHeroCameraBtn','NotFoundError','bulunamadı'),
        ('heroCameraBtn','NotAllowedError','izin'),
        ('openCameraBtn','NotReadableError','meşgul'),
        ('emptyStateScanBtn','Unsupported','HTTPS')
    ]:
        page.evaluate("""([id, reason]) => {
            navigator.mediaDevices.getUserMedia = reason==='Unsupported' ? undefined :
                async () => { throw new DOMException('',reason); };
            document.getElementById(id).click();
        }""", [button,reason])
        page.wait_for_selector('#cameraError[open]')
        assert message in page.inner_text('#cameraErrorText')
        if reason != 'Unsupported':
            page.click('#cameraError [value=close]')
    page.evaluate("""() => {
        navigator.mediaDevices.getUserMedia = async () => document.createElement('canvas').captureStream();
    }""")
    page.click('#cameraError [value=retry]')
    page.wait_for_selector('#cameraModal:not(.hidden)')
    page.click('#closeCameraBtn')
    assert not files
    browser.close()
