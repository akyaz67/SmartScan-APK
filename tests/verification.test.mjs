import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const html = readFileSync('index.html','utf8');
const section = (a,b) => html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const helpers = section('const verificationStates =','function syncProfileAccountBarUI()');
const refresh = section('let checkingVerification =',"document.getElementById('profileVerifyCheckBtn')?.addEventListener");
function mock(sendEmailVerification) {
    const elements = {};
    const user = {uid:'demo',email:'demo@example.org'};
    const ctx = {
        window:{FirebaseSDK:{sendEmailVerification,reload:async u=>{u.emailVerified=true}}},
        fbAuth:{currentUser:user},document:{getElementById:id=>elements[id]??={}},
        setTimeout:()=>{},clearTimeout:()=>{},showToast:()=>{},lucide:{createIcons(){}},
        syncProfileAccountBarUI:()=>{},syncLocalAndCloudDocuments:async()=>{}
    };
    const poll = section('let verificationPoll;', "document.addEventListener('visibilitychange', resumeVerification)");
    runInNewContext(helpers+refresh+poll,ctx);
    return {ctx,user,elements};
}
test('accepted request blocks duplicate sends without claiming delivery',async()=>{
    let count=0;
    const {ctx,user,elements}=mock(async()=>count++);
    assert.equal(await ctx.requestVerification(user),true);
    assert.equal(await ctx.requestVerification(user),false);
    assert.equal(count,1);
    assert.equal(elements.profileVerifyResendBtn.disabled,true);
    assert.match(elements.profileEmailVerifyDesc.textContent,/kabul etti/);
});
test('failed sends expose the cause and allow retry after network failure',async()=>{
    const {ctx,user,elements}=mock(async()=>{throw {code:'auth/network-request-failed'}});
    assert.equal(await ctx.requestVerification(user),false);
    assert.equal(elements.profileVerifyResendBtn.disabled,false);
    assert.match(elements.profileEmailVerifyDesc.textContent,/auth\/network-request-failed/);
});
test('refresh obtains a fresh token after Firebase verifies the address',async()=>{
    const {ctx,user}=mock(async()=>{});
    let forced=false;
    user.getIdToken=async force=>forced=force;
    await ctx.refreshVerification(true);
    assert.equal(forced,true);
    assert.equal(ctx.currentCloudUser.emailVerified,true);
});

test('visible profile detects remote verification and stops checking',async()=>{
    const {ctx,user,elements}=mock(async()=>{});
    elements.profileEmailVerifyBar={getClientRects:()=>[{}]};
    let next;
    ctx.setTimeout=(fn,ms)=>{next={fn,ms}};
    ctx.window.FirebaseSDK.reload=async()=>{};
    await ctx.pollVerification();
    assert.equal(next.ms,4000);
    const tick=next.fn;
    next=null;
    user.getIdToken=async()=>{};
    ctx.window.FirebaseSDK.reload=async u=>{u.emailVerified=true};
    await tick();
    assert.equal(ctx.currentCloudUser.emailVerified,true);
    assert.equal(next,null);
});
