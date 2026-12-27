import test from 'node:test';
import assert from 'node:assert/strict';
import { seasonHeroes, seasonStatus, claimSeason, advanceSeason, rosterSize } from './duel-season.js';
import { semester, seasonStats, ranks } from './duel-ranks.js';
import { heroes, firstRank, drawTable, rankRewards, wallet, playerWallet, purchase } from './duel-rewards.js';
import { scoreMatch } from './duel-service.js';
import { arenaWeekRange } from './arena-scoring.js';

const date = s=>Date.parse(s+'T00:00:00+08:00');
const fall = date('2026-09-01'), spring = date('2027-02-01'), rest = date('2027-07-01');
const old = wallet({games:900,studyCorrect:10000,coins:600,hero:1,owned:[0,1],seen:[0,1],
    cosmetics:['mint'],palettes:{1:'mint'},day:{date:'2027-01-31',earned:100}});
const claim = (w,id,at,changes={})=>claimSeason(w,{id,seasonKey:semester(at).key,revision:w.revision,...changes},at);
const answers = n=>Array.from({length:n},()=>({word:'test'}));

test('permanent IDs remain stable, even after all ranked unlocks',()=>{
    assert.equal(firstRank,23);
    assert.deepEqual(heroes.slice(23,32),ranks.map(r=>r.hero));
    assert.deepEqual(seasonHeroes.map(h=>heroes[h.id]),['盯書獺','存錢鴨','暴走飯糰','背書蝸牛','招財蟹','電量兔']);
    const w = wallet();
    rankRewards(w,8,true);
    assert.deepEqual(w.owned,[0,23,24,25,26,27,28,29,30,31]);
    assert.ok(drawTable.every(d=>d.id<32));
    for (const kind of ['equip','buy']) assert.equal(purchase(old,{kind,id:32,week:arenaWeekRange(fall).startMs,revision:0},fall),null);
});

for(const [start,fifth,tenth,end,id] of [
    [fall,date('2026-09-29'),date('2026-11-03'),spring,32],
    [spring,date('2027-03-01'),date('2027-04-05'),rest,35]
]) test(semester(start).title+'：台北午夜開放，季末門檻固定，逾期不得再領',()=>{
    const goals = at=>seasonStatus(old,at).goals;
    assert.deepEqual(goals(start).map(g=>g.opens),[start,fifth,tenth]);
    assert.deepEqual(goals(start).map(g=>g.count),[0,0,0]);
    assert.deepEqual(goals(start).map(g=>g.open),[true,false,false]);
    assert.equal(rosterSize(start-1),id);
    assert.equal(rosterSize(start),id+1);
    assert.equal(rosterSize(start,[],true),id+3);
    assert.equal(rosterSize(fifth),id+2);
    assert.equal(rosterSize(tenth),id+3);
    assert.equal(claim(old,id+1,fifth-1),null);
    assert.equal(goals(fifth)[1].ready,true);
    assert.equal(claim(old,id+1,fifth).duelWallet.coins,0);
    assert.equal(advanceSeason(old,answers(5),true,tenth-1,tenth).missions.games,0);
    assert.equal(advanceSeason(old,answers(5),true,tenth,tenth).missions.games,1);
    assert.deepEqual(goals(end-1).map(g=>g.target),[100,600,15]);
    assert.equal(claim(old,id+1,end),null);
    assert.equal(claim(old,id,end-1),null);
    assert.equal(claim(old,id+2,end-1),null);
});

test('currency purchase uses the real price and version, leaves daily cap and cosmetics alone',()=>{
    assert.equal(claim({...old,coins:599},33,spring-1),null);
    assert.equal(claim(old,33,spring-1,{revision:1}),null);
    assert.equal(claim(old,33,spring-1,{seasonKey:'2027-02'}),null);
    const w = claim(old,33,spring-1,{cost:0}).duelWallet;
    assert.deepEqual(w,{...old,owned:[0,1,33],seen:[0,1,33],coins:0,revision:1});
    assert.equal(claim({...w,coins:1000},33,spring-1),null);
    assert.equal(old.coins,600);
});

test('semester change resets goals and rank only, ignores late submissions and out-of-season answers',()=>{
    const at = spring-1;
    let w = advanceSeason(old,answers(120),false,at,at);
    for(let i=0;i<18;i++) w=advanceSeason(w,answers(5),true,at,at);
    assert.deepEqual(w.missions,{key:'2026-09',correct:100,games:15});
    for(const id of [32,34]) w=claim(w,id,at).duelWallet;
    const data = {duelWallet:w,duelSeasons:{'2026-09':{score:8000}},heroMastery:{32:{count:200,frame:'orbit'}}};
    const after=playerWallet(data);
    assert.deepEqual(after.owned,[0,1,32,34]);
    assert.deepEqual(after.cosmetics,['mint']);
    assert.deepEqual(seasonStatus(after,spring).goals.map(g=>g.count),[0,0,0]);
    assert.equal(seasonStats(data,semester(spring)).score,0);
    assert.equal(seasonStats(data,semester(at)).score,8000);
    assert.equal(advanceSeason(after,answers(5),true,at,spring),after);
    const next=advanceSeason(after,[{answeredAt:at},{answeredAt:spring}],false,spring,spring);
    assert.deepEqual(next.missions,{key:'2027-02',correct:1,games:0});
    assert.equal(advanceSeason(next,answers(5),true,rest,rest),next);
    assert.deepEqual(seasonStatus(next,rest).goals,[]);
    assert.equal(claim(next,36,rest),null);
});

test('normal ranked and casual finishes count even on loss, idle and duplicate attempts cannot advance',()=>{
    const at=date('2026-12-21');
    const play=(hits,key=null,idle=false,data={})=>{
        const rows=Array.from({length:10},(_,i)=>{
            const options=Array.from({length:4},(_,j)=>({id:i+'-'+j,word:'test'+i+j,chinese:'字'+j}));
            const answer=idle && i>=7?null:options[i<hits?0:1].id;
            return {target:options[0],options,answer,rival:options[0].id,elapsed:answer?1000:10000,delay:700};
        });
        return scoreMatch({id:'same',rows,hero:0,opponent:1,at,seasonKey:key,rematch:false},data,at).updates;
    };
    for(const key of [null,'2026-09']) {
        assert.equal(play(7,key,true).duelWallet.missions,undefined);
        assert.deepEqual(play(4,key).duelWallet.missions,{key:'2026-09',correct:4,games:0});
        const result=play(5,key);
        assert.deepEqual(result.duelWallet.missions,{key:'2026-09',correct:5,games:1});
        assert.throws(()=>play(5,key,false,result),/已結算/);
    }
});
