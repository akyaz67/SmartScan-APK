import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const start = html.indexOf("document.getElementById('authWelcomeGoogleBtn')?.addEventListener");
const handler = html.slice(start, html.indexOf("document.getElementById('authWelcomeForm')?.addEventListener", start));
for (const [token, expected] of [['test-token','login'],['','cancel'],['error:10','message'],[null,'web']]) {
    test('Google login ' + expected, async () => {
        let click, result = 'cancel';
        const button = {addEventListener(_, fn){click=fn}};
        class GoogleAuthProvider {
            setCustomParameters(){}
            static credential(value){assert.equal(value,token);return value}
        }
        const FirebaseSDK = {GoogleAuthProvider,signInWithCredential(_,value){assert.equal(value,token);result='login'},signInWithPopup(){result='web'}};
        runInNewContext(handler,{
            window:{FirebaseSDK,AndroidApp:{},location:{href:token===null?'https://example.org':'file:///android_asset/index.html'},prompt:()=>token},
            document:{getElementById:()=>button},fbAuth:{},authWelcomeSource:'boot',sharedLogin:false,
            setAuthStatusMsg(msg){if(msg)result='message'},closeAuthWelcomeModal(){},showToast(){}
        });
        await click();
        assert.equal(result,expected);
        assert.equal(button.disabled,false);
    });
}
