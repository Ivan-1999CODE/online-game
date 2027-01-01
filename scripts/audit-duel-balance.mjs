// Offline sensitivity analysis. No account, browser storage or network access.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {createSeededRandom} from '../src/utils/phrase-library.js';
import {arenaWeekRange, ARENA_DAY_MS as day, getArenaWeeklyStats} from '../src/utils/arena-scoring.js';
import {duelPoints, rivalDelay} from '../src/utils/duel-scoring.js';
import {rankAt, rankDifficulty, ranks, seasonStats, semester, settleRank} from '../src/utils/duel-ranks.js';
import {reward, rewardDuel, rewardReview, wallet, purchase, drawPools, rankRewards, legend, shardCost, findOpponent} from '../src/utils/duel-rewards.js';
import {buildDuelQuestions, rivalProbability, personalPool} from '../src/utils/duel-questions.js';
import {createFight, advance, ROUND, GUARD, GOOD, MISS, planBot, difficulty as bots} from '../src/utils/duel-combat.js';
import {scoreMatch} from '../src/utils/duel-service.js';

const today=Date.parse('2026-12-23T12:00:00+08:00'), next=semester(today).end;
const calendar=(start,count)=>Array.from({length:count},(_,i)=>start+i*day)
    .filter(at=>![0,6].includes(new Date(at+8*3600000).getUTCDay()));
const short=calendar(today,semester(today).days), full=calendar(next,140);
assert.equal(short.length,28);
assert.equal(full.length,100);
const profiles=[[.6,5],[.7,4],[.8,3.5],[.8,5],[.9,2.5],[.9,5],[.97,1.7]];
const round=x=>+x.toFixed(1), pct=(n,d)=>round(n/d*100);
function quantile(values,q=.5) {return values.slice().sort((a,b)=>a-b)[Math.floor((values.length-1)*q)]}
const rand=createSeededRandom(10602);

