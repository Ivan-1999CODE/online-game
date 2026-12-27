// Start npm run dev:duel first. Fresh, local-only contexts.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {unlockCombat} from './test-helpers/unlock-combat.mjs';
const {chromium} = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({channel:'chrome'});
const words = JSON.parse(readFileSync(new URL('../data.json',import.meta.url),'utf8'));
const errors = [];
async function inspect(width,scheme,study) {
    const page=await browser.newPage({viewport:{width,height:width===320?568:844},colorScheme:scheme,
        reducedMotion:width===320?'reduce':'no-preference'});
    page.setDefaultTimeout(15000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
    const button=name=>page.getByRole('button',{name,exact:true});
    const loc=s=>page.locator(s);
    const shot=async tag=>{
        assert.ok(await loc('.duel').evaluate(el=>el.scrollWidth<=el.clientWidth+1),tag);
        await page.screenshot({path:'outputs/phase5/'+width+'-'+scheme+'-'+tag+'.png'});
    };
    await page.goto('http://127.0.0.1:5186/?combat&student=frog'+(study?'&study':''));
    await unlockCombat(page);
    const selected=loc('.combat-level [aria-pressed=true]');
    assert.equal(await selected.innerText(),'標準');
    assert.equal(await loc('.combat-trial').count(),Number(study));
    const levels=[['暖身',3.4,50],['練習',3,65],['標準',2.45,75],['高手',1.65,90]];
    assert.deepEqual(await loc('.combat-level button').allInnerTexts(),levels.map(([label])=>label));
    for(const [label,s,p] of levels) {
        await button(label).click();
        assert.equal(await selected.innerText(),label);
        assert.equal(await loc('.combat-profile').innerText(),'對手平均思考 '+s+' 秒，答對率約 '+p+'%。');
        assert.ok(await loc('.combat-setup').evaluate(el=>{
            const panel=el.closest('.duel').getBoundingClientRect();
            const bounds=el.querySelector('.combat-actions').getBoundingClientRect();
            return bounds.bottom<=panel.bottom && [...el.querySelectorAll('button')].every(b=>
                b.offsetWidth>=44 && b.offsetHeight>=44 && b.scrollWidth<=b.clientWidth+1);
        }),width+' '+label);
    }
    await button('練習').hover();
    await shot('hover');
    await button('練習').press('Enter');
    await page.mouse.move(0,0);
    await shot('practice');
    await button('換對手').click();
    await button('下一隻').click();
    await button('上一隻').click();
    assert.equal(await selected.innerText(),'練習');
    if(study) {
        await button('開始對戰').click();
        for(let round=1;round<=2;round++) {
            for(let i=0;i<32;i++) {
                await loc('.duel-options button:enabled, .combat-result').first().waitFor();
                if(await loc('.combat-result').count()) break;
                const word=await loc('.duel-prompt').evaluate(el=>el.lastChild.textContent);
                const options=loc('.duel-options button');
                const index=(await options.allTextContents()).findIndex(c=>
                    words.some(w=>w.word===word && w.chinese===c.slice(1)));
                assert.ok(index>=0,word);
                await options.nth(index).click();
            }
            assert.match(await loc('.combat-result > small').innerText(),/^練習/);
            assert.equal(await loc('.combat-survey [aria-pressed=true]').count(),0);
            if(round===1) {
                await button('先休息').click();
                await button('想再玩').click();
                assert.equal(await loc('.combat-survey [aria-pressed=true]').innerText(),'想再玩');
                await loc('.combat-survey').scrollIntoViewIfNeeded();
                await shot('survey');
                await button('再戰一場').click();
                await loc('.combat-count').waitFor();
            }
        }
        await button('重新選角').click();
        assert.equal(await selected.innerText(),'練習');
        const table=loc('.combat-trial');
        await table.scrollIntoViewIfNeeded();
        assert.deepEqual(await table.locator('tbody tr').nth(1).locator('td').allInnerTexts(),
            ['2','100%','100%','100%','1 / 1']);
        await shot('summary');
        await button('競技場').click();
        await unlockCombat(page);
        await table.waitFor();
        assert.equal(await table.locator('tbody tr').nth(1).locator('td').first().innerText(),'0');
    }
    await page.close();
    console.log(width,scheme,study?'survey + rematch':'selection','passed');
}
try {
    await Promise.all([inspect(320,'light',true),inspect(390,'dark',true),inspect(1280,'light',false)]);
    assert.deepEqual(errors,[]);
} finally {await browser.close();}
