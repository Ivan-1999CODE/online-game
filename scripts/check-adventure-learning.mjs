import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {chromium}=require('playwright');
const browser=await chromium.launch({channel:'chrome'});
const words=require('../data.json');
const phrase=require('../src/data/phraseLibrary.json').parts[0].groups[0];
const url='http://127.0.0.1:5186/?student=';
async function check(kind) {
    const student=kind==='bonus'?'bonus':kind==='perfect'?'stars':'blue';
    const small=kind==='phrase'||kind==='perfect';
    const initial=kind==='bonus'?4:kind==='perfect'?139:0;
    const p=await browser.newPage({viewport:small?{width:320,height:568}:{width:390,height:844},colorScheme:small?'light':'dark',reducedMotion:small?'reduce':'no-preference'});
    await p.setExtraHTTPHeaders({'x-trivia-fixture':'1'});
    const errors=[];
    await p.clock.setFixedTime(new Date('2026-12-27T12:00:00+08:00'));
    p.setDefaultTimeout(12000);
    await p.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
    p.on('pageerror',err=>errors.push(err.message));
    p.on('console',msg=>{if(msg.type()==='error' && msg.text().includes('儲存')) console.error(msg.text())});
    const btn=name=>p.getByRole('button',{name}).first();
    const click=name=>btn(name).click();
    const checkPracticeFocus=async()=>{
        assert.equal(await p.locator('.duel-progress').count(),0);
        assert.equal(await p.getByRole('button',{name:/競技場|排位賽|來打一場/}).count(),0);
    };
    const shot=name=>p.screenshot({path:'outputs/adventure-local/'+kind+'-'+name+'.png'});
    try {
        await p.goto(url+student+'&signedout',{timeout:90000});
        await click(/GOOGLE LOGIN/i);
        if(kind==='perfect'){
            await btn('開啟冒險週報').waitFor();
            await p.evaluate(async()=>{
                const {updateDoc}=await import('/scripts/duel-local.js');
                const {arenaDateKey,ARENA_DAY_MS}=await import('/src/utils/arena-scoring.js');
                const dates=Array.from({length:139},(_,i)=>arenaDateKey(Date.now()-(139-i)*ARENA_DAY_MS));
                await updateDoc('users/student-stars',{engagement:{version:3,adventure:{dates,totalDays:139,
                    lastDate:dates.at(-1),bestStreak:139,currentStreak:139}}});
            });
            await p.goto(url+student);
        }
        await btn('開啟冒險週報').waitFor();
        const data=()=>p.evaluate(id=>JSON.parse(localStorage.getItem('english-quest-duel-v1-'+id))['users/student-'+id],student);
        assert.equal((await data()).engagement.adventure.totalDays,initial);
        const isPhrase=kind!=='easy';
        if(isPhrase){
            await click('完整片語庫');
            await click(/PART I：/i);
            await click(phrase.title);
            await click('開始最多');
        }else{
            await click(/UNIT 1 /);
            await click('簡單模式');
            await click('單字寶箱 A');
            await btn('開始挑戰').waitFor();
            await checkPracticeFocus();
            await click('開始挑戰');
        }
        await click('標準模式');
        await click('FIGHT!');
        const options=p.locator('button.h-14:enabled');
        for(let i=0;i<25;i++){
            await options.first().or(btn('CONTINUE')).waitFor();
            if(await btn('CONTINUE').isVisible()) break;
            const question=await p.locator('h3.text-rpg-panel').innerText();
            const answers=await options.allTextContents();
            const source=isPhrase?phrase.phrases:words;
            const k=answers.findIndex(a=>source.some(w=>
                w.word===question && w.chinese===a || w.chinese===question && w.word===a));
            assert.ok(k>=0,question);
            await options.nth(k).click();
            await p.waitForTimeout(125);
        }
        await btn('CONTINUE').waitFor();
        await checkPracticeFocus();
        await shot('result');
        await click('CONTINUE');
        await btn('收下今日印章').waitFor();
        if(initial) {
            await btn('前往冷知識收藏冊').hover();
            await p.keyboard.press('Tab');
            await p.waitForTimeout(700);
            const notice=await p.locator('.login-stamp-card').innerText();
            assert.match(notice,/隨機券 ×1/);
            if(kind==='perfect'){
                assert.match(notice,/自選券 ×1/);
                assert.match(notice,/全勤星星 ×1/);
                assert.match(notice,/解鎖流星光環/);
            }
        }
        await shot('stamp');
        assert.ok(await p.locator('.login-stamp-card').evaluate(el=>el.scrollHeight<=el.clientHeight+1),'stamp fits the console');
        if(initial) {
            await click('前往冷知識收藏冊');
            await click('隨機券');
            await p.locator('.trivia-popup[data-stage="card"]').waitFor();
            await p.getByText(/[藍金]卡已永久收藏/).waitFor();
            await p.waitForTimeout(600);
            await shot('flip');
            await p.keyboard.press('Escape');
            await click('離開收藏冊');
            await btn('開始最多').waitFor();
        } else await click('收下今日印章');
        await p.goto(url+student);
        await btn('開啟冒險週報').waitFor();
        const saved=await data();
        assert.equal(saved.engagement.adventure.totalDays,initial+1);
        if(initial) assert.equal(Object.keys(saved.triviaCollection).length,1);
        const [a]=Object.values(saved.arenaHistory);
        assert.equal(a.arenaScore,undefined);
        assert.equal(a.rank,isPhrase?'S':'B');
        assert.equal(saved.weeklyArenaResults,undefined);
        await click('開啟冒險週報');
        await btn(initial?'收藏冊 › 隨機券':'收藏冊 › 隨機券 0').waitFor();
        if(initial) {
            await p.getByText('跨週累積 '+(initial+1)+' 天 · 已得 '+(initial+1)/5+' 張').waitFor();
            await p.getByRole('img',{name:'下一張隨機券進度 0 / 5 天'}).waitFor();
        }
        assert.deepEqual(errors,[]);
        await shot('report');
        console.log(kind,a.rank,a.correctCount,a.totalQuestions,'one stamp after reload');
    } catch(e) {
        console.error((await p.locator('body').innerText()).slice(0,450));
        await shot('error');
        throw e;
    } finally {await p.close();}
}
try {
    for(const kind of ['bonus','perfect','phrase','easy']) await check(kind);
} finally {await browser.close();}
