// Use only the isolated npm run dev:duel server and disposable Chrome profiles.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {testDeckFile} from './trivia-server.mjs';
import {TRIVIA_CARDS} from '../src/constants/triviaData.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:'chrome'});
const base='http://127.0.0.1:5186/';
async function check(width,height,scheme,reduced=false) {
    const profile=width===390?'shine':'packs';
    const p=await browser.newPage({viewport:{width,height},colorScheme:scheme,
        reducedMotion:reduced?'reduce':'no-preference',hasTouch:width<768});
    p.setDefaultTimeout(9000);
    await p.setExtraHTTPHeaders({'x-trivia-fixture':'1'});
    await p.route('**/*',r=>new URL(r.request().url()).origin===base.slice(0,-1)?r.continue():r.abort());
    const errors=[];
    p.on('pageerror',err=>errors.push(err.message));
    const button=name=>p.getByRole('button',{name}).first();
    const click=name=>button(name).click();
    const shot=name=>p.screenshot({path:'outputs/trivia-daily/'+width+'-'+name+'.png'});
    // Only the disposable test page is seeded. No query parameter affects the real draw.
    const roll=value=>p.evaluate(n=>{ Math.random=()=>n; },value);
    const stage=phase=>p.locator('.trivia-popup[data-stage="'+phase+'"]').waitFor();
    const number=n=>'#'+String(n).padStart(3,'0');
    const openRange=n=>p.locator('.trivia-ranges button').nth(Math.floor((n-1)/25)).click();
    const reach=percent=>p.waitForFunction(fraction=>{
        const anim=document.querySelector('.trivia-sheet')?.getAnimations().find(a=>a.animationName==='gold-card');
        return anim && anim.currentTime>=anim.effect.getTiming().duration*fraction;
    },percent);
    const data=()=>p.evaluate(id=>JSON.parse(localStorage.getItem('english-quest-duel-v1-'+id))['users/student-'+id],profile);
    const count=async n=>{
        const d=await data();
        assert.equal(Object.keys(d.triviaCollection).length,n);
        assert.equal(Object.keys(d.triviaRewardClaims).length,n);
    };
    try {
        await p.goto(base+'?student='+profile+'&signedout',{timeout:60000});
        await click(/GOOGLE LOGIN/i);
        await button('隨機券 × 8').waitFor();
        const goldIds=JSON.parse(readFileSync(testDeckFile,'utf8'))['student-'+profile].goldIds;
        // The test runner checks the private file. The app never receives the list.
        const isGold=card=>goldIds.includes(card.id);
        const pickRandom=async gold=>{
            const {triviaCollection:album}=await data();
            const pool=TRIVIA_CARDS.filter(c=>!album[c.id]);
            const index=pool.findIndex(c=>isGold(c)===gold);
            assert.ok(index>=0);
            await roll((index+.5)/pool.length);
        };
        assert.equal(new Set(goldIds).size,20);
        assert.match(await p.locator('.trivia-counts').innerText(),/藍卡 0.*金卡 0\/20/);
        assert.doesNotMatch(await p.locator('.trivia-actions').innerText(),/%/);
        if(profile==='packs'){
            assert.ok(await button('#001 ❔ 未解鎖').isDisabled());
            assert.equal(await button('加入最愛').count(),0);
        }
        await button('隨機券').hover();
        await shot('album');
        await count(0);
        const times=[];
        let chosen;
        for(const color of ['blue','gold']){
            const gold=color==='gold';
            if(!gold) await pickRandom(false);
            if(gold){
                await click('自選券');
                assert.ok(await button('取消選號').evaluate(el=>el===document.activeElement));
                const d=await data();
                if(profile==='shine') assert.equal(d.triviaReading.ids.length,0);
                const puzzle=p.locator('.trivia-picker');
                const numbers=p.locator('.trivia-numbers button');
                const every=[];
                for(let i=1;i<=200;i+=25) {
                    await openRange(i);
                    assert.equal(await puzzle.locator('[aria-pressed="true"]').count(),1);
                    assert.equal(await numbers.count(),25);
                    every.push(...(await numbers.allTextContents()).map(n=>n.replace('✓','')));
                    assert.ok(await puzzle.evaluate(el=>[el,...el.children].every(e=>e.scrollWidth<=e.clientWidth+1)));
                }
                assert.deepEqual(every,TRIVIA_CARDS.map((_,i)=>number(i+1)));
                assert.equal(await puzzle.locator('[title]').count(),0);
                const owned=TRIVIA_CARDS.findIndex(c=>d.triviaCollection[c.id])+1;
                await openRange(owned);
                assert.ok(await button(number(owned)+' 已收藏').isDisabled());
                await p.keyboard.press('Tab');
                await shot('owned-number');
                await p.keyboard.press('Escape');
                await button('自選券 × 4').waitFor();
                await count(1);
                await click('自選券');
                chosen=TRIVIA_CARDS.findLastIndex(card=>isGold(card) && !d.triviaReading.ids.includes(card.id))+1;
                assert.ok(!d.triviaReading.ids.includes(TRIVIA_CARDS[chosen-1].id));
                await openRange(chosen);
                await button(number(chosen)).hover();
                await p.keyboard.press('Tab');
                await button(number(chosen)).focus();
                await shot('choose');
                await count(1);
                if(width===1280) await p.keyboard.press('Enter');
                else if(reduced) await button(number(chosen)).dblclick();
                else await button(number(chosen)).click();
            }else await click('隨機券');
            const dialog=p.locator('.trivia-popup.'+color+'-pack');
            await dialog.waitFor();
            const start=Date.now();
            const manual=width===320;
            if(!reduced){
                await stage('sealed');
                const grip=button('撕開卡包');
                assert.ok(await dialog.evaluate(el=>el.contains(document.activeElement)));
                assert.ok(await p.locator('.trivia-sheet').evaluate(el=>el.inert));
                await p.waitForTimeout(475);
                const box=await grip.boundingBox();
                assert.ok(box.y>0 && box.y+box.height<height);
                if(manual) {
                    await p.mouse.move(box.x+box.width*.07,box.y+box.height*.12);
                    await p.mouse.down();
                }
                await shot(color+'-sealed');
                if(manual) {
                    await p.mouse.move(box.x+box.width*.62,box.y+box.height*.12,{steps:4});
                    const cut=await grip.evaluate(el=>+el.style.getPropertyValue('--cut'));
                    assert.ok(cut>.32 && cut<.85,cut);
                    await shot(color+'-tear');
                    await p.mouse.up();
                }
                await stage('burst');
                assert.equal(await dialog.locator('.gold-aura').count(),Number(gold));
                assert.equal(await dialog.locator('.gold-shine').count(),Number(gold));
                await p.waitForTimeout(gold?410:175);
                await shot(color+'-burst');
                if(gold){
                    await reach(.35);
                    const back=dialog.locator('.pack-cover');
                    assert.equal(await back.locator('strong').innerText(),number(chosen));
                    assert.ok(!(await back.innerText()).includes(TRIVIA_CARDS[chosen-1].title));
                    assert.ok(await back.isVisible());
                    await shot('gold-back');
                    await reach(.71);
                    assert.ok(!(await back.isVisible()));
                    assert.ok(await dialog.locator('.gold-shine i').evaluateAll(stars=>stars.some(el=>+getComputedStyle(el).opacity>.5)));
                    await shot('gold-reveal');
                    await reach(.79);
                    await shot('gold-gleam');
                }
            }
            await stage('card');
            times.push(Date.now()-start);
            assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1 && !el.querySelector('.trivia-sheet').inert));
            assert.equal(await dialog.locator('.gold-shine,.gold-aura,.pack-cover,.pack-grip').count(),0);
            if(gold) {
                const card=TRIVIA_CARDS[chosen-1];
                assert.equal(await p.locator('#trivia-title').innerText(),card.title);
                assert.ok((await dialog.innerText()).includes(number(chosen)));
                assert.ok((await data()).triviaCollection[card.id].isSpecial);
            }
            await count(gold?2:1);
            await shot(color+'-card');
            await click('收回收藏冊');
        }
        if(!reduced && width===390) assert.ok(times[1]>times[0]+500,'gold should have a longer reveal');
        await button('隨機券 × 7').waitFor();
        await button('自選券 × 3').waitFor();
        await click('自選券');
        await openRange(chosen);
        assert.ok(await button(number(chosen)+' 已收藏').isDisabled());
        await button(number(chosen)).scrollIntoViewIfNeeded();
        await shot('number-after');
        await click('取消選號');
        if(TRIVIA_CARDS[chosen-1].group==='world') await click('世界探索');
        await p.getByRole('button',{name:new RegExp('^'+number(chosen))}).first().click();
        await stage('card');
        assert.equal(await p.locator('.pack-grip,.gold-shine,.gold-aura').count(),0);
        await count(2);
        await click('收回收藏冊');
        await click('英文祕密');
        if(!reduced){
            await click('隨機券');
            await stage('sealed');
            await p.keyboard.press('Tab');
            await shot('skip');
            await button('跳過動畫').press('Enter');
            await stage('card');
            await count(3);
            await p.keyboard.press('Escape');
            await click('隨機券');
            await stage('sealed');
            await p.keyboard.press('Escape');
            await stage('card');
            await count(4);
            await click('收回收藏冊');
            await click('隨機券');
            await stage('sealed');
            await p.reload();
            await click(/GOOGLE LOGIN/i);
            await button('隨機券 × 4').waitFor();
            await count(5);
        }
        await click('已擁有');
        await shot('owned');
        if(!reduced) {
            const owned=(await data()).triviaCollection;
            const blueIndex=TRIVIA_CARDS.findIndex(c=>!isGold(c)&&!owned[c.id]);
            await click('自選券');
            await openRange(blueIndex+1);
            const first=button(number(blueIndex+1));
            const id=TRIVIA_CARDS[Number((await first.innerText()).slice(1))-1].id;
            await first.click();
            await stage('sealed');
            await p.locator('.trivia-popup.gold-pack .choice-foil').waitFor();
            if(width===390) {
                await button('撕開卡包').click();
                await stage('burst');
                assert.ok(await p.locator('.trivia-popup.blue-pack .choice-foil').count());
                await shot('choice-blue-burst');
            } else await p.keyboard.press('Escape');
            await stage('card');
            assert.equal(await p.locator('.gold-shine,.gold-aura').count(),0);
            assert.equal((await data()).triviaCollection[id].isSpecial,false);
            assert.match(await p.locator('.pack-result').innerText(),/藍卡/);
            await shot('choice-blue');
            await count(6);
            await click('收回收藏冊');
            await button('自選券 × 2').waitFor();
            await pickRandom(true);
            await click('隨機券');
            await stage('sealed');
            assert.ok(await p.locator('.trivia-popup.blue-pack .random-foil').count());
            if(width===390){
                await button('撕開卡包').click();
                await stage('burst');
                assert.ok(await p.locator('.trivia-popup.gold-pack .gold-aura').count());
                await reach(.7);
                await shot('random-gold-burst');
            } else await p.keyboard.press('Escape');
            await stage('card');
            await count(7);
            assert.match(await p.locator('.pack-result').innerText(),/金卡/);
            const saved=await data();
            assert.equal(saved.triviaCollection[saved.triviaRewardClaims['demo-pack-4'].cardId].isSpecial,true);
            await shot('random-gold');
            await click('收回收藏冊');
            await p.reload();
            await click(/GOOGLE LOGIN/i);
            await button('自選券 × 2').waitFor();
            assert.deepEqual((await data()).triviaCollection,saved.triviaCollection);
        }
        await click('離開收藏冊');
        await click('開啟冒險週報');
        for (const label of ['本週','上週']) {
            if (label==='上週') await click('上週回顧');
            const header=p.getByRole('heading',{name:new RegExp(label+'學習成果')});
            await header.scrollIntoViewIfNeeded();
            assert.match(await header.innerText(),/\d+\/\d+.*\d+\/\d+/);
            await shot(label==='上週'?'previous':'week');
        }
        assert.deepEqual(errors,[]);
        console.log('passed',width,scheme,reduced?'reduced':width===320?'swipe':'autoplay',times);
    }catch(e){
        await shot('error');
        console.error(width,errors,(await p.locator('body').innerText()).slice(0,340));
        throw e;
    }finally{await p.close();}
}
try{
    await check(390,844,'dark');
    await check(320,568,'light');
    await check(1280,900,'light');
    await check(568,320,'dark',true);
}finally{await browser.close();}
