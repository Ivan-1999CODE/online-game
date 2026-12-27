import { createRequire } from 'node:module';
import { unlockCombat } from './test-helpers/unlock-combat.mjs';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { moves } from '../src/utils/duel-moves.js';

const { chromium }=createRequire(import.meta.url)('playwright');
const out='outputs/combat/skills';
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome'});
try {
    const page=await browser.newPage({viewport:{width:390,height:844}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
    await page.goto('http://127.0.0.1:5186/?combat&student=mastery');
    await unlockCombat(page);
    await page.locator('.combat-demos').waitFor();
    const count=await page.evaluate(async length=>{
        const {renderTechniques}=await import('/src/components/combat-paint.js');
        const {move}=await import('/src/utils/duel-combat.js');
        const canvas=document.createElement('canvas');
        canvas.width=720;canvas.height=320;
        const ctx=canvas.getContext('2d',{willReadFrequently:true});
        const images=new Set();
        for(let id=0;id<length;id++)for(const n of [2,3,6]){
            for(const side of [0,1]){
                const a=move(side,n,0);
                const ids=[id,id];
                for(const time of [0,120,220,300,410,600,790,810]) {
                    if(time>300)a.landed=300;
                    renderTechniques(canvas,[a],ids,time);
                    if(time===220){
                        const pixels=ctx.getImageData(0,0,720,320).data;
                        let visible=0;
                        for(let i=3;i<pixels.length;i+=4)if(pixels[i]>20)visible++;
                        if(visible<140)throw Error('Empty technique '+[id,n,side,visible]);
                        if(!side)images.add(canvas.toDataURL());
                    }
                }
                const still = ms => {
                    renderTechniques(canvas,[a],ids,ms,true);
                    return canvas.toDataURL();
                };
                const blank=still(820);
                const contact=still(355);
                if(still(230)!==blank || contact===blank || still(620)!==contact)
                    throw Error('Reduced motion failed '+[id,n,side]);
                renderTechniques(canvas,[{...a,blocked:220,landed:undefined}],ids,241);
            }
        }
        return images.size;
    },moves.length);
    assert.equal(count,moves.length*3);
    console.log('Verified',count,'distinct frames on both sides and exercised blocks');
    await page.getByRole('button',{name:/慢動作/}).click();
    const byName=name=>page.getByRole('button',{name,exact:true});
    const select=async id=>{
        await byName('選角').click();
        await byName(moves[id].name).click();
    };
    await page.waitForTimeout(400);
    for (const id of [7,6,13,18,19,20,21,23,30,31,32,33,34,35,36,37]) {
        await select(id);
        await page.locator('.combat-demos button').last().click();
        await page.waitForTimeout(520);
        const stage=page.locator('.combat-stage');
        const box=await stage.boundingBox();
        await page.screenshot({clip:box,path:out+'/'+id+'-cast.png'});
        await page.waitForTimeout(450);
        await page.screenshot({clip:box,path:out+'/'+id+'-impact.png'});
    }
    assert.deepEqual(errors,[]);
} finally {await browser.close();}
