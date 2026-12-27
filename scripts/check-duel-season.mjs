// Run against npm run dev:duel. Isolated test profile and simulated Taipei dates only.
import {createRequire} from 'node:module';
import {mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:'chrome'});
const errors=[];
const url='http://127.0.0.1:5186/?combat&student=season&season';
const out='outputs/phase8/';
mkdirSync(out,{recursive:true});
const button=(p,name)=>p.getByRole('button',{name,exact:typeof name==='string'});
const click=(p,name)=>button(p,name).click();
const saved=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('english-quest-duel-v1-season'))['users/student-season']);
async function check(width,height,colorScheme) {
    const context=await browser.newContext({viewport:{width,height},colorScheme,reducedMotion:'reduce'});
    await context.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
    async function open() {
        const p=await context.newPage();
        p.on('pageerror',e=>errors.push(e.message));
        p.setDefaultTimeout(8000);
        await p.clock.setFixedTime(new Date('2027-01-31T23:58:00+08:00'));
        await p.goto(url);
        await p.locator('.season-missions').waitFor();
        return p;
    }
    const p=await open();
    const shot=async name=>{
        const delta=await p.locator('.duel').evaluate(el=>el.scrollWidth-el.clientWidth);
        assert.ok(delta<=1,name+' overflow '+delta);
        if (name==='confirm' || name==='stale') {
            assert.ok(await confirm.evaluate(el=>{
                const group=el.closest('[role=group]').getBoundingClientRect();
                const scroller=el.closest('.duel').getBoundingClientRect();
                return group.top>=scroller.top && group.bottom<=scroller.bottom;
            }),name+' cropped');
        }
        await p.screenshot({path:out+name+width+'.png'});
    };
    const buy='兌換 · 600 金幣';
    const confirm=button(p,'確認兌換');
    const confirmView=async()=>{
        await click(p,buy);
        await confirm.hover();
        await confirm.focus();
        await p.keyboard.press('Shift+Tab');
        assert.ok(await button(p,'取消').evaluate(el=>el.matches(':focus-visible')));
    };
    await shot('fall');
    assert.ok(await button(p,buy).evaluate(el=>el.offsetHeight<=50));
    await confirmView();
    await shot('confirm');
    await click(p,'取消');
    assert.equal((await saved(p)).duelWallet.coins,800);
    await confirmView();
    const b=await open();
    await click(b,'領取盯書獺');
    await p.getByText(/餘額或收藏已更新/).waitFor();
    assert.ok(await confirm.isDisabled());
    await shot('stale');
    await click(p,'取消');
    await confirmView();
    await confirm.click();
    await p.getByText(/已取得存錢鴨/).waitFor();
    await b.locator('[data-kind=coins]').getByText('已取得').waitFor();
    await b.close();
    // Replay the actual paid receipt, then finish the last eligible match twice.
    const result=await p.evaluate(async()=>{
        const {db,auth}=await import('/scripts/duel-local.js');
        const {commitDuel}=await import('/src/utils/duel-service.js');
        const {arenaNow}=await import('/src/utils/arena-session-service.js');
        const uid=auth.currentUser.uid;
        if(uid!=='student-season') throw Error('Offline trial only');
        const commit=act=>commitDuel(db,uid,act,()=>({changed:false}));
        const entries=Object.entries(JSON.parse(localStorage.getItem('english-quest-duel-v1-season')));
        const [path,receipt]=entries.find(([,v])=>v.kind==='claimSeason' && v.spent===600);
        const paid=await commit({...receipt,eventId:path.split('/').at(-1),revision:1});
        const repeat=await commit({...receipt,eventId:'repeat',revision:2});
        const at=Math.floor(arenaNow());
        const rows=Array.from({length:10},(_,i)=>{
            const options=Array.from({length:4},(_,j)=>({id:i+'-'+j,word:'test'+i+j,chinese:'字'+j}));
            return {target:options[0],options,answer:options[i<5?0:1].id,rival:options[0].id,elapsed:1000,delay:700};
        });
        const begin=await commit({kind:'begin',eventId:'last',seasonKey:null});
        if(!begin.forfeit) throw Error('Reservation failed');
        const match={id:'last',seasonKey:null,reserved:true,at,hero:32,opponent:1,rematch:false,rows};
        const act={kind:'finish',eventId:match.id,match};
        await commit(act);
        const {data}=await commit(act);
        return [paid.spent,repeat.stale,paid.data.duelWallet.coins,data.duelWallet.games,data.heroMastery[32].count];
    });
    assert.deepEqual(result,[600,true,200,1,1]);
    await click(p,'領取暴走飯糰');
    await p.getByText(/已取得暴走飯糰/).waitFor();
    await shot('claimed');
    await click(p,'前往角色圖鑑 ›');
    const cell=p.locator('.duel-cell').filter({hasText:'盯書獺'});
    await cell.scrollIntoViewIfNeeded();
    await shot('album');
    await cell.click();
    await click(p,'確認');
    await button(p,/更換角色，目前是盯書獺/).waitFor();
    await shot('lobby');
    await click(p,/賽季任務/);
    const before=await saved(p);
    assert.deepEqual(before.duelWallet.owned,[0,32,33,34]);
    const jump=async day=>{
        await p.clock.setFixedTime(new Date(day+'T00:00:00+08:00'));
        await p.reload();
        await p.locator('.season-missions').waitFor();
        const reveal=button(p,'揭曉名次');
        if (await reveal.isVisible()) {
            await reveal.click();
            await click(p,/稍後再抽|開始本週冒險/);
            await reveal.waitFor({state:'hidden'});
        }
        await button(p,'競技場').click({trial:true});
    };
    await jump('2027-02-01');
    assert.match(await p.locator('.season-missions').innerText(),/背書蝸牛/);
    await button(p,'還差 100 題').waitFor();
    await button(p,'03/01 開放').waitFor();
    await button(p,'04/05 開放').waitFor();
    await shot('spring');
    const after=await saved(p);
    assert.equal(after.duelWallet.hero,32);
    assert.deepEqual(after.duelWallet.owned,before.duelWallet.owned);
    assert.deepEqual(after.heroMastery,before.heroMastery);
    await jump('2027-03-01');
    await button(p,/還差 \d+ 枚/).waitFor();
    await shot('week5');
    await jump('2027-04-05');
    await button(p,'還差 15 場').waitFor();
    const progress=await p.evaluate(async()=>{
        const {auth,db}=await import('/scripts/duel-local.js');
        const {arenaNow,saveArenaAttempt}=await import('/src/utils/arena-session-service.js');
        const at=Math.floor(arenaNow());
        const row={isCorrect:true,selectedAnswer:'字',targetWord:'new',targetId:'demo',targetCategory:'1. 單字',targetChinese:'字'};
        const result={sessionId:'solo',score:200,plannedQuestions:2,completed:true,completedAtMs:at,
            battleLog:[row,{...row,targetId:'two',targetWord:'another'}]};
        const save=()=>saveArenaAttempt({db,userId:auth.currentUser.uid,result,mode:'quiz'});
        await save();
        return (await save()).learning.duelWallet.missions;
    });
    assert.deepEqual(progress,{key:'2027-02',correct:2,games:0});
    await button(p,'還差 98 題').waitFor();
    await shot('week10');
    await jump('2027-07-01');
    await p.getByText(/休賽中/).waitFor();
    assert.equal(await p.locator('.season-goal').count(),0);
    await shot('summer');
    await context.close();
    console.log(width,colorScheme,'season claims, retry, sync, gear, dated releases, solo and rollover passed');
}
try {
    await check(390,844,'dark');
    await check(320,568,'light');
    assert.deepEqual(errors,[]);
} finally {
    if(errors.length)console.error(errors);
    await browser.close();
}
