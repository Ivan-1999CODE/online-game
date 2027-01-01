import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaWeekRange,arenaDateKey,ARENA_DAY_MS} from './arena-scoring.js';
import {purchase,wallet,reward,coinPlan,heroes} from './duel-rewards.js';
import {palettes,scenery,equippedScene,heroPalette} from './duel-shop.js';
import {claimStudy,soloStudy,studyUpdate,studyStatus} from './duel-study.js';
import {scoreMatch} from './duel-service.js';
import {semester} from './duel-ranks.js';

const at = Date.parse('2026-12-22T00:00:00+08:00');
const day = ARENA_DAY_MS;
const week = arenaWeekRange(at).startMs;
const trade = (w,id,slot='palette',kind='buyCosmetic',hero=0,extra={}) =>
    purchase(w,{id,slot,kind,hero,week,revision:w.revision,...extra},at)?.duelWallet;
const wear = (w,id,hero=0) => trade(w,id,'palette','wearCosmetic',hero);

test('shop checks balance, revision, week, catalog and ownership, even with a full collection',()=>{
    const w = wallet({coins:300,owned:heroes.map((_,i)=>i)});
    for (const [id,slot] of [['frame','palette'],['entrance','scene'],['castle','scene'],['mint','scene'],
        ['grove','palette'],['mint','badge'],[null,'scene']]) assert.equal(trade(w,id,slot),undefined);
    assert.equal(trade(w,'mint','palette','buyCosmetic',0,{revision:1}),undefined);
    assert.equal(trade(w,'mint','palette','buyCosmetic',0,{week:week-day*7}),undefined);
    assert.equal(trade({...w,coins:299},'mint'),undefined);
    assert.equal(wear(w,'mint'),undefined);
    const bought = trade(w,'mint');
    assert.equal(w.coins,300);
    assert.equal(bought.coins,0);
    assert.equal(bought.revision,1);
    assert.equal(heroPalette(bought,0),null);
    assert.equal(trade({...bought,coins:1000},'mint'),undefined);
});
test('paints are shared but each owned hero can use or remove one independently',()=>{
    let w = wallet({coins:900,owned:[0,1]});
    for(const p of palettes) w = trade(w,p.id);
    assert.equal(wear(w,'mint',2),undefined);
    w = wear(wear(w,'mint',1),'mint');
    assert.equal(wear(w,'mint'),undefined);
    assert.equal(heroPalette(w,1),'mint');
    w = wear(wear(w,'iris'),null,1);
    assert.equal(heroPalette(w,1),null);
    assert.equal(heroPalette(w,0),'iris');
    assert.equal(w.coins,0);
    assert.equal(w.hero,0);
    assert.equal(heroPalette({...w,cosmetics:[]},0),null);
});
test('permanent scenes can be previewed, bought and restored to free rotation',()=>{
    let w = wallet({coins:2700});
    for(const s of scenery) {
        assert.equal(trade(w,s.id,'scene','wearCosmetic'),undefined);
        w = trade(w,s.id,'scene');
        assert.notEqual(equippedScene(w)?.id,s.id);
        w = trade(w,s.id,'scene','wearCosmetic');
        assert.equal(equippedScene(w),s);
    }
    assert.equal(w.coins,0);
    assert.equal(equippedScene(trade(w,null,'scene','wearCosmetic')),undefined);
});

