// Run against dev:duel only. Each browser context uses a fresh, isolated profile.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readdirSync} from 'node:fs';
const require = createRequire(import.meta.url);
const {chromium} = require('playwright');
const source = ['data.json',...readdirSync('.').filter(f=>/^data_book.*\.json$/.test(f))]
    .flatMap(f=>require('../'+f)).map(r=>({...r,chinese:r.chinese||r.details||r.definitions?.map(d=>'['+d.pos+'] '+d.mean).join(' / ')}));
const browser = await chromium.launch({channel:'chrome'});
const url = 'http://127.0.0.1:5186';
async function run(student,width,height,scheme) {
    const page = await browser.newPage({viewport:{width,height},colorScheme:scheme,
        reducedMotion:width===320?'reduce':'no-preference'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>new URL(r.request().url()).origin===url?r.continue():r.abort());
    await page.clock.setFixedTime(new Date('2026-12-28T12:00:00+08:00'));
    page.setDefaultTimeout(12000);
    const button=name=>page.getByRole('button',{name}).first();
    const click=name=>button(name).click();
    const shot=name=>page.screenshot({path:'outputs/rank-learning/'+student+'-'+width+'-'+name+'.png'});
    const read=()=>page.evaluate(id=>{
        const store=JSON.parse(localStorage.getItem('english-quest-duel-v1-'+id));
        const data=store['users/student-'+id];
        return {stats:Object.values(data.duelSeasons)[0],wallet:data.duelWallet,study:data.duelStudy,
            board:store['duelLeaderboard/2026-09_student-'+id]};
    },student);
    const fits=async()=>assert.ok(await page.locator('.duel').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    const answer=async()=>{
        await click('開始挑戰');
        await click('標準模式');
        await click('FIGHT!');
        const options=page.locator('button.h-14:enabled');
        for(let i=0;i<10;i++){
            await options.first().waitFor();
            const q=(await page.locator('h3.text-rpg-panel').innerText()).trim();
            const answers=await options.allTextContents();
            const k=answers.findIndex(a=>source.some(w=>(w.word?.trim()===q && w.chinese?.trim()===a.trim())
                || (w.chinese?.trim()===q && w.word?.trim()===a.trim())));
            assert.ok(k>=0,JSON.stringify([q,answers]));
            await options.nth(k).click();
            await page.waitForTimeout(130);
        }
        await click('回競技場');
    };
    try {
        await page.goto(url+'/?student='+student+'&signedout');
        await click(/GOOGLE LOGIN/i);
        if(student==='ready'){
            await button('英雄競技場').waitFor();
            await page.evaluate(async()=>{
                const {auth,updateDoc}=await import('/scripts/duel-local.js');
                const {semester,seasonStats}=await import('/src/utils/duel-ranks.js');
                if(auth.currentUser.uid!=='student-ready') throw Error('Local trial required');
                const season=semester(Date.now());
                await updateDoc('users/student-ready',{duelSeasons:{[season.key]:{
                    ...seasonStats({},season),score:2500,peak:2510,wins:99
                }}});
            });
            await page.goto(url+'/?student='+student);
        }
        await click('英雄競技場');
        await page.locator('.rank-words').waitFor();
        if(student==='ready'){
            await page.locator('.rank-summary').filter({hasText:'石牌 I'}).waitFor();
            const snapshot=await read();
            assert.equal(snapshot.stats.beforeLearning.score,2500);
            assert.equal(snapshot.stats.score,700);
            assert.equal(snapshot.board.pending,true);
            await click('前往學習');
            assert.ok(await button('跨日複習').isDisabled());
            await button('學新單字').focus();
            await fits();
            await shot('disabled');
            assert.deepEqual(errors,[]);
            return;
        }
        await fits();
        await shot('lobby');
        const before=await read();
        if(student==='climb'){
            // Deliver a local pending win from 1,990 using only already mastered
            // words. This exercises the regular storage and result sequence.
            await page.evaluate(async()=>{
                const {auth,db,doc,getDoc,getDocs,collection}=await import('/scripts/duel-local.js');
                if(auth.currentUser.uid!=='student-climb') throw Error('Local trial required');
                const data=(await getDoc(doc(db,'users',auth.currentUser.uid))).data();
                const {personalPool}=await import('/src/utils/duel-questions.js');
                const all=(await getDocs(collection(db,'vocabulary'))).docs.map(d=>d.data());
                const targets=personalPool(data,all).pool.filter(w=>data.duelStudy.learned.includes(w.target.word.toLowerCase()))
                    .slice(0,10).map(w=>w.target);
                const rows=targets.map(target=>({target,options:[target,...targets.filter(w=>w!==target).slice(0,3)],
                    answer:target.id,rival:target.id,delay:5000,elapsed:1000}));
                sessionStorage.setItem('english-quest:unsaved-duel:student-climb',JSON.stringify({
                    id:'hold',seasonKey:'2026-09',rows,at:Date.now(),hero:26,opponent:1,timed:true,rematch:false
                }));
            });
            await page.goto(url+'/?student='+student);
            await click('英雄競技場');
            await click('重試上場結算');
            await click('跳過動畫');
            await page.locator('.duel-recap .rank-challenge').waitFor();
            const after=await read();
            assert.equal(after.stats.score,2000);
            assert.equal(after.stats.pending,true);
            assert.equal(after.board.pending,true);
            assert.equal(after.wallet.tickets,before.wallet.tickets);
            assert.ok(!after.wallet.owned.includes(27));
            assert.match(await page.locator('.rank-result').innerText(),/銀牌 I/);
            assert.match(await page.locator('.rank-result').innerText(),/\+10 分/);
            await button('前往學習').scrollIntoViewIfNeeded();
            await shot('recap');
            await click('繼續對戰');
            await click('取消對戰');
            await click('學期排位榜');
            await page.locator('.rank-line[aria-current]').waitFor();
            assert.match(await page.locator('.rank-line[aria-current]').innerText(),/銀牌 I/);
            await click('回競技場');
            await click('上次對戰回顧');
        } else {
            await page.locator('.rank-summary').click();
            await page.locator('.rank-challenge').scrollIntoViewIfNeeded();
            await fits();
            await shot('goal');
        }
        await click('前往學習');
        const choice=button(student==='promote'?'跨日複習':'學新單字');
        await choice.hover();
        await choice.focus();
        await fits();
        await shot('practice');
        if(student==='climb'){
            await click('回競技場');
            assert.deepEqual(errors,[]);
            return;
        }
        await choice.click();
        await button('開始挑戰').waitFor();
        await shot('cards');
        await answer();
        if(student==='promote'){
            await page.locator('.rank-up.major').waitFor();
            await page.waitForTimeout(2000);
            await fits();
            await shot('promotion');
            await click('回競技場');
            const after=await read();
            assert.equal(after.stats.pending,false);
            assert.equal(after.stats.score,2000);
            assert.equal(after.stats.shields,3);
            assert.equal(after.stats.wins,before.stats.wins);
            assert.equal(after.wallet.tickets,before.wallet.tickets+2);
            assert.ok(after.wallet.owned.includes(27));
            assert.equal(after.board.pending,false);
            assert.equal(after.study.learned.length,49);
            await click('收下今日印章');
            await page.locator('.rank-summary').filter({hasText:'金牌 III'}).waitFor();
            await shot('promoted');
            await page.goto(url+'/?student='+student);
            await click('英雄競技場');
            await page.locator('.rank-summary').filter({hasText:'金牌 III'}).waitFor();
            assert.equal((await read()).wallet.tickets,after.wallet.tickets);
        } else {
            await click('收下今日印章');
            await page.locator('.rank-words').filter({hasText:'95 / 100'}).waitFor();
            assert.equal((await read()).stats.pending,true);
            await shot('updated');
        }
        assert.deepEqual(errors,[]);
    } catch(e) {
        console.log(student,errors,(await page.locator('body').innerText()).slice(0,600));
        await shot('error');
        throw e;
    } finally {await page.close();}
}
try {
    await run('ready',320,568,'light');
    await run('climb',390,844,'dark');
    await run('gate',320,568,'light');
    await run('promote',390,844,'dark');
    await run('promote',320,568,'light');
    console.log('Verified local ranking, cap, recap, review, new words, promotion and single payout.');
} finally {await browser.close();}