function ten(p,seconds,{chance,pace},hero=null) {
    let score=0,other=0,hits=0,rival=0,ms=0;
    for(let i=0;i<10;i++){
        const t=Math.round(seconds*1000*(.6+.8*rand()));
        const delay=Math.min(9999,Math.round(rivalDelay(hero,rand)*pace));
        const ok=rand()<p, correct=rand()<chance;
        hits+=ok; rival+=correct;
        score+=duelPoints(ok,t); other+=duelPoints(correct,delay);
        ms+=Math.max(delay,t)+(ok?1300:2000);
    }
    return {correctCount:hits,rivalCorrect:rival,arenaScore:200+100*Math.sign(score-other),ms};
}
const ranked=[];
for(const [p,s] of profiles) {
    const series=Array.from({length:500},()=>[]);
    for(let n=0;n<500;n++){
        let stats=seasonStats({},semester(today));
        for(let i=0;i<500;i++) {
            const m=ten(p,s,rankDifficulty(rankAt(stats.score).index));
            stats=settleRank(stats,m,ranks.at(-1)).stats; // Simulate fully eligible players.
            if([28,84,140,200,500].includes(i+1)) series[i].push(stats);
        }
    }
    for(const [i,list] of series.entries())if(list.length){
        const scores=list.map(x=>x.score), med=quantile(scores);
        const peakPct=t=>pct(list.filter(x=>x.peak>=t).length,list.length);
        ranked.push({p,s,games:i+1,med,tier:rankAt(med).label,p10:quantile(scores,.1),p90:quantile(scores,.9),
            gold:peakPct(ranks[4].starts[0]),platinum:peakPct(ranks[5].starts[0]),diamond:peakPct(ranks[6].starts[0]),
            master:peakPct(ranks[7].starts[0]),legend:peakPct(ranks[8].starts[0])});
    }
}
const difficulty=[];
for(const [p,s] of profiles) {
    const row={p,s}, trials=10000;
    const recent=[];
    for(const mode of ['casual',...ranks.map(r=>r.name)]){
        let wins=0,ms=0,draw=0;
        for(let i=0;i<trials;i++) {
            const easy=mode==='casual';
            const rival=easy?{chance:rivalProbability(recent),pace:1}:rankDifficulty(ranks.findIndex(r=>r.name===mode));
            const m=ten(p,s,rival,easy?i%18:null);
            if(easy){ recent.unshift(m); recent.length=Math.min(5,recent.length) }
            wins+=m.arenaScore===300; draw+=m.arenaScore===200; ms+=m.ms;
        }
        row[mode]=pct(wins,trials);
        if(mode==='casual'){ row.draw=pct(draw,trials); row.roundSeconds=round(ms/trials/1000) }
    }
    difficulty.push(row);
}
const card=()=>({target:{id:1,word:'A'},options:[{id:1},{id:2}]});
function fight(p,s,level,missFloor=0) {
    const bot=typeof level==='number' ? planBot(card,level,rand) : [];
    if(typeof level!=='number') {
        for(let t=0;t<ROUND;){
            t+=Math.round(level.ms*(.5+rand()));
            if(t>=ROUND) break;
            const correct=rand()<level.accuracy;
            bot.push({at:t,correct});
            t+=correct?GOOD:MISS;
        }
    }
    const state=createFight(bot);
    let at=0;
    while(!state.ended) {
        const delay=Math.round(s*1000*(.5+rand()));
        at+=delay;
        if(at>=ROUND){advance(state,ROUND+GUARD+1,card); break}
        const right=rand()<p;
        advance(state,at,card,right?1:2);
        at+=right?GOOD:MISS+Math.max(0,missFloor-delay);
    }
    const [a,b]=state.hp;
    return {win:a>b,draw:a===b,ko:!a||!b,seconds:state.ended/1000};
}
const combat=[];
for(const [p,s] of [[.25,.25],...profiles,[.75,2.45],[.90,1.65]]) {
    const row={p,s};
    for(const [level,{id:key}] of bots.entries()) {
        const games=Array.from({length:3000},()=>fight(p,s,level));
        const rate=k=>pct(games.filter(r=>r[k]).length,games.length);
        row[key]=rate('win');row[key+'Draw']=rate('draw');row[key+'KO']=rate('ko');
    }
    combat.push(row);
}

