import { createRequire } from 'node:module';
import { unlockCombat } from './test-helpers/unlock-combat.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const {chromium}=createRequire(import.meta.url)('playwright');
const words=JSON.parse(readFileSync(new URL('../data.json',import.meta.url),'utf8'));
const browser=await chromium.launch({channel:'chrome'});
const base='http://127.0.0.1:5186/?combat&student=';
const errors=[];
async function open(width,profile) {
    const page=await browser.newPage({viewport:{width,height:width===320?568:844},
        colorScheme:width===390?'dark':'light',reducedMotion:width===320?'reduce':'no-preference'});
    page.on('pageerror',e=>{errors.push(e.message);console.error(e);});
    page.setDefaultTimeout(30000);
    await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
    await page.goto(base+profile);
    await page.locator('.duel').waitFor();
    return page;
}
async function shot(page,name) {
    await page.screenshot({path:'outputs/frog/'+name+'.png'});
    assert.ok(await page.locator('.duel').evaluate(el=>el.scrollWidth<=el.clientWidth+1),name);
}
async function preview(width) {
    const p=await open(width,'frog&mastery');
    const btn=name=>p.getByRole('button',{name,exact:true});
    await p.locator('.tea-orbit').waitFor();
    await p.waitForTimeout(1700);
    await shot(p,width+'-preview');
    if (width===320) {
        assert.ok(await btn('重播出場').isHidden());
        assert.equal(await p.locator('.tea-bounce').evaluate(el=>getComputedStyle(el).animationName),'none');
    } else {
        await btn('重播出場').click();
        await p.waitForTimeout(960);
        await shot(p,width+'-splash');
    }
    await btn('黑糖').hover();
    await btn('黑糖').click();
    await p.locator('[aria-pressed=true]').filter({hasText:'黑糖'}).waitFor();
    await p.getByRole('switch').click();
    await p.locator('[aria-checked=false]').waitFor();
    await p.reload();
    await p.locator('[aria-checked=false]').waitFor();
    assert.equal(await p.locator('[aria-pressed=true]').innerText(),'黑糖');
    await btn('流光').focus();
    await shot(p,width+'-settings');
    await p.getByText('199 場',{exact:true}).click();
    await p.locator('.tea-heading').filter({hasText:'199 場'}).waitFor();
    assert.ok(await btn('流光').isDisabled());
    await p.locator('.tea-demo').scrollIntoViewIfNeeded();
    await shot(p,width+'-rewards');
    await p.getByText('29 場',{exact:true}).click();
    await btn('試戴黑糖').click();
    await p.locator('.tea-rim').waitFor();
    await btn('結束試戴').click();
    assert.equal(await p.locator('.tea-rim').count(),0);
    await p.close();
    console.log('preview',width,'passed');
}
async function battle(live,firstFrame=false) {
    const profile=live?'frog199':firstFrame?'frog29':'frog59';
    const p=await open(390,profile);
    const loc=s=>p.locator(s);
    const tag=live?'live':firstFrame?'frame':'classic';
    await loc('.duel-equipped').waitFor();
    await shot(p,tag+'-lobby');
    if (live) {
        await unlockCombat(p);
        await p.getByRole('button',{name:'暖身'}).click();
        await p.getByRole('button',{name:'開始對戰'}).click();
        await loc('.combat-stage .tea-bounce').waitFor();
    } else {
        await p.getByRole('button',{name:/休閒賽/}).click();
        await loc('.entry-field').waitFor();
        assert.equal(await loc('.entry-field .tea-rim').count(),firstFrame?0:1);
        assert.equal(await loc('.tea-bounce').count(),0);
    }
    await p.waitForTimeout(920);
    await shot(p,tag+'-entrance');
    for (let i=0;i<(live?32:10);i++) {
        await loc('.duel-options button:enabled, .tea-receipt').first().waitFor().catch(async e=>{
            console.error(tag,i,await loc('body').innerText());
            await shot(p,tag+'-wait');
            throw e;
        });
        if(await loc('.tea-receipt').count()) break;
        const word=await loc('.duel-prompt').evaluate(el=>el.lastChild.textContent);
        const choices=await loc('.duel-options button').allTextContents();
        const k=choices.findIndex(c=>words.some(w=>w.word===word&&w.chinese===c.slice(1)));
        assert.ok(k>=0,JSON.stringify({word,choices}));
        await loc('.duel-options button').nth(firstFrame && i>=5?(k+1)%4:k).click();
    }
    await loc('.tea-receipt').waitFor();
    console.log(tag,await loc('.tea-receipt').innerText());
    await shot(p,tag+'-receipt');
    assert.match(await loc('.tea-receipt').innerText(),live?/流光珍珠動態頭框/:firstFrame?/黑糖珍珠頭框/:/奶茶躍擊出場動畫/);
    if (!live && !firstFrame) await loc('.tea-receipt .tea-rim').waitFor();
    if (!firstFrame) {
        // A rematch keeps the equipped frame and skips the new entrance even
        // if the previous round just unlocked it.
        await p.getByRole('button',{name:/再戰一場/}).click();
        await loc(live?'.combat-stage .tea-orbit':'.entry-field .tea-rim').waitFor();
        assert.equal(await loc('.tea-bounce').count(),0);
        await shot(p,tag+'-rematch');
        await loc('.duel-options button:enabled').first().waitFor({timeout:5000});
        if (live) assert.equal(await loc('.combat-stage .tea-rim').count(),0);
    }
    await p.goto(base+profile+'&mastery');
    await loc('.tea-heading').filter({hasText:live?'200 場':firstFrame?'30 場':'60 場'}).waitFor();
    await loc('.tea-rim').waitFor();
    if (!firstFrame) await loc('.tea-bounce').waitFor();
    if (live) await loc('.tea-orbit').waitFor();
    await p.close();
}
try {
    await Promise.all([preview(390),preview(320),preview(1280),battle(false),battle(true),battle(false,true)]);
    assert.deepEqual(errors,[]);
} finally {await browser.close();}
