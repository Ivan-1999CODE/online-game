// Two disposable student profiles. Only talk to the loopback dev:duel server.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {TRIVIA_CARDS} from '../src/constants/triviaData.js';
import {testDeckFile,trialDeckStore} from './trivia-server.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:'chrome'});
const base='http://127.0.0.1:5186';
const ids=TRIVIA_CARDS.map(c=>c.id);
const errors=[];
const button=(p,name)=>p.getByRole('button',{name}).first();
const click=(p,name)=>button(p,name).click();
const profile=(p,id)=>p.evaluate(id=>JSON.parse(localStorage.getItem('english-quest-duel-v1-'+id))['users/student-'+id],id);
const deck=id=>JSON.parse(readFileSync(testDeckFile,'utf8'))['student-'+id].goldIds;
const shot=async (p,name)=>{
    assert.ok(await p.locator('.trivia-heading,.trivia-actions,.trivia-counts,.trivia-sheet,dialog').evaluateAll(
        els=>els.every(el=>el.scrollWidth<=el.clientWidth+1)),name+' horizontal overflow');
    await p.screenshot({path:'outputs/trivia-fixed/'+name+'.png',animations:'disabled'});
};
async function open(id,width,colorScheme) {
    const p=await browser.newPage({viewport:{width,height:width===320?568:844},colorScheme,reducedMotion:'reduce'});
    await p.setExtraHTTPHeaders({'x-trivia-fixture':'1'});
    p.setDefaultTimeout(10000);
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
    await p.goto(base+'/?student='+id+'&signedout');
    const initialization=p.waitForResponse(base+'/__trivia');
    await click(p,/GOOGLE LOGIN/i);
    await button(p,'自選券 × 8').waitFor();
    assert.deepEqual(await (await initialization).json(),{});
    assert.equal((await profile(p,id)).triviaDeckVersion,1);
    assert.doesNotMatch(await p.evaluate(()=>JSON.stringify(localStorage)),/goldIds|legacyChanges/);
    return p;
}
async function choose(p,id,index,isSpecial) {
    await click(p,'自選券');
    await p.locator('.trivia-ranges button').nth(Math.floor(index/25)).click();
    const n='#'+String(index+1).padStart(3,'0');
    const b=button(p,n);
    assert.equal(await b.getAttribute('aria-label'),n);
    assert.equal(await b.innerText(),n);
    const receipt=p.waitForResponse(base+'/__trivia');
    await b.click();
    await p.locator('.pack-result').waitFor();
    assert.deepEqual(await (await receipt).json(),{id:ids[index],isSpecial});
    const data=await profile(p,id);
    assert.equal(data.triviaCollection[ids[index]].isSpecial,isSpecial);
    assert.equal(await p.locator('#trivia-title').innerText(),TRIVIA_CARDS[index].title);
    assert.equal(Object.keys(data.triviaRewardClaims).length,1);
    if(isSpecial) await p.getByText(/解鎖徽章「初見金光」/).waitFor();
    await shot(p,id+'-chosen');
    await click(p,'收回收藏冊');
    await p.reload();
    await click(p,/GOOGLE LOGIN/i);
    await button(p,'自選券 × 7').waitFor();
    assert.deepEqual((await profile(p,id)).triviaCollection,data.triviaCollection);
}
mkdirSync('outputs/trivia-fixed',{recursive:true});
try {
    const a=await open('albumA',320,'light');
    const b=await open('albumB',390,'dark');
    await shot(a,'320-start');
    await shot(b,'390-start');
    const ga=deck('albumA'),gb=deck('albumB');
    for(const list of [ga,gb]){
        assert.equal(list.length,20);
        assert.equal(new Set(list).size,20);
        assert.ok(list.every(id=>ids.includes(id)));
    }
    const different=ga.find(id=>!gb.includes(id));
    assert.ok(different,'two students should have different distributions');
    const index=ids.indexOf(different);
    // No lookup from the static file server or the initial profile.
    const raw=await a.request.get(base+'/'+testDeckFile);
    assert.ok([403,404].includes(raw.status()));
    const saved=trialDeckStore(testDeckFile);
    assert.deepEqual(saved({uid:'student-albumA',owned:ids.map(id=>[id,false])}),{});
    assert.deepEqual(saved({uid:'student-albumA',owned:[],draw:{choice:true,chosen:different}}),{id:different,isSpecial:true});
    await choose(a,'albumA',index,true);
    await choose(b,'albumB',index,false);
    const other=await open('albumA',390,'dark');
    await other.evaluate(roll=>{ Math.random=()=>roll; },(index+.5)/ids.length);
    await click(other,'隨機券');
    await other.locator('.pack-result').waitFor();
    assert.equal((await profile(other,'albumA')).triviaCollection[different].isSpecial,true);
    assert.deepEqual(deck('albumA'),ga);
    await other.close();
    console.log('Passed separate students, same-number gold / blue, second browser, reload and private storage');
    // Seed only this isolated browser for the last two redemptions.
    const skipGold=ga.find(id=>id!==different);
    const skipBlue=ids.find(id=>!ga.includes(id));
    const collection=Object.fromEntries(ids.filter(id=>![skipGold,skipBlue].includes(id)).map(id=>[id,{isSpecial:ga.includes(id)}]));
    await a.evaluate(collection=>{
        const key='english-quest-duel-v1-albumA';
        const saved=JSON.parse(localStorage.getItem(key));
        saved['users/student-albumA'].triviaCollection=collection;
        saved.version++;
        localStorage.setItem(key,JSON.stringify(saved));
    },collection);
    await a.reload();
    await click(a,/GOOGLE LOGIN/i);
    await a.getByText(/下包必得金卡/).waitFor();
    await shot(a,'320-before-last-gold');
    await click(a,'隨機券');
    await a.getByText(/解鎖徽章「黃金大師」/).waitFor();
    await shot(a,'320-master');
    await click(a,'收回收藏冊');
    await a.getByText(/金卡已滿，改抽藍卡/).waitFor();
    await click(a,'隨機券');
    await a.getByText(/藍卡已永久收藏/).waitFor();
    await click(a,'收回收藏冊');
    await a.getByText(/已收齊所有卡片/).waitFor();
    assert.match(await a.locator('.trivia-counts').innerText(),/藍卡 180.*金卡 20\/20/);
    assert.ok(await button(a,'隨機券').isDisabled());
    assert.ok(await button(a,'自選券').isDisabled());
    assert.equal(Object.keys((await profile(a,'albumA')).triviaCollection).length,200);
    await shot(a,'320-full');
    await click(a,'離開收藏冊');
    await click(a,'打開英雄徽章館');
    const badges=a.getByRole('region',{name:'金卡收藏徽章'});
    await badges.evaluate(el=>el.scrollIntoView({block:'center'}));
    assert.equal((await badges.innerText()).match(/✓/g)?.length,5);
    assert.ok(await badges.locator('.trivia-badges p').evaluateAll(els=>els.length===5 &&
        els.every(el=>el.clientHeight<=parseFloat(getComputedStyle(el).lineHeight)+1 && el.scrollWidth<=el.clientWidth+1)));
    await shot(a,'320-badges');
    assert.deepEqual(errors,[]);
    console.log('Passed 20th gold badge, fallback, 200/200, disabled buttons and 5 badges');
} finally {
    await browser.close();
}
