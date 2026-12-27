// Start npm run dev:duel first. Every test runs in an isolated, local-only browser.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {unlockCombat} from './test-helpers/unlock-combat.mjs';
import {masteryThemes} from '../src/utils/mastery-themes.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:'chrome'});
const words=JSON.parse(readFileSync(new URL('../data.json',import.meta.url),'utf8'));
const errors=[];
const home='http://127.0.0.1:5186/?combat&student=';
const button=(p,name)=>p.getByRole('button',{name,exact:typeof name==='string'});
async function open(width,profile,reduced=false){
    const p=await browser.newPage({viewport:{width,height:width===320?568:844},colorScheme:width===320?'light':'dark',
        reducedMotion:reduced?'reduce':'no-preference'});
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(15000);
    await p.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
    await p.goto(home+profile);
    await p.locator('.duel').waitFor();
    return p;
}
async function shot(p,name){
    assert.ok(await p.locator('.duel').evaluate(el=>el.scrollWidth<=el.clientWidth+1),name);
    await p.screenshot({path:'outputs/phase6/'+name+p.viewportSize().width+'.png'});
}
async function roster(width){
    const p=await open(width,'mastery&album',width===320);
    const click=name=>button(p,name).click();
    const loc=s=>p.locator(s);
    await loc('.album-feature').waitFor();
    assert.equal(await loc('.album-count [role=img]').count(),masteryThemes.length);
    assert.ok(await loc('.album-count').evaluateAll(els=>els.every(el=>el.offsetHeight<23)));
    await shot(p,'album');
    await loc('.album-feature').click();
    const cards=[];
    for(let i=1;i<=masteryThemes.length;i++){
        const hero=i%masteryThemes.length, theme=masteryThemes[hero];
        const portrait=loc('.tea-show .tea-portrait[data-hero="'+hero+'"]');
        await portrait.waitFor();
        assert.equal(await loc('.tea-heading h2').innerText(),theme.name+'精通');
        assert.equal(await loc('.tea-title').innerText(),theme.title);
        assert.equal(await loc('.tea-title [role=img]').getAttribute('aria-label'),theme.rewards[0].name);
        const list=await loc('.tea-milestones li.earned').allInnerTexts();
        assert.equal(list.length,5);
        theme.rewards.forEach((r,k)=>assert.ok(list[k].includes(r.name),r.name));
        const metrics=await portrait.evaluate(el=>{
            const rect=el.closest('.tea-show').getBoundingClientRect();
            const sprite=el.querySelector('.duel-art');
            const animations=el.getAnimations({subtree:true});
            let clearance=Infinity;
            animations.forEach(a=>a.pause());
            for(let ms=0;ms<=1300;ms+=25){
                animations.forEach(a=>a.currentTime=ms);
                const r=sprite.getBoundingClientRect();
                clearance=Math.min(clearance,r.top-rect.top,rect.bottom-r.bottom,r.left-rect.left,rect.right-r.right);
            }
            return {clearance,animations:animations.map(a=>a.animationName),
                overflow:el.closest('.duel').scrollWidth-el.closest('.duel').clientWidth};
        });
        assert.ok(metrics.clearance>=0 && metrics.overflow<=1,theme.name+JSON.stringify(metrics));
        if(width===320) {
            assert.deepEqual(metrics.animations,[]);
            assert.ok(await loc('.tea-play').isHidden());
        } else {
            assert.ok(metrics.animations.includes(hero?'hero-spin':'tea-orbit'));
            assert.ok(metrics.animations.includes(hero?'hero-scatter':'tea-hop'));
            cards.push(await loc('.tea-show').screenshot());
        }
        if([1,2,18,31].includes(hero)) await shot(p,'hero-'+hero+'-');
        if(width===390 && (hero===1 || hero===2)){
            await portrait.evaluate(el=>el.getAnimations({subtree:true}).forEach(a=>a.currentTime=590));
            await shot(p,'motion-'+hero+'-');
        }
        if(hero===1 || hero===2){
            await click(theme.frames.still);
            await loc('.tea-still-frame').waitFor();
            assert.equal(await loc('.tea-rim').evaluate(el=>el.getAnimations({subtree:true}).length),0);
            await button(p,theme.frames.orbit).focus();
            await shot(p,'still-'+hero+'-');
            if(hero===1) {
                await p.getByRole('switch').click();
                await loc('[aria-checked=false]').waitFor();
            } else {
                await click('無');
                await loc('.tea-rim').waitFor({state:'detached'});
            }
        }
        const next=button(p,'下一隻精通');
        await next.press('Enter');
        assert.ok(await next.evaluate(el=>el===document.activeElement));
    }
    await loc('.tea-portrait[data-hero="1"].tea-still-frame').waitFor();
    await loc('[aria-checked=false]').waitFor();
    await p.reload();
    await loc('.album-feature .tea-still-frame').waitFor();
    await loc('button.duel-cell').nth(2).click();
    await click(/查看獎勵與外觀/);
    await loc('.tea-portrait[data-hero="2"]').waitFor();
    assert.equal(await loc('.tea-rim').count(),0);
    assert.equal(await p.getByRole('switch').getAttribute('aria-checked'),'true');
    await click('角色圖鑑');
    assert.match(await loc('.album-feature').innerText(),/香蕉貓/);
    if(cards.length){
        const sheet=await browser.newPage({viewport:{width:1356,height:1384}});
        await sheet.setContent('<style>body{margin:8px;background:#120e21;display:grid;gap:8px;grid-template-columns:repeat(4,326px)}img{width:326px}</style>'+
            cards.map(c=>'<img src="data:image/png;base64,'+c.toString('base64')+'">').join(''));
        await sheet.screenshot({path:'outputs/phase6/all-heroes.png',fullPage:true});
        await sheet.close();
    }
    await p.close();
    console.log(width,masteryThemes.length,'heroes, badges, progress, motion, independent equipment and reload passed');
}
async function locked(){
    const p=await open(320,'album&album');
    await p.locator('button.duel-cell').nth(1).click();
    await button(p,/查看獎勵與外觀/).click();
    await button(p,'試戴月牙').click();
    await p.locator('.tea-orbit-frame[data-hero="1"]').waitFor();
    assert.equal(await p.locator('.tea-controls').count(),0);
    await shot(p,'preview-');
    await button(p,'下一隻精通').click();
    await p.locator('.tea-portrait[data-hero="2"]').waitFor();
    assert.equal(await p.locator('.tea-rim').count(),0);
    const check=await p.evaluate(async()=>{
        const {db,auth,doc,getDoc,updateDoc}=await import('/scripts/duel-local.js');
        const {commitDuel}=await import('/src/utils/duel-service.js');
        const uid=auth.currentUser.uid;
        if(uid!=='student-album') throw Error('Isolated trial required');
        const ref=doc(db,'users',uid);
        const read=async()=>(await getDoc(ref)).data();
        const data=await read();
        await updateDoc(ref,{heroMastery:{...data.heroMastery,3:{count:200}}});
        const reject=async hero=>{
            try {
                await commitDuel(db,uid,{kind:'heroStyle',hero,eventId:'test-'+hero,option:'frame',value:'orbit'});
                return false;
            } catch(e){return e.message;}
        };
        return [await reject(1),await reject(3),(await read()).heroMastery[1],data.duelWallet.hero];
    });
    assert.deepEqual(check,['尚未取得這個精通獎勵。','請先取得這個角色。',{count:12},0]);
    await p.close();
    console.log('Preview, locked and unowned equipment checks passed');
}
async function battle(profile,hero,live,at){
    const p=await open(390,profile);
    const click=name=>button(p,name).click();
    const loc=s=>p.locator(s);
    const theme=masteryThemes[hero];
    await loc('.duel-equipped').waitFor();
    if(live){
        await unlockCombat(p);
        if(profile==='mastery') await click('下一隻');
        await click('暖身');
        await click('開始對戰');
    }else await click(/休閒賽/);
    const stage=live?'.combat-stage':'.entry-field';
    await loc(stage+' .tea-portrait[data-hero="'+hero+'"]').waitFor();
    assert.equal(await loc('.hero-entry').count(),Number(at>60));
    await p.waitForTimeout(live?460:930);
    await shot(p,profile+'-entrance-');
    for(let i=0;i<35;i++){
        await loc('.duel-options button:enabled, .tea-receipt').first().waitFor();
        if(await loc('.tea-receipt').count()) break;
        const word=await loc('.duel-prompt').evaluate(el=>el.lastChild.textContent);
        const choices=loc('.duel-options button');
        const k=(await choices.allTextContents()).findIndex(c=>words.some(w=>w.word===word&&w.chinese===c.slice(1)));
        assert.ok(k>=0,word);
        await choices.nth(k).click();
    }
    const receipt=loc('.tea-receipt');
    const text=await receipt.innerText();
    assert.ok(text.includes(theme.name+'精通 +1 · 累計 '+at+' 場'),text);
    if(at<=200) assert.ok(text.includes(theme.rewards.find(r=>r.at===at).name),text);
    assert.equal(await receipt.locator('.tea-rim').count(),Number(at>30));
    await shot(p,profile+'-receipt-');
    await receipt.click();
    await loc('.tea-heading').filter({hasText:theme.name}).waitFor();
    await loc('.tea-rim').waitFor();
    await click(live?'戰報':'回顧');
    await click(/再戰一場/);
    await loc(stage+' .tea-portrait[data-hero="'+hero+'"] .tea-rim').waitFor();
    assert.equal(await loc('.hero-entry').count(),0);
    await shot(p,profile+'-rematch-');
    await p.close();
    console.log(profile,theme.name,at,'battle, receipt and rematch passed');
}
try {
    if(!process.argv.includes('--battle')) await Promise.all([roster(320),roster(390),locked()]);
    if(!process.argv.includes('--album')) await Promise.all([
        battle('banana',1,false,30),battle('shield',2,true,60),battle('mastery',2,true,201)
    ]);
    assert.deepEqual(errors,[]);
}finally{await browser.close();}
