// npm run dev:duel only. Each run uses a new browser context, never a live account.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync,readFileSync} from 'node:fs';
import {unlockCombat} from './test-helpers/unlock-combat.mjs';
const {chromium} = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({channel:'chrome'});
const output = 'outputs/phase7/';
mkdirSync(output,{recursive:true});
const errors = [];
async function open(context,params='market&shop') {
    const p = await context.newPage();
    p.setDefaultTimeout(6500);
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
    await p.goto('http://127.0.0.1:5186/?combat&student='+params);
    await p.locator('.duel-shop').waitFor();
    return p;
}

async function check(width,height,colorScheme) {
    const c = await browser.newContext({viewport:{width,height},colorScheme,reducedMotion:'reduce'});
    const p = await open(c);
    const button = name=>p.getByRole('button',{name,exact:typeof name==='string'});
    const click = name=>button(name).click();
    const shot = async name=>{
        const overflow = await p.locator('.duel').evaluate(el=>el.scrollWidth-el.clientWidth);
        assert.ok(overflow<=1,name+' overflow '+overflow);
        await p.screenshot({path:output+name+width+'.png'});
    };
    const coins = value=>p.locator('.duel header .gold').filter({hasText:String(value)}).waitFor();
    const selected = (id)=>p.locator('.shop-stage [data-palette="'+id+'"]').waitFor();
    await selected('mint');
    await button('場景').hover();
    await button('配色').focus();
    await shot('shop');
    await click('下一位角色');
    await click(/莓果牛奶/);
    await selected('berry');
    await shot('berry');
    await click('上一位角色');
    await click(/薄荷蘇打/);
    await click(/購買 · 300/);
    assert.ok(await button('確認購買').evaluate(el=>el.getBoundingClientRect().bottom <= el.closest('.duel').getBoundingClientRect().bottom));
    await shot('confirm');
    await click('取消');
    await coins(4000);
    await click(/購買 · 300/);
    await click('確認購買');
    await coins(3700);
    await click('套用配色');
    await button('已套用').waitFor();
    await click('下一位角色');
    assert.ok(await button('套用配色').isEnabled());
    await click('上一位角色');
    await click('場景');
    await p.locator('.shop-stage[data-scene="grove"]').waitFor();
    await shot('grove');
    await click(/花燈水城/);
    await shot('lantern');
    await click(/購買 · 1800/);
    await click('確認購買');
    await coins(1900);
    await click('套用場景');
    await button('已套用').waitFor();
    await click('角色');
    await button(/換 1 張券/).waitFor();
    await click('任務');
    await shot('tasks');
    await click('領取');
    await coins(1910);
    await button('已領取').waitFor();
    await button('已領取').scrollIntoViewIfNeeded();
    await shot('claimed');
    await p.locator('.shop-rules summary').click();
    await p.locator('.shop-rules').scrollIntoViewIfNeeded();
    await shot('rules');
    await p.reload();
    await selected('mint');
    await p.locator('.shop-stage[data-scene="lantern"]').waitFor();
    await coins(1910);
    await click('競技場');
    await p.locator('.duel-stage[data-scene="lantern"] [data-palette="mint"]').waitFor();
    await shot('lobby');
    await click(/跨日學習/);
    await button('已領取').waitFor();
    await click('競技場');
    if (width===390) {
        const words = JSON.parse(readFileSync(new URL('../data.json',import.meta.url),'utf8'));
        const played = [];
        await click(/休閒賽/);
        await p.locator('.duel-live[data-scene="lantern"] [data-palette="mint"]').waitFor({timeout:18000});
        await shot('match');
        for(let n=1;n<=10;n++) {
            await p.getByText('第 '+n+' / 10 題',{exact:true}).waitFor({timeout:11000});
            const word = await p.locator('.duel-prompt').evaluate(el=>el.lastChild.textContent);
            const choices = await p.locator('.duel-options button').allTextContents();
            const index = choices.findIndex(c=>words.some(w=>w.word===word && w.chinese===c.slice(1)));
            assert.ok(index>=0,word);
            played.push(word.toLowerCase());
            await p.locator('.duel-options button').nth(index).click();
        }
        await p.locator('.duel-recap .tea-receipt [data-palette="mint"]').waitFor({timeout:18000});
        await shot('receipt');
        const data = await p.evaluate(async()=>{
            const {auth,getDoc,doc,db} = await import('/scripts/duel-local.js');
            return (await getDoc(doc(db,'users',auth.currentUser.uid))).data();
        });
        const learned = data.duelStudy.learned;
        assert.equal(learned.length,new Set([...learned.slice(0,5),...played]).size);
        assert.ok(played.every(word=>learned.includes(word)));
        assert.equal(data.duelWallet.games,1);
        assert.equal(data.heroMastery[0].count,1);
        await p.goto('http://127.0.0.1:5186/?combat&student=market');
        console.log('10 correct answers verified against previously learned and waiting words');
    }
    await unlockCombat(p);
    await p.locator('.combat-stage[data-scene="lantern"] [data-palette="mint"]').waitFor();
    await shot('combat');
    await p.goto('http://127.0.0.1:5186/?combat&student=market&shop');
    await click(/原色/);
    await click('恢復原色');
    await button('已套用').waitFor();
    await click('場景');
    await click(/免費輪替/);
    await click('恢復免費輪替');
    await button('已套用').waitFor();
    await click('競技場');
    assert.equal(await p.locator('.duel-stage [data-palette]').count(),0);
    assert.match(await p.locator('.duel-stage').getAttribute('data-scene'),/^(coast|castle|peaks)$/);
    const poor = await open(c,'ready&shop');
    assert.ok(await poor.getByRole('button',{name:/還差 300 枚金幣/}).isDisabled());
    await poor.screenshot({path:output+'poor'+width+'.png'});
    await c.close();
    console.log(width,colorScheme,'shop, learning, equipment and restore OK');
}
async function transactions() {
    const c = await browser.newContext({viewport:{width:390,height:844}});
    const a = await open(c);
    const b = await open(c,'market&tasks');
    await a.getByRole('button',{name:/購買 · 300/}).click();
    const result = await b.evaluate(async()=>{
        const {db,auth,getDoc,doc} = await import('/scripts/duel-local.js');
        const {commitDuel} = await import('/src/utils/duel-service.js');
        const {arenaDateKey,arenaWeekRange} = await import('/src/utils/arena-scoring.js');
        const {arenaNow} = await import('/src/utils/arena-session-service.js');
        const uid = auth.currentUser.uid;
        if(uid!=='student-market') throw Error('Requires local market demo');
        const ref = doc(db,'users',uid);
        const read = async()=> (await getDoc(ref)).data();
        const commit = action=>commitDuel(db,uid,action);
        const date = arenaDateKey(arenaNow());
        const week = arenaWeekRange(arenaNow()).startMs;
        const claim = {kind:'claimStudy',date,revision:0,id:5,eventId:'study-1'};
        const first = await commit(claim);
        const repeated = await commit(claim);
        const stale = await commit({...claim,revision:1,eventId:'study-2'});
        const after = await read();
        window.shopTest = {read,ref,commit,week};
        return [first.earned,repeated.earned,stale.stale,after.duelWallet.coins,after.duelStudy.claimed,after.duelWallet.revision];
    });
    assert.deepEqual(result,[10,10,true,4010,[5],1]);
    await a.getByText(/餘額或收藏已更新/).waitFor();
    assert.ok(await a.getByRole('button',{name:'確認購買'}).isDisabled());
    await a.screenshot({path:output+'stale390.png'});
    await a.getByRole('button',{name:'取消'}).click();
    const saved = await b.evaluate(async()=>{
        const {week,commit,read,ref} = window.shopTest;
        const {db,auth,updateDoc} = await import('/scripts/duel-local.js');
        const {arenaNow,saveArenaAttempt} = await import('/src/utils/arena-session-service.js');
        const {arenaDateKey} = await import('/src/utils/arena-scoring.js');
        const buy = {kind:'buyCosmetic',id:'mint',slot:'palette',week,revision:1,eventId:'buy-1'};
        await commit(buy);
        await commit(buy);
        const dup = await commit({...buy,eventId:'buy-2',revision:2});
        const before = (await read()).duelWallet;
        const at = Math.floor(arenaNow());
        const midnight = Date.parse(arenaDateKey(at)+'T00:00:00+08:00');
        const row = {isCorrect:true,selectedAnswer:'字',targetWord:'NEW',targetId:'demo',targetCategory:'1. 單字',targetChinese:'字'};
        const result = {sessionId:'day-change',score:200,plannedQuestions:2,completed:true,completedAtMs:at,
            battleLog:[{...row,answeredAt:midnight-1},{...row,targetWord:'new',answeredAt:midnight}]};
        const save = ()=>saveArenaAttempt({db,userId:auth.currentUser.uid,result,mode:'quiz'});
        await save();
        await save();
        const {duelStudy,duelWallet} = await read();
        const learned = Array.from({length:15},(_,i)=>'test'+i);
        await updateDoc(ref,{duelWallet:{...duelWallet,day:{...duelWallet.day,earned:95}},duelStudy:{...duelStudy,learned}});
        const refused = await commit({kind:'claimStudy',date:arenaDateKey(at),id:15,eventId:'full',revision:duelWallet.revision});
        return [dup.stale,before.coins,before.cosmetics,before.revision,duelStudy.learned.length,duelStudy.learned.at(-1),
            duelWallet.day.earned,duelWallet.coins,duelStudy.claimed,refused.stale,(await read()).duelWallet.coins];
    });
    assert.deepEqual(saved,[true,3710,['mint'],2,6,'new',40,3740,[5],true,3740]);
    await b.getByText('明天再領',{exact:true}).waitFor();
    await b.screenshot({path:output+'limit390.png'});
    await a.getByRole('button',{name:'套用配色'}).waitFor();
    await c.close();
    console.log('Two-tab sync, stale confirmation, purchase and claim retries, Taipei midnight solo save and daily limit OK');
}
try {
    await transactions();
    await check(390,844,'dark');
    await check(320,568,'light');
    assert.deepEqual(errors,[]);
} finally {
    if(errors.length) console.error(errors);
    await browser.close();
}
