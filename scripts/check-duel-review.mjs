// npm run dev:duel, isolated local profiles only
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:'chrome'});
try {
    for (const width of [320,390]) {
        const p=await browser.newPage({viewport:{width,height:width===320?568:844},colorScheme:width===320?'light':'dark'});
        p.setDefaultTimeout(6000);
        p.on('pageerror',console.error);
        await p.goto('http://127.0.0.1:5186/?student=blue');
        await p.locator('.duel-banner').waitFor();
        const before=await p.evaluate(async()=>{
            const {db,auth}=await import('/scripts/duel-local.js');
            const {commitDuel}=await import('/src/utils/duel-service.js');
            const {arenaNow}=await import('/src/utils/arena-session-service.js');
            const {semester}=await import('/src/utils/duel-ranks.js');
            const {advance,createFight,ROUND,GUARD}=await import('/src/utils/duel-combat.js');
            const {liveReceipt}=await import('/src/utils/arena-live.js');
            const uid=auth.currentUser.uid;
            if(uid!=='student-blue') throw Error('Local preview required');
            const at=Math.floor(arenaNow())-100, seasonKey=semester(at).key;
            const game={id:'review',reserved:true,live:true,opponent:1,hero:0,rematch:false,seasonKey};
            const state=createFight([]);
            const words=['soap','adult','jeans','find','angel','upstairs','actress','stranger','dryer','paste','sell','king','person','earn'];
            const meanings=['肥皂','成年人','牛仔褲','發現','天使','樓上','女演員','陌生人','烘乾機','貼上','賣','國王','人','賺取'];
            const items=words.map((word,i)=>({word,id:'test'+i,chinese:meanings[i]}));
            let index=0;
            const card=next=>{
                if(next) index=(index+1)%items.length;
                return {target:items[index],options:Array.from({length:4},(_,j)=>items[(index+j)%items.length])};
            };
            for(let t=2500;t<ROUND;t+=2500) {
                advance(state,t,card);
                advance(state,t,card,card().options[[1,3].includes(index)?1:0].id);
            }
            advance(state,ROUND+GUARD+1,card);
            const commit=a=>commitDuel(db,uid,a);
            await commit({kind:'begin',eventId:game.id,seasonKey,score:0});
            const {recap}=await commit({kind:'finish',eventId:game.id,match:liveReceipt(game,state,at)});
            return {score:recap.ranking.score,seasonKey,match:liveReceipt({...game,id:'next'},state,at+1)};
        });
        await p.reload();
        const verify=duplicate=>p.evaluate(async({duplicate,seasonKey})=>{
            const {db,auth,getDoc,doc}=await import('/scripts/duel-local.js');
            const {commitDuel}=await import('/src/utils/duel-service.js');
            const uid=auth.currentUser.uid;
            if(duplicate) await commitDuel(db,uid,{kind:'correct',matchId:'review',eventId:'duplicate',id:'test3',answer:'test3'});
            const data=(await getDoc(doc(db,'users',uid))).data();
            const board=(await getDoc(doc(db,'duelLeaderboard',seasonKey+'_'+uid))).data();
            return [data.duelSeasons[seasonKey].score,board.score];
        },{duplicate,seasonKey:before.seasonKey});
        await p.locator('.duel-banner').click();
        await p.getByRole('button',{name:'更多'}).click();
        await p.getByRole('button',{name:/上次對戰回顧/}).click();
        const retry=p.getByRole('button',{name:/重練 2 題/});
        await retry.waitFor();
        assert.match(await retry.innerText(),/排位 \+3 分/);
        await retry.click();
        // Simulate a second tab reserving a match while corrections are open.
        if(width===320) await p.evaluate(async({seasonKey,score})=>{
            const {db,auth}=await import('/scripts/duel-local.js');
            const {commitDuel}=await import('/src/utils/duel-service.js');
            const result=await commitDuel(db,auth.currentUser.uid,{kind:'begin',eventId:'next',previousId:null,seasonKey,score});
            if(result.closed) throw Error('Reservation failed');
        },before);
        for(const answer of ['成年人','發現']) {
            await p.locator('.duel-options button').filter({hasText:answer}).click();
            await p.getByRole('button',{name:/下一題|查看訂正結果/}).click();
            if(answer==='成年人') assert.deepEqual(await verify(false),[before.score,before.score]);
        }
        await p.getByRole('button',{name:'回到原回顧'}).click();
        await p.getByText(/訂正後/).waitFor();
        assert.deepEqual(await verify(true),[before.score+3,before.score+3]);
        const wrong=p.locator('.missed .duel-me svg');
        assert.deepEqual(await wrong.evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n).color)),Array(2).fill('rgb(255, 96, 109)'));
        await wrong.first().evaluate(el=>el.scrollIntoView({block:'center'}));
        await p.screenshot({path:'outputs/review-cross-'+width+'.png'});
        const footer=p.locator('.duel-review-list ~ * button, .duel-review-list ~ button');
        assert.deepEqual(await footer.allTextContents(),['再戰一場','回競技場']);
        await p.locator('.duel').evaluate(el=>el.scrollTop=el.scrollHeight);
        await p.screenshot({path:'outputs/review-footer-'+width+'.png'});
        await footer.last().click();
        await p.locator('.arena-home').waitFor();
        if(width===320) assert.equal(await p.evaluate(async match=>{
            const {db,auth}=await import('/scripts/duel-local.js');
            const {commitDuel}=await import('/src/utils/duel-service.js');
            const {recap}=await commitDuel(db,auth.currentUser.uid,{kind:'finish',match,eventId:match.id});
            return recap.ranking.before;
        },before.match),before.score+3);
        await p.close();
        console.log(width,'OK');
    }
} finally {await browser.close();}
