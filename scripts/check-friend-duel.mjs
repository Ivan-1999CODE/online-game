import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { unlockCombat } from './test-helpers/unlock-combat.mjs';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const {chromium}=createRequire(import.meta.url)('playwright');
const words=JSON.parse(readFileSync('data.json','utf8'));
const styled=process.argv.includes('--styles');
const timeouts=process.argv.includes('--timeouts');
const completedMatches=timeouts?2:1;
const users=styled?['duoA','duoB']:['ready','blue'];
process.env.DUEL_FRIEND_TEST='1';
const server=await createServer({mode:'duel',cacheDir:'node_modules/.vite-friend-tests',server:{host:'127.0.0.1',port:5197,strictPort:true,watch:null}});
await server.listen();
const browser=await chromium.launch({channel:'chrome'});
const errors=[];
try {
    const ctx=await browser.newContext({viewport:{width:390,height:844},colorScheme:'dark'});
    await ctx.addInitScript(()=>{
        window.winnerSounds=[];
        const start=AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start=function(...args) {
            window.winnerSounds.push(this.buffer.duration);
            return start.apply(this,args);
        };
    });
    ctx.on('page',page=>{
        page.on('pageerror',e=>{console.error(e);errors.push(e.message);});
        page.on('console',msg=>{if(msg.type()==='error'&&!msg.text().includes('404'))console.error(msg.text().slice(0,200));});
        page.setDefaultTimeout(9000);
    });
    await ctx.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
    const a=await ctx.newPage();
    const shot=async(p,name)=>{
        const overflow=await p.locator('.duel').evaluate(el=>el.scrollWidth-el.clientWidth);
        const out=process.env.DUEL_QA_DIR ? join(process.env.DUEL_QA_DIR,styled?'styles':timeouts?'timeout':'friends')
            : styled?'outputs/phase9/':'outputs/combat/';
        await p.screenshot({path:join(out,'friend-'+name+'.png')});
        if(overflow>=2) {
            await p.screenshot({path:join(out,'before-'+name+'.png')});
            console.log(await p.locator('.duel').evaluate(el=>[...el.querySelectorAll('*')].filter(
                child=>child.getBoundingClientRect().right>el.getBoundingClientRect().right+1).map(child=>child.className)));
        }
        assert.ok(overflow<2,name+' overflow '+overflow);
    };
    const click=(p,name)=>p.getByRole('button',{name}).first().click();
    const state=async(p,name)=>p.evaluate(name=>JSON.parse(localStorage.getItem('english-quest-duel-v1-'+name))['users/student-'+name],name);
    const original=async(p,name)=>{
        const {duelWallet,heroMastery,duelStudy,duelSeasons}=await state(p,name);
        return {duelWallet,heroMastery,duelStudy,duelSeasons};
    };
    await a.goto('http://127.0.0.1:5197/?combat&student='+users[0]);
    await unlockCombat(a);
    await click(a,'好友對戰');
    await click(a,'建立房間');
    await a.locator('.friend-seat').first().waitFor();
    await a.waitForTimeout(300);
    await shot(a,'host');
    const popup=ctx.waitForEvent('page',{timeout:5000});
    await click(a,'開第二個視窗');
    const b=await popup;
    await b.setViewportSize({width:320,height:568});
    await b.emulateMedia({colorScheme:'light'});
    await unlockCombat(b);
    await b.locator('.friend-pick').waitFor();
    if(styled){
        await click(b,'下一隻');
        await b.locator('.friend-pick .friend-borrow').waitFor();
        assert.equal(await b.locator('.friend-pick [data-palette],.friend-pick .tea-rim').count(),0);
        await shot(b,'borrow');
        await click(b,'上一隻');
    }
    await b.waitForTimeout(300);
    if (!styled) {
        await b.locator('.friend-pick').getByText('奶蛙').waitFor();
        await click(b,'下一隻');
    }
    await shot(b,'join');
    await click(b,'加入房間');
    await a.locator('.friend-seat .friend-portrait').nth(1).waitFor();
    const before=await Promise.all([original(a,users[0]),original(b,users[1])]);
    const styles=async(p,selector,reverse)=>{
        const cards=p.locator(selector);
        const left=cards.nth(reverse?1:0), right=cards.nth(reverse?0:1);
        await left.locator('.tea-orbit-frame[data-hero="0"] [data-palette="mint"]').waitFor();
        await right.locator('.tea-still-frame[data-hero="1"] [data-palette="berry"]').waitFor();
        assert.match(await left.innerText(),/傳奇精通 · 200 場[\s\S]*珍珠召喚師/);
        assert.match(await right.innerText(),/精通大師 · 75 場[\s\S]*蕉林探險家/);
    };
    if(styled) {
        await styles(a,'.friend-seat',false);
        await styles(b,'.friend-seat',true);
        await shot(a,'seats');
        await b.reload();
        await styles(b,'.friend-seat',true);
    } else assert.equal(await a.locator('.friend-seat .friend-borrow').count(),1);
    await shot(b,'room');
    await click(a,'我準備好了');
    await click(b,/我準備好了|準備開戰/);
    if(styled) {
        await Promise.all([a,b].map(async(p,i)=>{
            await p.locator('.combat-count').waitFor();
            await p.locator('.combat-fighter.'+(i?'foe':'ally')+' .tea-entry').waitFor();
            assert.equal(await p.locator('.combat-fighter .hero-entry').count(),0);
            assert.equal(await p.locator('.combat-count .friend-badge').count(),2);
            assert.equal(await p.locator('.combat-cards').count(),0);
            await p.waitForTimeout(370);
            await shot(p,'entry-'+i);
        }));
    }
    const first=await Promise.all([a,b].map(async p=>{
        await p.locator('.combat-cards .duel-options button:enabled').first().waitFor();
        return Date.now();
    }));
    console.log('First question DOM difference in ms',Math.abs(first[0]-first[1]));
    assert.ok(Math.abs(first[0]-first[1])<700);
    console.log('Both connected');
    const word=p=>p.locator('.duel-prompt').evaluate(el=>el.lastChild.textContent);
    assert.notEqual(await word(a),await word(b));
    async function pick(p,right) {
        await p.locator('.duel-options button:enabled').first().waitFor();
        const term=await word(p);
        const answer=words.find(w=>w.word===term)?.chinese;
        assert.ok(answer,term);
        const options=p.locator('.duel-options button');
        const i=(await options.allTextContents()).findIndex(s=>(s.slice(1)===answer)===right);
        assert.ok(i>=0);
        return options.nth(i);
    }
    async function both(right=true) {
        const opts=await Promise.all([pick(a,true),pick(b,right)]);
        await Promise.all(opts.map(o=>o.click()));
    }
    await both();
    await a.getByText('雙方格擋！').waitFor();
    await shot(a,'block');
    await both(false);
    await b.locator('.miss').waitFor();
    await a.waitForTimeout(400);
    await shot(b,'wrong');
    const hp=p=>p.locator('.combat-hud em').allInnerTexts();
    assert.deepEqual(await hp(a),['100','93']);
    assert.deepEqual(await hp(b),['93','100']);
    let dropped=0;
    if(styled) await b.route('**/__friends',r=>{
        if (r.request().postDataJSON()?.op==='poll' && dropped<2) {
            dropped++;
            return r.abort();
        }
        return r.continue();
    });
    await b.reload();
    await b.locator('.combat-cards').waitFor();
    if(styled){
        assert.equal(dropped,2);
        console.log('Recovered after two dropped polls on reload');
        assert.equal(await b.locator('.combat-fighter.ally [data-palette=berry]').count(),1);
        assert.equal(await b.locator('.combat-fighter.foe [data-palette=mint]').count(),1);
        assert.equal(await b.locator('.tea-entry,.hero-entry').count(),0);
        await shot(b,'reconnected');
    }
    assert.deepEqual(await hp(b),['93','100']);
    for(let i=0;i<3;i++) await both();
    console.log('5 answers, reloaded');
    if(timeouts) {
        // Both have qualified on active answers and hits. Only B now times out.
        // A keeps answering incorrectly to avoid ending the game early by KO.
        for(let i=0;i<32;i++) {
            await a.locator('.duel-options button:enabled,.combat-result').first().waitFor();
            if(await a.locator('.combat-result').count()) break;
            await (await pick(a,false)).click();
        }
        for(const [i,p] of [a,b].entries()) {
            await p.getByText(/有玩家連續 3 題逾時，雙方不計分/).waitFor();
            assert.doesNotMatch(await p.locator('.combat-result').innerText(),/本週對戰實增|今日好友計分/);
            const [row]=Object.values((await state(p,users[i])).arenaHistory);
            assert.equal(row.arenaEligible,false);
            assert.equal(row.arenaScore,undefined);
            assert.ok(row.correctCount>0);
            await shot(p,'zero-'+i);
        }
        assert.deepEqual(await Promise.all([original(a,users[0]),original(b,users[1])]),before);
        await click(b,'再戰一場');
        await a.getByText('對手邀你再戰').waitFor();
        await click(a,'再戰一場');
        await a.locator('.combat-count').waitFor();
        for(let i=0;i<5;i++) await both(i!==1);
        console.log('Timeout rejected on both sides, retrying the first eligible match');
    }
    for(let i=0;i<32;i++) {
        await a.locator('.duel-options button:enabled,.combat-result').first().waitFor();
        if(await a.locator('.combat-result').count())break;
        await (await pick(a,true)).click();
    }
    for(const p of [a,b]){
        await p.getByText(/好友練習 · 格擋/).waitFor();
        assert.doesNotMatch(await p.locator('.combat-result').innerText(),/實增|好友計分/);
    }
    if(styled){
        await styles(a,'.duel-result > div',false);
        await styles(b,'.duel-result > div',true);
    }
    assert.deepEqual(await Promise.all([original(a,users[0]),original(b,users[1])]),before);
    await shot(a,'win');
    await shot(b,'loss');
    const sounds=await Promise.all([a,b].map(p=>p.evaluate(()=>winnerSounds)));
    assert.equal(sounds[0].length,completedMatches);
    assert.deepEqual(sounds[0],sounds[1]);
    const blue=await state(b,users[1]);
    assert.equal(Object.values(blue.arenaHistory).length,completedMatches);
    assert.ok(Object.keys(blue.mistakeStats).length>0);
    assert.ok(!blue.duelSeasons&&!blue.duelWallet?.wins);
    await click(b,'再戰一場');
    await a.getByText('對手邀你再戰').waitFor();
    await click(a,'再戰一場');
    await a.locator('.combat-count').waitFor();
    if(styled){
        assert.equal(await a.locator('.combat-fighter .tea-rim').count(),2);
        assert.equal(await a.locator('.tea-entry,.hero-entry').count(),0);
        await shot(a,'rematch');
    }
    await click(a,'離開');
    await click(a,'確定退出');
    await b.getByText(/有人中途離開/).waitFor();
    await click(b,'建立房間');
    const code=(await b.getByRole('heading',{name:/房號 \d{6}/}).innerText()).match(/\d{6}/)[0];
    await a.getByLabel('房號').fill(code);
    await click(a,'加入房間');
    await a.getByText('好友練習 · 不計排位').first().waitFor();
    await shot(a,'repeat');
    assert.equal(Object.keys((await state(b,users[1])).arenaHistory).length,completedMatches);
    assert.deepEqual(errors,[]);
    console.log('Friend trial passed');
} finally {await browser.close();await server.close();}
