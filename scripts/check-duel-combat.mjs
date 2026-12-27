import { createRequire } from 'node:module';
import { unlockCombat } from './test-helpers/unlock-combat.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { moves } from '../src/utils/duel-moves.js';
const { chromium } = createRequire(import.meta.url)('playwright');
const words = JSON.parse(readFileSync(new URL('../data.json', import.meta.url),'utf8'));
const browser = await chromium.launch({channel:'chrome'});
const errors=[];
try {
    for (const width of [390,320,1280]) {
        const page = await browser.newPage({
            viewport:{width,height:width===320?568:844}, colorScheme:width===390?'dark':'light',
            reducedMotion:width===320?'reduce':'no-preference'
        });
        page.setDefaultTimeout(6000);
        page.on('pageerror', e=>{errors.push(e.message);console.error(e);});
        page.on('console', e=>{if(e.type()==='error'&&!e.text().includes('404'))errors.push(e.text());});
        await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
        await page.addInitScript(()=>{
            window.pitches=[];
            window.victories=[];
            const start=AudioBufferSourceNode.prototype.start;
            AudioBufferSourceNode.prototype.start=function(...args){
                window.victories.push(this.buffer.duration);
                return start.apply(this,args);
            };
            const original=AudioParam.prototype.setValueAtTime;
            AudioParam.prototype.setValueAtTime=function(v,t){
                if(v>=100) window.pitches.push(v);
                return original.call(this,v,t);
            };
        });
        const loc=s=>page.locator(s);
        const button=name=>page.getByRole('button',{name,exact:true});
        const shot=name=>page.screenshot({path:'outputs/combat/'+width+'-'+name+'.png'});
        await page.goto('http://127.0.0.1:5186/?combat&student=mastery');
        await unlockCombat(page);
        await button('開始對戰').waitFor();
        assert.match(await loc('.combat-setup').innerText(),/每場 60 秒/);
        await button('試聽勝利音效').click();
        await page.waitForFunction(()=>victories.length===1);
        await shot('choose');
        await button('選角').click();
        assert.equal(await loc('.combat-roster button').count(),moves.length);
        await shot('roster');
        await button('星冠龍').click();
        const foe=loc('.combat-hud .foe b span');
        const before=await foe.innerText();
        await button('換對手').click();
        const after=await foe.innerText();
        assert.notEqual(before,after);
        await loc('.combat-demos button').last().click();
        await page.waitForTimeout(150);
        await shot('attack');
        await page.waitForTimeout(225);
        assert.deepEqual(await loc('.combat-hud em').allInnerTexts(),['100','85']);
        await button('暖身').click();
        await button('開始對戰').click();
        await loc('.combat-cards').waitFor();
        assert.equal(await foe.innerText(),after);
        const answer=async right=>{
            const options=loc('.duel-options button');
            await loc('.duel-options button:enabled').first().waitFor();
            const word=await loc('.duel-prompt').evaluate(el=>el.lastChild.textContent);
            const target=words.find(r=>r.word===word)?.chinese;
            assert.ok(target,word);
            const index=(await options.allTextContents()).findIndex(o=>(o.slice(1)===target)===right);
            assert.ok(index>=0,word);
            await options.nth(index).click();
            assert.equal(await loc('.duel-options button:disabled').count(),4);
            assert.equal(await loc('.duel-options button.right').count(),1);
            assert.equal(await loc('.duel-options button.miss').count(),right?0:1);
        };
        await shot('live');
        if (width===320) {
            await loc('.combat-status.bad').waitFor({timeout:11500});
            assert.match(await loc('.combat-status').innerText(),/時間到.*正解/);
            await shot('timeout');
        }
        await answer(false);
        await shot('wrong');
        await page.waitForTimeout(1150);
        assert.equal(await loc('.duel-options button.miss').count(),1);
        await answer(true);
        await page.waitForTimeout(315);
        await shot('green');
        assert.equal(await loc('.duel-options button.right').count(),1);
        const pitches=await page.evaluate(()=>window.pitches);
        assert.ok(pitches.includes(330)&&pitches.includes(880)&&pitches.includes(1318.51));
        await button('暫停').click();
        await shot('pause');
        await button('繼續作答').click();
        if (width===390) {
            for(let i=2;i<=6;i++){
                await answer(true);
                if(i===3||i===6) {
                    await page.waitForTimeout(155);
                    await shot('streak'+i);
                }
            }
            for(let i=0;i<55;i++){
                await page.locator('.duel-options button:enabled, .combat-result').first().waitFor();
                if(await loc('.combat-result').count()) break;
                await answer(true);
            }
            await loc('.combat-result').waitFor();
            await page.waitForFunction(()=>victories.length===2);
            assert.match(await loc('.combat-result h1').innerText(),/勝利/);
            await shot('result');
            await page.getByRole('button',{name:/重練.*道錯題/}).click();
            await answer(true);
            await button('完成訂正').click();
            assert.equal(await page.evaluate(()=>victories.length),2);
            await button('再戰一場').click();
            await button('暫停').click();
        } else await button('暫停').click();
        await button('結束試玩，返回選角').click();
        if (width===1280) {
            await loc('[title="Mute Music"]').click();
            await button('試聽勝利音效').click();
            await page.evaluate(()=>{ window.pitches=[]; });
            await loc('.combat-demos button').last().click();
            await page.waitForTimeout(450);
            assert.equal(await page.evaluate(()=>window.pitches.length),0);
            assert.equal(await page.evaluate(()=>victories.length),1);
            await loc('[title="Unmute Music"]').click();
            for (const m of moves) {
                await button('選角').click();
                await button(m.name).click();
                for(const [i,skill] of [m.quick,m.skill,m.ultimate].entries()){
                    await loc('.combat-demos button').nth(i).click();
                    await page.getByText(skill,{exact:true}).and(loc('.combat-call')).waitFor();
                }
            }
        }
        await button('競技場').click();
        await unlockCombat(page);
        await button('開始對戰').waitFor();
        console.log(width,'OK');
        await page.close();
    }
    assert.deepEqual(errors,[]);
} finally {await browser.close();}
