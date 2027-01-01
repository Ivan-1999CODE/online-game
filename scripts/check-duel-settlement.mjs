// Run against npm run dev:duel only. Every test uses a fresh, isolated browser profile.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {unlockCombat} from './test-helpers/unlock-combat.mjs';
const {chromium} = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({channel:'chrome'});
const url = 'http://127.0.0.1:5186/?combat&student=blue';
const errors = [];
async function open(context) {
    const page = await context.newPage();
    await page.setExtraHTTPHeaders({'x-trivia-fixture':'1'});
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', r => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
    await page.goto(url);
    await page.locator('.duel-equipped').waitFor();
    await attach(page);
    return page;
}
async function attach(page) {
    await page.evaluate(async () => {
        const {db,auth,getDoc,doc} = await import('/scripts/duel-local.js');
        const {commitDuel} = await import('/src/utils/duel-service.js');
        const {semester} = await import('/src/utils/duel-ranks.js');
        const uid = auth.currentUser.uid;
        if (uid !== 'student-blue') throw Error('Local trial required');
        const read = async () => (await getDoc(doc(db,'users',uid))).data();
        const {arenaNow}=await import('/src/utils/arena-session-service.js');
        const commit = action => commitDuel(db,uid,action);
        const make = (id,log,ranked=false) => {
            const at = Math.floor(arenaNow())-250;
            return {id,at,seasonKey:ranked ? semester(at).key : null,reserved:true,hero:0,
                opponent:1,rematch:false,timed:true,rows:[...log].map((c,i) => {
                    const options = Array.from({length:4},(_,j)=>({id:'id'+i+j,word:'word'+i+j,chinese:'意思'+i+j}));
                    return {options,target:options[0],rival:options[1].id,delay:1000,
                        answer:c==='-' ? null : options[c==='y'?0:1].id,elapsed:c==='-'?10000:9999};
                })};
        };
        const begin = async match => {
            const data = await read();
            return commit({kind:'begin',eventId:match.id,previousId:data.duelStartId,
                seasonKey:match.seasonKey,score:data.duelSeasons?.[match.seasonKey]?.score || 0});
        };
        const finish = async match => {
            const result=await commit({kind:'finish',match,eventId:match.id});
            if(!result.recap) throw Error('Missing receipt for '+match.id+', closed='+result.closed);
            return result;
        };
        window.trial = {commit,read,make,begin,finish};
    });
}
async function idle(width,log,reason) {
    const context = await browser.newContext({viewport:{width,height:width===320?568:844},
        colorScheme:width===320?'light':'dark',reducedMotion:'reduce'});
    const p = await open(context);
    await p.evaluate(async log=>{
        const {make,begin} = window.trial;
        const match = make('idle',log,true);
        await begin(match);
        sessionStorage.setItem('english-quest:unsaved-duel:student-blue',JSON.stringify(match));
    },log);
    await p.reload();
    await attach(p);
    await p.getByText('重試上場結算').click();
    const recap = p.locator('.duel-recap');
    await recap.waitFor();
    const text = await recap.innerText();
    assert.ok(text.includes(reason) && text.includes('不計打卡與完賽') && text.includes('金幣 +0') && !text.includes('週聯賽'),text);
    assert.ok(await p.locator('.duel').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await p.screenshot({path:'outputs/duel-settlement/idle-'+width+'.png'});
    const result = await p.evaluate(async () => {
        const {commit,make,begin,finish,read} = window.trial;
        const data = await read();
        const recap = (await finish(make('idle','yyyyyyyyyy',true))).recap;
        const correct = (matchId,id) => commit({kind:'correct',eventId:matchId+'-'+id,matchId,id,answer:id});
        for (const row of recap.rows) if (row.answer!==row.target.id) await correct('idle',row.target.id);
        const after = await read();
        const good = make('valid','yyyyynnnnn');
        await begin(good);
        const receipt = (await finish(good)).recap;
        for (const row of good.rows.slice(5)) await correct('valid',row.target.id);
        await correct('valid',good.rows[9].target.id);
        const end = await read();
        return {idle:data.duelWallet,after:after.duelWallet,stamped:data.engagement?.adventure?.totalDays,validDays:end.engagement.adventure.totalDays,
            mastery:end.heroMastery[0].count,coins:receipt.coins,wallet:end.duelWallet,reason:recap.idleReason};
    });
    assert.equal(result.reason,reason);
    assert.deepEqual(result.after,result.idle);
    assert.equal(result.idle.games,0);
    assert.equal(result.idle.day,undefined);
    assert.ok(!result.stamped);
    assert.equal(result.validDays,1);
    assert.equal(result.coins,25);
    assert.equal(result.wallet.coins,35);
    assert.equal(result.wallet.corrections,5);
    assert.equal(result.wallet.games,1);
    assert.equal(result.mastery,1);
    await context.close();
    console.log('Passed',width,reason);
}
async function studyReward(correction) {
    const context=await browser.newContext({viewport:{width:320,height:568},reducedMotion:'reduce'});
    const page=await open(context);
    await page.evaluate(async correction=>{
        const {updateDoc}=await import('/scripts/duel-local.js');
        const {arenaDateKey,arenaWeekRange,ARENA_DAY_MS}=await import('/src/utils/arena-scoring.js');
        const start=arenaWeekRange(Date.now()).startMs;
        const dates=[12,11,5,4].map(i=>arenaDateKey(start-i*ARENA_DAY_MS));
        await updateDoc('users/student-blue',{engagement:{version:3,adventure:{dates,totalDays:4}}});
        const {make,begin}=window.trial;
        const game=make('bonus',correction?'yyyynnnnnn':'yyyyynnnnn');
        await begin(game);
        sessionStorage.setItem('english-quest:unsaved-duel:student-blue',JSON.stringify(game));
    },correction);
    await page.reload();
    await attach(page);
    await page.getByText('重試上場結算').click();
    await page.locator('.duel-recap').waitFor();
    if (!correction) {
        await page.getByText(/打卡獎勵 · 隨機券 ×1/).waitFor();
        await page.screenshot({path:'outputs/duel-settlement/study-reward.png'});
    }
    const result=await page.evaluate(async correction=>{
        const {make,begin,finish,commit,read}=window.trial;
        const {weeklyTickets}=await import('/src/utils/adventure.js');
        const first=(await finish(make('bonus','yyyyynnnnn'))).recap;
        if(correction) for (const row of first.rows.slice(4)) {
            const id=row.target.id;
            await commit({kind:'correct',eventId:'bonus-'+id,matchId:first.id,id,answer:id});
        }
        const after=(await finish(make('bonus','yyyyynnnnn'))).recap;
        const retry=make('again','yyyyyyyyyy');
        await begin(retry);
        const last=(await finish(retry)).recap;
        const data=await read();
        return {before:first.studyReward?.awards,after:after.studyReward?.awards,again:last.studyReward,
            days:data.engagement.adventure.totalDays,keys:weeklyTickets(data,Date.now()).map(t=>t.key)};
    },correction);
    assert.deepEqual(result.before,correction?undefined:['隨機券 ×1']);
    assert.deepEqual(result.after,['隨機券 ×1']);
    assert.equal(result.again,undefined);
    assert.equal(result.days,5);
    assert.deepEqual(result.keys,['study-total/5']);
    await context.close();
    console.log('Passed 2+2+1, same-day retry and '+(correction?'full corrections':'five correct answers'));
}

async function zeroHits(width,loss) {
    const context=await browser.newContext({viewport:{width,height:width===320?568:844},
        colorScheme:width===320?'light':'dark',reducedMotion:'reduce'});
    const p=await open(context);
    await p.evaluate(async loss=>{
        const {make,begin}=window.trial;
        const game=make('zero','nnnnnnnnnn');
        if(loss) game.rows[0].rival=game.rows[0].target.id;
        await begin(game);
        sessionStorage.setItem('english-quest:unsaved-duel:student-blue',JSON.stringify(game));
    },loss);
    await p.reload();
    await attach(p);
    await p.getByText('重試上場結算').click();
    const recap=p.locator('.duel-recap');
    await recap.waitFor();
    assert.equal(await recap.locator('.duel-result h2').innerText(),loss?'落敗':'平手');
    const text=await recap.innerText();
    for(const t of ['全錯不打卡','金幣 +0','本場與訂正不發金幣','答對 0 / 10 題']) assert.ok(text.includes(t),text);
    assert.doesNotMatch(text,/不計場次|中離/);
    assert.ok(await p.locator('.duel').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await p.screenshot({path:'outputs/duel-settlement/zero-'+width+'.png'});
    await p.getByRole('button',{name:'重練 10 題'}).click();
    await p.getByText(/本場訂正不發金幣/).waitFor();
    const result=await p.evaluate(async()=>{
        const {commit,make,begin,finish,read}=window.trial;
        const {recap}=await finish(make('zero','yyyyyyyyyy'));
        const correct=(matchId,id)=>commit({kind:'correct',eventId:matchId+'-'+id,matchId,id,answer:id});
        for(const row of recap.rows) await correct('zero',row.target.id);
        await correct('zero',recap.rows[0].target.id);
        const after=await read();
        const retry=(await finish(make('zero','yyyyyyyyyy'))).recap;
        const next=make('after-zero','ynnnnnnnnn');
        await begin(next);
        const earned=(await finish(next)).recap;
        const zeroDays=after.engagement.adventure.totalDays;
        for(const row of next.rows.slice(1,9)) await correct(next.id,row.target.id);
        const partial=(await read()).engagement.adventure.totalDays;
        await correct(next.id,next.rows[9].target.id);
        const done=(await read()).engagement.adventure.totalDays;
        return {zeroDays,partial,done,after:after.duelWallet,zero:retry,earned,end:(await read()).duelWallet};
    });
    assert.equal(result.zero.corrected.length,10);
    assert.equal(result.zero.arenaEligible,false);
    assert.equal(result.zero.arenaScore,0);
    assert.equal(result.zero.reviewCoins,undefined);
    assert.equal(result.after.coins,0);
    assert.equal(result.after.day,undefined);
    assert.equal(result.earned.added,undefined);
    assert.deepEqual([result.zeroDays,result.partial,result.done],[0,0,1]);
    assert.equal(result.earned.coins,25);
    assert.equal(result.end.coins,35);
    await context.close();
    console.log('Passed',width,loss?'0/10 loss':'0/10 draw','including reviews, duplicate finish and next first bonus');
}
async function mastery() {
    const context = await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
    const [a,b] = await Promise.all([open(context),open(context)]);
    await b.getByRole('button',{name:/角色圖鑑/}).click();
    const album = (id,count)=>b.locator('.duel-cell').nth(id).getByText('精通 '+count+' 場',{exact:true}).waitFor();
    await album(0,0);
    const classic = await a.evaluate(async () => {
        const {begin,finish,make} = window.trial;
        const match = make('first','yyyyynnnnn');
        await begin(match);
        return (await finish(match)).data.heroMastery;
    });
    assert.deepEqual(classic,{0:{count:1}});
    await album(0,1);
    await a.reload();
    await a.bringToFront();
    await unlockCombat(a);
    await a.getByRole('button',{name:'暖身'}).click();
    await a.getByRole('button',{name:'開始對戰'}).click();
    // Drop the acknowledgement AFTER the transaction commits, then reload and retry.
    await a.evaluate(()=>{
        const request = navigator.locks.request.bind(navigator.locks);
        navigator.locks.request = async (...args)=>{
            const result = await request(...args);
            if (result?.kind==='combatMastery') throw Error('Simulated disconnect');
            return result;
        };
    });
    const words = JSON.parse(readFileSync(new URL('../data.json',import.meta.url),'utf8'));
    const retry = a.getByRole('button',{name:'重試儲存'});
    for (let i=0;i<34;i++) {
        await a.locator('.duel-options button:enabled').first().or(retry).waitFor();
        if (await retry.isVisible()) break;
        const word = await a.locator('.duel-prompt').evaluate(el=>el.lastChild.textContent);
        const choices = await a.locator('.duel-options button').allTextContents();
        const k = choices.findIndex(c=>words.some(w=>w.word===word && w.chinese===c.slice(1)));
        assert.ok(k>=0,word);
        await a.locator('.duel-options button').nth(k).click();
    }
    await retry.waitFor();
    await album(0,2);
    await a.reload();
    await retry.click();
    await a.locator('.tea-receipt').filter({hasText:'累計 2 場'}).waitFor();
    assert.match(await a.locator('.combat-result > small').innerText(),/^暖身/);
    assert.equal(await a.locator('.combat-survey').count(),0);
    await a.screenshot({path:'outputs/duel-settlement/retry.png'});
    assert.match(await a.locator('.duel-report').innerText(),/即時切磋不發金幣/);
    await a.getByRole('button',{name:/查看全部作答/}).click();
    await a.locator('.tea-receipt').click();
    await a.locator('.tea-heading').filter({hasText:'2 場'}).waitFor();
    await a.getByRole('button',{name:'戰報',exact:true}).click();
    await a.getByRole('button',{name:/只看錯題/}).waitFor();
    await a.locator('.tea-receipt').filter({hasText:'累計 2 場'}).waitFor();
    assert.equal(await a.evaluate(()=>sessionStorage.getItem('english-quest:unsaved-combat:student-blue')),null);
    await attach(a);
    const initial = await b.evaluate(async ()=>(await window.trial.read()).duelWallet);
    assert.equal(initial.games,1);
    const award = (page,eventId,hero,borrowed=false)=>page.evaluate(async ({eventId,hero,borrowed})=>{
        const rows = Array.from({length:5},(_,id)=>({id,target:{id}}));
        return (await window.trial.commit({kind:'combatMastery',eventId,hero,borrowed,rows})).mastery;
    },{eventId,hero,borrowed});
    assert.equal((await award(a,'loan',1)).count,0);
    await a.evaluate(async ()=>{
        const {doc,db,updateDoc} = await import('/scripts/duel-local.js');
        const w = (await window.trial.read()).duelWallet;
        await updateDoc(doc(db,'users','student-blue'),{duelWallet:{...w,hero:1,owned:[0,1],seen:[0,1]}});
    });
    await album(1,0);
    assert.equal((await award(b,'loan-retry',1,true)).count,0);
    await Promise.all([award(a,'banana',1),award(b,'banana',1)]);
    await album(1,1);
    await album(0,2);
    await b.screenshot({path:'outputs/duel-settlement/album.png'});
    await Promise.all([award(a,'another-frog',0),award(b,'another-cat',1)]);
    const data = await b.evaluate(async ()=>{
        const {finish,make} = window.trial;
        return (await finish(make('first','yyyyynnnnn'))).data;
    });
    assert.deepEqual(data.heroMastery,{0:{count:3},1:{count:2}});
    assert.deepEqual(data.duelWallet,{...initial,hero:1,owned:[0,1],seen:[0,1]});
    for (let n=0;n<40;n++) {
        await Promise.all([award(a,'a-'+n,0),award(b,'b-'+n,1)]);
    }
    await album(0,43);
    await album(1,42);
    const saved = await a.evaluate(async ()=>(await window.trial.read()).heroMastery);
    assert.deepEqual(saved,{0:{count:43},1:{count:42}});
    await context.close();
    console.log('Passed cross-mode, lost acknowledgement, reload, duplicate retries and two-tab sync');
}
try {
    await Promise.all([idle(320,'----------','全場未作答'),idle(390,'yyyyy---nn','連續 3 題逾時')]);
    await Promise.all([zeroHits(320,false),zeroHits(390,true)]);
    await Promise.all([studyReward(false),studyReward(true)]);
    await mastery();
    assert.deepEqual(errors,[]);
} finally {await browser.close();}
