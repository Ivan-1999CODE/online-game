// Run against npm run dev:duel with Playwright available, using only the local demo.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ channel:'chrome' });
const errors = [];
try {
    for (const [width, height, scenario] of [[390,844,'fifth'],[320,568,'perfect'],[1280,850,'draw']]) {
        const reduced = scenario === 'perfect';
        const page = await browser.newPage({ viewport:{width,height}, colorScheme:width===390?'dark':'light',
            reducedMotion:reduced?'reduce':'no-preference' });
        page.setDefaultTimeout(10000);
        page.on('pageerror', e => errors.push(e.message));
        await page.route('**/*', r => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
        await page.clock.setFixedTime(new Date('2026-12-18T12:00:00+08:00'));
        const snap = name => page.screenshot({path:'outputs/duel-gains/' + scenario + '-' + name + '.png'});
        const click = name => page.getByRole('button',{name}).first().click();
        await page.goto('http://127.0.0.1:5186/?student=rank');
        await page.getByRole('button',{name:'英雄競技場'}).first().waitFor();
        await page.evaluate(async scenario => {
            const {auth,db,doc,getDoc,updateDoc} = await import('/scripts/duel-local.js');
            if (auth.currentUser.uid !== 'student-rank') throw Error('Not the isolated demo');
            const user = doc(db,'users','student-rank');
            const {duelSeasons} = (await getDoc(user)).data();
            const seasonKey = Object.keys(duelSeasons)[0];
            const score = scenario === 'perfect' ? 2499 : 2290;
            Object.assign(duelSeasons[seasonKey],{score,peak:score,streak:4});
            await updateDoc(user,{duelSeasons});
            const words = Array.from({length:10},(_,i)=>({id:'gain-'+i,word:'word'+i,chinese:'詞'+i}));
            const rows = words.map((target,i)=>{
                const options = [target,...words.filter(w=>w!==target).slice(0,3)];
                const answer = i<8 || scenario==='perfect' ? target.id : options[1].id;
                return {target,options,answer,rival:answer,elapsed:1000,delay:scenario==='draw'?1000:5000};
            });
            sessionStorage.setItem('english-quest:unsaved-duel:student-rank',JSON.stringify({
                id:scenario,seasonKey,rows,at:Date.now(),timed:true,hero:26,opponent:1,rematch:false
            }));
        },scenario);
        await page.reload();
        await click('英雄競技場');
        await click('重試上場結算');
        const finale = page.locator('.duel-finale');
        await finale.waitFor();
        if (!reduced) await snap('counting');
        await page.waitForFunction(()=>document.querySelector('.duel-settlement:not(.pending) .rank-result'));
        const layout = await page.locator('.duel').evaluate(el=>[el.clientWidth,el.clientHeight,el.scrollWidth,el.scrollHeight]);
        console.log(scenario,layout);
        const read = () => finale.locator('.rank-gain, .rank-balance').evaluateAll(els=>
            els.map(el=>Number(getComputedStyle(el).opacity)>0));
        if (scenario==='fifth') {
            assert.match(await finale.innerText(),/5 連勝！/);
            assert.deepEqual(await read(),[false,false,false,false]);
            for (let i=0;i<4;i++) {
                await page.waitForFunction(i=>Number(getComputedStyle(
                    document.querySelectorAll('.duel-finale .rank-gain, .duel-finale .rank-balance')[i]).opacity)>.95,i);
                assert.deepEqual(await read(),[0,1,2,3].map(n=>n<=i));
                await snap('step-'+i);
            }
            assert.deepEqual(await finale.locator('.rank-gain').allTextContents(),['勝利+20','答對獎勵+8','連勝獎勵+3']);
            assert.match(await finale.innerText(),/\+31 分/);
            await page.keyboard.press('Tab');
            await finale.locator('button').hover();
            await page.waitForTimeout(600);
            await snap('total');
            await page.locator('.duel-recap').waitFor();
            await snap('recap');
            assert.match(await page.locator('.duel-recap').innerText(),/\+31 分/);
        } else if (reduced) {
            assert.deepEqual(await read(),[true,true,true,true,true]);
            assert.equal(await finale.evaluate(el=>el.getAnimations({subtree:true}).length),0);
            assert.match(await finale.innerText(),/\+38 分/);
            await snap('total');
            await click('查看晉級');
            await page.locator('.rank-up.major').waitFor();
        } else {
            assert.deepEqual(await finale.locator('.rank-gain').allTextContents(),['平手+10','答對獎勵+8']);
            await click('跳過動畫');
            await page.locator('.duel-recap').waitFor();
            assert.match(await page.locator('.duel-recap').innerText(),/\+18 分/);
        }
        assert.deepEqual(layout.slice(0,2),layout.slice(2));
        await page.close();
    }
    assert.deepEqual(errors,[]);
} finally { await browser.close(); }
