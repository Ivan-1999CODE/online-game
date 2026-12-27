// Start npm run dev:duel first. All changes are confined to fresh browser contexts.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {unlockCombat} from './test-helpers/unlock-combat.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:'chrome'});
const url='http://127.0.0.1:5186/?combat&student=frog';
const errors=[];
const button=(p,name)=>p.getByRole('button',{name,exact:typeof name==='string'});
async function open(width,mastery=true) {
    const p=await browser.newPage({viewport:{width,height:width===320?568:844},
        colorScheme:width===320?'light':'dark'});
    p.setDefaultTimeout(20000);
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
    await p.goto(url+(mastery?'&mastery':''));
    await p.locator('.tea-orbit').waitFor();
    return p;
}
async function shot(p,tag) {
    assert.ok(await p.locator('.duel').evaluate(el=>el.scrollWidth<=el.clientWidth+1),tag);
    await p.screenshot({path:'outputs/phase4/'+p.viewportSize().width+'-'+tag+'.png'});
}
// Inspect the painted sprite bounds over the full leap, including frames
// between the keyframes. Pause only portrait animations, never game clocks.
async function checkJump(p,container,tag) {
    const root=p.locator(container+' .tea-portrait');
    await root.locator('.tea-bounce').waitFor();
    const metrics=await root.evaluate((el,container)=>{
        const hero=el.querySelector('.duel-art');
        const jump=el.querySelector('.tea-bounce');
        const animations=el.getAnimations({subtree:true});
        const delay=animations.find(a=>a.animationName==='tea-hop').effect.getTiming().delay;
        const bounds=el.closest(container).getBoundingClientRect();
        const blocker=el.closest('.pair-fighter')?.querySelector('b') || el.closest('.combat-stage')?.querySelector('.combat-hud .ally small');
        const top=blocker?.getBoundingClientRect().bottom ?? bounds.top;
        const samples=[];
        for(const a of animations) a.pause();
        const seek=t=>animations.forEach(a=>a.currentTime=t+delay);
        for(let t=0;t<=1300;t+=10){
            seek(t);
            const rect=hero.getBoundingClientRect();
            samples.push({y:rect.top,space:Math.min(rect.top-top,bounds.bottom-rect.bottom,rect.left-bounds.left,bounds.right-rect.right)});
        }
        seek(475);
        return {clearance:Math.min(...samples.map(r=>r.space)),lift:samples[0].y-Math.min(...samples.map(r=>r.y)),
            settled:Math.abs(samples[0].y-samples.at(-1).y)<1,
            behind:[...el.querySelectorAll('i')].every(i=>Number(getComputedStyle(i).zIndex)<Number(getComputedStyle(jump).zIndex))};
    },container);
    console.log(tag,p.viewportSize().width,metrics);
    await shot(p,tag);
    assert.ok(metrics.lift>3 && metrics.clearance>=0 && metrics.settled && metrics.behind,JSON.stringify(metrics));
    await root.evaluate(el=>el.getAnimations({subtree:true}).forEach(a=>a.play()));
}
async function inspect(width) {
    const p=await open(width);
    await checkJump(p,'.tea-show','jump');
    for(const [label,tag] of [['黑糖','still'],['無','off'],['流光','orbit']]){
        const btn=button(p,label);
        await btn.click();
        await p.locator('[aria-pressed=true]').filter({hasText:label}).waitFor();
        await button(p,'重播出場').click();
        await checkJump(p,'.tea-show','jump-'+tag);
        if(tag==='still') assert.equal(await p.locator('.tea-rim').evaluate(el=>el.getAnimations({subtree:true}).length),0);
        if(tag==='off') assert.equal(await p.locator('.tea-rim').count(),0);
    }
    // Turning off a manual replay must not mount another jump while saving.
    await p.locator('.tea-show').evaluate(el=>{
        window.extraJumps=0;
        new MutationObserver(records=>{
            for(const record of records) for(const node of record.addedNodes)
                if(node.matches?.('.tea-bounce') || node.querySelector?.('.tea-bounce')) window.extraJumps++;
        }).observe(el,{subtree:true,childList:true});
    });
    await p.getByRole('switch').click();
    await p.locator('[aria-checked=false]').waitFor();
    await p.locator('.tea-bounce').waitFor({state:'detached'});
    assert.equal(await p.evaluate(()=>window.extraJumps),0);
    await p.reload();
    await p.locator('[aria-checked=false]').waitFor();
    await p.locator('.tea-orbit-frame').waitFor();
    assert.equal(await p.locator('.tea-bounce').count(),0);
    await button(p,'流光').focus();
    await shot(p,'saved');
    await p.getByRole('switch').click();
    await p.locator('[aria-checked=true]').waitFor();
    await p.emulateMedia({reducedMotion:'reduce'});
    assert.ok(await button(p,'重播出場').isHidden());
    assert.equal(await p.locator('.tea-portrait').evaluate(el=>el.getAnimations({subtree:true}).length),0);
    await shot(p,'reduced');
    await p.close();
}
async function countdown(live,width,mode) {
    const p=await open(width,mode==='off');
    const tag=(live?'live':'classic')+'-'+mode;
    if(mode==='off'){
        await p.getByRole('switch').click();
        await p.locator('[aria-checked=false]').waitFor();
        await button(p,'競技場').click();
    }
    if(mode==='reduced') await p.emulateMedia({reducedMotion:'reduce'});
    await p.locator('.duel-stage .tea-orbit').waitFor();
    await shot(p,tag+'-lobby');
    const container=live?'.combat-stage':'.entry-field';
    await p.evaluate(selector=>{
        const observer=new MutationObserver(()=>{
            if(!window.arrival && document.querySelector(selector+' .tea-portrait')) window.arrival=performance.now();
            if(window.arrival && document.querySelector('.duel-options button:enabled')){
                window.interval=performance.now()-window.arrival;
                observer.disconnect();
            }
        });
        observer.observe(document.body,{subtree:true,childList:true});
    },container);
    if(live){
        await unlockCombat(p);
        await button(p,'開始對戰').click();
    }else await button(p,/休閒賽/).click();
    const root=p.locator(container+' .tea-portrait');
    await root.waitFor();
    if(mode==='normal'){
        if(!live) await p.waitForTimeout(480);
        await checkJump(p,container,tag);
    }else{
        if(mode==='off') assert.equal(await root.locator('.tea-bounce').count(),0);
        if(mode==='reduced') assert.equal(await root.evaluate(el=>el.getAnimations({subtree:true}).length),0);
        await shot(p,tag);
    }
    await p.locator('.duel-options button:enabled').first().waitFor({timeout:5000});
    const ms=await p.evaluate(()=>window.interval);
    console.log(tag,width,'first question',Math.round(ms));
    const planned=live?3000:3450;
    assert.ok(ms>=planned-100 && ms<planned+650,tag+' '+ms);
    assert.equal(await p.locator('.tea-rim,.tea-entry').count(),0);
    await p.close();
}
async function switchHero() {
    const p=await open(390,false);
    await p.evaluate(async()=>{
        const {db,auth,doc,updateDoc}=await import('/scripts/duel-local.js');
        if(auth.currentUser.uid!=='student-frog') throw Error('Local profile required');
        await updateDoc(doc(db,'users','student-frog'),{duelWallet:{owned:[0,1],seen:[0,1],hero:0}});
    });
    for(const name of ['香蕉貓','奶蛙']){
        await button(p,/角色圖鑑/).click();
        await p.locator('button.duel-cell').filter({hasText:name}).click();
        await button(p,'確認').click();
        await p.locator('.duel-equipped').filter({hasText:name}).waitFor();
        assert.equal(await p.locator('.duel-stage .tea-orbit').count(),name==='奶蛙'?1:0);
        await shot(p,name==='奶蛙'?'back-to-frog':'banana');
    }
    await p.close();
}
try {
    await Promise.all([inspect(320),inspect(390),switchHero()]);
    for(const [mode,width] of [['normal',320],['normal',390],['off',390],['reduced',320]])
        await Promise.all([countdown(true,width,mode),countdown(false,width,mode)]);
    assert.deepEqual(errors,[]);
}finally{await browser.close();}