const words = Array.from({length:60},(_,i)=>'word'+i);
const answers = words.map(word=>({word}));
const study = {learned:words,waiting:{}};
const advance = (old,items,time=at)=>studyUpdate(old,items,time).duelStudy || old;
test('Taipei midnight uses each answer time, normalises spellings and counts each word just once',()=>{
    const first = advance(null,[{word:' Ｆamily ',answeredAt:at-1},{word:'family',answeredAt:at-1},{word:'book'}]);
    assert.deepEqual(first.waiting,{'2026-12-21':['family'],'2026-12-22':['book']});
    const next = advance(first,[{word:'FaMiLy'},{word:'BOOK'}]);
    assert.deepEqual(next,{learned:['family'],waiting:{'2026-12-22':['book']}});
    assert.equal(advance(next,[{word:'family'}],at+day*4),next);
    assert.deepEqual(advance(next,[{word:'book'}],at-day).learned,['family','book']);
});
test('replaying known words cannot unlock new goals, lifetime tracking continues after 60',()=>{
    const same = answers.slice(0,5);
    const one = advance(null,same);
    assert.equal(advance(one,same),one);
    const two = advance(one,same,at+day);
    assert.equal(advance(two,same,at+day*3),two);
    assert.equal(studyStatus(two,wallet(),at).goals.filter(g=>g.ready).length,1);
    const all = advance(advance(two,[...answers,{word:'extra'}]),answers,at+day);
    assert.deepEqual(all.learned,study.learned);
    assert.deepEqual(all.waiting,{'2026-12-22':['extra']});
    const more = advance(all,[{word:'extra'},{word:'other'}],at+day*2);
    assert.equal(more.learned.length,61);
    assert.equal(studyStatus(more,wallet(),at).goals.length,4);
});
test('solo skips phrases, wrong, missing and timeout answers, and shares progress with ranked and casual matches',()=>{
    const log = {targetId:'a',targetCategory:'1. 單字',targetWord:'Word0',targetChinese:'字',selectedAnswer:'字',isCorrect:true};
    const {duelStudy} = soloStudy(null,{completedAtMs:at-1,battleLog:[log,
        {...log,targetId:'b',targetWord:'word1',targetSeries:'advanced',targetLesson:3},
        {...log,targetWord:'wrong',isCorrect:false},{...log,targetWord:'empty',selectedAnswer:''},
        {...log,targetWord:'miss',isTimeout:true},{...log,targetWord:'phrase',targetSeries:'phrases'}]});
    assert.deepEqual(duelStudy.waiting,{'2026-12-21':['word0','word1']});
    const rows = words.slice(0,10).map((word,i)=>{
        const options = words.slice(i,i+4).map(id=>({word:id,id,chinese:'字'+id}));
        return {target:options[0],options,rival:word,answer:i===1?'word2':word,elapsed:800,delay:900};
    });
    const play = (rows,seasonKey=null)=>scoreMatch({id:'match',at,rows,hero:0,opponent:1,seasonKey,rematch:false},{duelStudy},at).updates;
    for(const key of [null,semester(at).key]) {
        const out = play(rows,key);
        assert.deepEqual(out.duelStudy.learned,['word0']);
        assert.equal(out.duelStudy.waiting['2026-12-22'].length,8);
    }
    assert.equal(play(rows.map((r,i)=>i<7?r:{...r,answer:null,elapsed:10000})).duelStudy,undefined);
});

const claim = (s,w,id=5,now=at,changes={}) => claimStudy(s,w,{id,revision:w.revision,date:arenaDateKey(now),...changes},now);
test('study awards check stale date, revision, milestone, claim history and preserve first play and review',()=>{
    const w = wallet({coins:10});
    assert.equal(claim(study,w,1),null);
    assert.equal(claim(null,w),null);
    assert.equal(claim(study,w,5,at,{revision:9}),null);
    assert.equal(claim(study,w,5,at,{date:arenaDateKey(at-1)}),null);
    const paid = claim(study,w);
    assert.equal(paid.duelWallet.coins,20);
    assert.equal(paid.duelWallet.games,0);
    assert.equal(paid.duelWallet.revision,1);
    assert.equal(claim(paid.duelStudy,paid.duelWallet),null);
    assert.equal(coinPlan(paid.duelWallet,'solo',at).first,10);
    const after = reward(reward(paid.duelWallet,'review',at),'solo',at);
    assert.equal(after.day.earned,40);
    assert.deepEqual(claim(paid.duelStudy,after,15).duelWallet.day,{...after.day,earned:60});
});
test('daily cap never pays a partial task, even on rollover or late submission',()=>{
    const w = wallet({coins:1000,day:{earned:91,date:arenaDateKey(at)}});
    assert.equal(claim(study,w),null);
    assert.equal(claim(study,w,5,at-1),null);
    const next = claim(study,w,5,at+day);
    assert.equal(next.duelWallet.coins,1010);
    const full = claim(study,{...w,day:{...w.day,earned:90}});
    assert.equal(full.duelWallet.day.earned,100);
    assert.equal(reward(full.duelWallet,'duel',at,{points:300}).coins,1010);
    assert.equal(claim(full.duelStudy,full.duelWallet,15),null);
});
