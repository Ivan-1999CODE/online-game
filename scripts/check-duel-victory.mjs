// Run against the isolated npm run dev:duel server. No external requests.
import { unlockCombat } from './test-helpers/unlock-combat.mjs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { heroes } from '../src/utils/duel-rewards.js';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ channel:'chrome' });
const errors = [];
try {
    const page = await browser.newPage({ viewport:{width:390,height:844}, colorScheme:'dark' });
    page.setDefaultTimeout(7000);
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', r => new URL(r.request().url()).hostname === '127.0.0.1'
        ? r.continue() : r.abort());
    await page.addInitScript(() => {
        window.clips = [];
        const start = AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start = function(...args) {
            const sample = this.buffer.getChannelData(0);
            const clip = { duration:this.buffer.duration, peak:sample.reduce((m,v)=>Math.max(m,Math.abs(v)),0) };
            this.addEventListener('ended',()=>{clip.ended=true;});
            window.clips.push(clip);
            return start.apply(this,args);
        };
    });
    const button = name => page.getByRole('button',{name,exact:true});
    const waitForClip = n => page.waitForFunction(n => clips.length===n, n);
    const files = [];
    page.on('response', r => {
        if (r.url().includes('/audio/victory/')) files.push(r.url().split('/').pop());
    });
    await page.goto('http://127.0.0.1:5186/?combat&student=mastery');
    await unlockCombat(page);
    const preview = button('試聽勝利音效');
    for (const [index, name] of heroes.entries()) {
        await button('選角').click();
        await button(name).click();
        await preview.click();
        await waitForClip(index+1);
        if (name==='耄耋' || name==='牛來') {
            assert.equal(files.at(-1), name==='耄耋'?'maodie.mp3':'niulai.mp3');
            await page.screenshot({path:'outputs/combat/victory-'+index+'.png'});
        }
    }
    assert.equal(new Set(files).size,heroes.length);
    assert.equal(files.length,heroes.length);
    const stats=await page.evaluate(()=>clips);
    assert.ok(stats.every(s=>s.duration>.3 && s.duration<2.2 && s.peak>.1 && s.peak<1));
    await button('Mute Music').click();
    await page.waitForFunction(()=>clips.every(s=>s.ended));
    await preview.click();
    await button('Unmute Music').click();
    await button('競技場').click();
    await page.getByRole('button',{name:/角色圖鑑/}).click();
    await page.setViewportSize({width:320,height:568});
    await page.emulateMedia({colorScheme:'light'});
    const listen = page.getByRole('button',{name:/試聽.*的勝利音效/});
    await listen.focus();
    await page.screenshot({path:'outputs/combat/victory-album.png'});
    await listen.press('Enter');
    await waitForClip(heroes.length+1);
    await page.waitForFunction(()=>clips.at(-1).ended);
    assert.equal(files.length,heroes.length);
    // Exercise the real score reveal via the offline trial's retry flow.
    // On a retry there is no match preload, so the only clip requested must
    // belong to the winner. In a tie the cue is synthesised.
    await page.clock.setFixedTime(new Date('2026-12-18T12:00:00+08:00'));
    await page.goto('http://127.0.0.1:5186/?student=rank');
    for (const [outcome, expected] of [['勝利','beat.mp3'],['落敗','maodie.mp3'],['平手',null]]) {
        await page.getByRole('button',{name:/英雄競技場/}).first().waitFor();
        await page.evaluate(async outcome => {
            const {auth,db,doc,getDoc} = await import('/scripts/duel-local.js');
            if (auth.currentUser.uid !== 'student-rank') throw Error('Offline trial only');
            const data=(await getDoc(doc(db,'users','student-rank'))).data();
            const words=Array.from({length:10},(_,i)=>({id:'victory-'+i,word:'test'+i,chinese:'詞'+i}));
            const rows=words.map(target=>({
                target,options:[target,...words.filter(w=>w!==target).slice(0,3)],
                answer:target.id,rival:target.id,elapsed:3000,
                delay:outcome==='平手'?3000:outcome==='勝利'?5000:1000
            }));
            sessionStorage.setItem('english-quest:unsaved-duel:student-rank',JSON.stringify({
                id:crypto.randomUUID(),seasonKey:Object.keys(data.duelSeasons)[0],rows,
                at:Date.now(),timed:true,hero:26,opponent:14,rematch:false
            }));
        },outcome);
        files.length=0;
        await page.reload();
        await page.getByRole('button',{name:/英雄競技場/}).first().click();
        await button('重試上場結算').click();
        await page.locator('.duel-finale h1').getByText(outcome,{exact:true}).waitFor();
        if (expected) await waitForClip(1);
        await page.locator('.duel-finale').waitFor({state:'hidden',timeout:12000});
        assert.deepEqual(files,expected?[expected]:[]);
        assert.equal(await page.evaluate(()=>clips.length),expected?1:0);
        await page.reload();
    }
    assert.deepEqual(errors,[]);
    console.log(heroes.length,'distinct clips decoded. Preview, mute, cache, album and all three outcomes passed.');
} finally {
    await browser.close();
}
