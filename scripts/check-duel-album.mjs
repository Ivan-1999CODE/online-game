// Run with dev:duel. Use new browser contexts so no existing trial saves are changed.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import { rosterSize } from '../src/utils/duel-season.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:'chrome'});
const errors=[];
const home='http://127.0.0.1:5186/?combat&student=album';
async function verify(width,scheme,hits) {
    const p=await browser.newPage({viewport:{width,height:width===320?568:844},colorScheme:scheme,reducedMotion:'reduce'});
    p.setDefaultTimeout(15000);
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
    const btn=name=>p.getByRole('button',{name,exact:typeof name==='string'});
    const tag=width+'-'+scheme;
    const shot=async name=>{
        const overflow=await p.locator('.duel').evaluate(el=>el.scrollWidth-el.clientWidth);
        assert.ok(overflow<=1,name+' overflow '+overflow);
        await p.screenshot({path:'outputs/phase3/'+name+'-'+tag+'.png'});
    };
    const read=()=>p.evaluate(()=>{
        const u='users/student-album';
        const db=JSON.parse(localStorage.getItem('english-quest-duel-v1-album'));
        const {heroMastery,duelWallet,lastDuelId}=db[u];
        return {heroMastery,duelWallet,recap:db[u+'/duelEvents/'+lastDuelId]?.recap};
    });
    await p.goto(home+'&album');
    await p.locator('.hero-album').waitFor();
    const initial=await read();
    assert.equal(await p.locator('.duel-cell').count(),rosterSize(Date.now(),[],true));
    await shot('collection');
    await btn(/已擁有 7/).click();
    assert.equal(await p.locator('.duel-cell').count(),7);
    assert.equal(await p.locator('.album-count').count(),7);
    assert.match(await p.locator('.duel-cell').nth(1).innerText(),/精通 12 場/);
    assert.doesNotMatch(await p.locator('.duel-cell').nth(1).innerText(),/等級|解鎖|再 .*場/);
    await p.locator('.album-feature').focus();
    await shot('owned');
    await p.keyboard.press('Enter');
    await p.getByText('還差 1 場').waitFor();
    await btn('試戴流光').hover();
    await btn('試戴流光').click();
    await p.locator('.tea-orbit').waitFor();
    assert.equal(await p.locator('.tea-controls').count(),0);
    await shot('preview');
    await btn('角色圖鑑').click();
    await p.locator('.hero-album').waitFor();
    assert.equal(await p.locator('.duel-cell').count(),7);
    assert.equal(await p.locator('.tea-rim').count(),0);
    assert.deepEqual(await read(),initial);
    await btn(/香蕉貓/).click();
    await p.getByText('精通 12 場').waitFor();
    await btn('取消').click();
    await btn('競技場').click();
    await p.locator('.duel-equipped').waitFor();
    // Use the actual local vocabulary and the normal transaction and retry paths.
    await p.evaluate(async hits=>{
        const {auth,db,doc,getDoc}=await import('/scripts/duel-local.js');
        const {commitDuel,loadPersonalPool}=await import('/src/utils/duel-service.js');
        const {buildDuelQuestions}=await import('/src/utils/duel-questions.js');
        const uid=auth.currentUser.uid;
        if(uid!=='student-album') throw Error('Local demo required');
        const data=(await getDoc(doc(db,'users',uid))).data();
        const {pool}=await loadPersonalPool(db,uid,data,new Map(),{});
        const id='check-'+hits;
        const rows=buildDuelQuestions(pool).map((q,i)=>{
            const wrong=q.options.find(o=>o.id!==q.target.id).id;
            return {...q,rival:hits===4?wrong:q.target.id,answer:i<hits?q.target.id:wrong,delay:2000,elapsed:3000};
        });
        const match={id,rows,at:Date.now(),hero:0,opponent:1,seasonKey:null,timed:true,reserved:true,rematch:false};
        await commitDuel(db,uid,{kind:'begin',eventId:id,seasonKey:null,previousId:data.duelStartId});
        sessionStorage.setItem('english-quest:unsaved-duel:'+uid,JSON.stringify(match));
    },hits);
    await p.goto(home);
    await btn('重試上場結算').click();
    await p.locator('.duel-recap').waitFor();
    const count=hits===4?29:30;
    const saved=await read();
    assert.equal(saved.heroMastery[0].count,count);
    const report=p.locator('.duel-report');
    assert.equal(await p.locator('.duel-result h2').innerText(),hits===4?'勝利':'落敗');
    assert.match(await report.innerText(),hits===4?/答對未滿 5 題/:/已解鎖「黑糖珍珠頭框」/);
    assert.match(await report.innerText(),hits===4?/金幣 \+25/:/金幣 \+15/);
    assert.ok((await report.innerText()).includes('累計 '+count+' 場'));
    await shot(hits===4?'win4':'loss5');
    await p.locator('.tea-receipt').click();
    await p.locator('.tea-heading').filter({hasText:count+' 場'}).waitFor();
    if(hits===5) {
        assert.ok(await btn('流光').isDisabled());
        await btn('無').click();
        await p.locator('.tea-controls [aria-pressed=true]').filter({hasText:'無'}).waitFor();
        await btn('黑糖').focus();
        await shot('equipment');
        await btn('黑糖').click();
        await p.locator('.tea-rim').waitFor();
    }
    await btn('回顧').click();
    await btn(/^重練/).click();
    for (const {target} of saved.recap.rows.slice(hits)) {
        const options=p.locator('.duel-options button');
        const answer=(await options.allTextContents()).findIndex(value=>value.slice(1)===target.chinese);
        assert.ok(answer>=0);
        await options.nth(answer).click();
        await btn(/下一題|查看訂正結果/).click();
    }
    await btn('回到原回顧').click();
    await report.getByText(/訂正另得/).waitFor();
    await shot('corrected');
    const corrected=await read();
    assert.equal(corrected.duelWallet.coins,saved.duelWallet.coins+10);
    assert.equal(corrected.heroMastery[0].count,count);
    assert.equal(corrected.recap.reviewCoins,10);
    assert.equal(corrected.recap.coins,saved.recap.coins);
    await btn('回競技場').click();
    await btn(/上次對戰回顧/).click();
    await report.getByText(/訂正另得/).waitFor();
    assert.deepEqual(await read(),corrected);
    await btn('回競技場').click();
    await btn(/角色圖鑑/).click();
    await p.locator('.duel-cell').first().getByText('精通 '+count+' 場').waitFor();
    await p.close();
    console.log('Passed',tag,hits,'hits, album, preview, receipts, corrections and replay');
}
try {
    await Promise.all([verify(320,'light',4),verify(390,'dark',5),verify(320,'dark',5),verify(390,'light',4)]);
    assert.deepEqual(errors,[]);
} finally {await browser.close();}