// Fresh profiles. One 10-question solo run before each day's ranked games.
// Review all the errors of half the non-perfect matches, treating them as fresh.
function run(days,count,p,s,buy=true) {
    let w=wallet(), stats=seasonStats({},semester(days[0])), paid=0,draws=0,cap=0, earned=0,dupes=0;
    let nonLegendDay=0;
    for(const [i,at] of days.entries()) {
        const week=arenaWeekRange(at).startMs;
        let hits=0;
        for(let q=0;q<10;q++)hits+=rand()<p;
        w=reward(w,'solo',at,{hits,perfect:hits===10});
        for(let j=0;j<count;j++) {
            const m=ten(p,s,rankDifficulty(rankAt(stats.score).index));
            const r=settleRank(stats,m,ranks.at(-1));
            stats=r.stats;
            w=rewardDuel(w,{...m,opponent:findOpponent(w,rand)},at);
            rankRewards(w,rankAt(stats.score).index,r.change.newTier);
            if(rand()<.5) for(let k=m.correctCount;k<10;k++) w=rewardReview(w,at,true,k===9);
        }
        cap+=w.day.earned===100;
        earned+=w.day.earned;
        while(!drawPools(w).covered) {
            const kind=w.tickets?'draw':w.shards>=shardCost?'shards':buy&&w.coins>=300&&w.ticketWeek!==week?'ticket':null;
            if(!kind)break;
            const r=purchase(w,{kind,week,revision:w.revision},at,rand);
            paid+=kind==='ticket';draws+=kind==='draw';dupes+=r.shards>0;
            w=r.duelWallet;
        }
        if(!nonLegendDay && (drawPools(w).onlyLegend||drawPools(w).covered))nonLegendDay=i+1;
    }
    assert.equal(w.games,count*days.length);
    assert.ok(w.coins>=0&&w.coins+300*paid>=earned);
    assert.equal(w.owned.includes(19),false);
    return {earned,gross:w.coins+paid*300,coins:w.coins,paid,draws,dupes,cap,owned:w.owned.length,
        pool:drawPools(w).covered,nonLegendDay,legend:w.owned.includes(legend),perfect:w.perfect,
        nine:w.nine,win:w.wins,correct:w.correct,study:w.studyCorrect,review:w.corrections,
        hundred:w.perfect>=100,fifty:w.perfect>=50,star:w.studyCorrect>=5000,bear:w.corrections>=500};
}
const economy=[];
for(const [days,count,p,s,buy=true] of [[short,1,.8,3.5],[short,3,.8,3.5],[short,5,.8,3.5],[short,5,.8,3.5,false],
    [short,5,.6,5],[short,5,.9,2.5],[full,5,.6,5],[full,5,.8,3.5],[full,5,.9,2.5],[full,5,.97,1.7]]) {
    const list=Array.from({length:250},()=>run(days,count,p,s,buy));
    const row={days:days.length,count,p,s,buy};
    for(const key of Object.keys(list[0])) {
        const arr=list.map(a=>a[key]);
        row[key]=typeof arr[0]==='boolean'?pct(arr.filter(Boolean).length,arr.length):quantile(arr);
    }
    row.nonLegendPct=pct(list.filter(r=>r.nonLegendDay).length,list.length);
    row.nonLegendDay=quantile(list.map(r=>r.nonLegendDay||Infinity));
    economy.push(row);
}
const catalog=Array.from({length:100},(_,i)=>({id:'id'+i,word:'word'+i,chinese:'詞義'+i,category:'1. 單字'}));
const repeat=[];
for(const size of [10,15,30,100]) {
    const data={correctWordIds:catalog.slice(0,size).map(x=>'main:'+x.id),duelPractice:{}};
    let last=new Set(), overlap=0;
    for(let i=0;i<100;i++) {
        const cards=buildDuelQuestions(personalPool(data,catalog).pool,rand);
        assert.equal(cards.length,10);
        for(const {target:t} of cards) {
            overlap+=last.has(t.key);
            data.duelPractice[t.key]={duelAt:today+i,duelCorrect:today+i};
        }
        last=new Set(cards.map(c=>c.target.key));
    }
    repeat.push({size,overlap:round(overlap/99)});
}
const cards=buildDuelQuestions(personalPool({correctWordIds:catalog.slice(0,10).map(x=>'main:'+x.id)},catalog).pool,rand);
const rows=cards.map(q=>({...q,answer:null,elapsed:10000,rival:q.target.id,delay:3000}));
let data={};
for(let i=0;i<5;i++) {
    const out=scoreMatch({id:'timeout'+i,at:today+i,rows,opponent:1,rematch:false,timed:true},data,today+10);
    data={...data,...out.updates};
}
const w=data.duelWallet;
const timeout={games:w.games,correct:w.correct,coins:w.coins,tickets:w.tickets,owned:w.owned,studyDays:w.studyDays,
    week:getArenaWeeklyStats(Object.values(data.arenaHistory),arenaWeekRange(today)).score};
// Proposal only. A fast miss holds the answer until at least 3.6s from question start.
const experiments=[];
for(const [p,s] of [[.25,.25],[.25,.6],[.25,1],...profiles]) {
    const r={p,s};
    for(const [key,bot,floor] of [['warm','warm',0],['hold','warm',1600],['bridge','practice',1600],
        ['standard','standard',1600],['advanced',{accuracy:.84,ms:2100},1600],['expert','expert',1600]]) {
        const level=typeof bot==='string' ? bots.findIndex(d=>d.id===bot) : bot;
        let wins=0;
        for(let i=0;i<5000;i++)wins+=fight(p,s,level,floor).win;
        r[key]=pct(wins,5000);
    }
    experiments.push(r);
}
const report={ranked,difficulty,combat,economy,repeat,timeout,experiments};
writeFileSync(new URL('../reports/duel-balance.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({repeat,timeout}));
