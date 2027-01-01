import test from 'node:test';
import assert from 'node:assert/strict';
import {semester, seasonStats, settleRank, ranks, rankAt, rankChallenge, peakRank, standings, checkLegacyRank, reviewRank} from './duel-ranks.js';
import {applyStudyPromotion} from './arena-session-service.js';
import {recoverStudy,reviewWords,studyUpdate,studyProgress,studyWords} from './duel-study.js';
import {buildDuelQuestions,personalPool,practicePool,rankPractice} from './duel-questions.js';
import {scoreMatch,reserveMatch,completeMatch} from './duel-service.js';
import {firstRank,wallet} from './duel-rewards.js';
import {createSeededRandom} from './phrase-library.js';

const at = Date.parse('2026-12-28T12:00:00+08:00');
const season = semester(at);
const seasonKey = season.key;
const start = (score,pending=false)=>({...seasonStats({},season),score,peak:score,pending});

test('review points preserve the match record, streak and remaining shields',()=>{
    const prior={...start(2100),streak:4,shields:2,wins:12,correct:88};
    const recap={seasonKey,ranking:{}};
    const result=reviewRank(recap,seasonKey,prior);
    assert.deepEqual(result.stats,{...prior,score:2103,peak:2103});
    for(const change of [{ranking:null},{idleReason:'idle'},{seasonKey:'expired'},{reviewRank:result.change}])
        assert.equal(reviewRank({...recap,...change},seasonKey,prior),null);
});

test('review points respect study gates and grant protection only for a new tier',()=>{
    const recap={seasonKey,ranking:{}};
    const held=reviewRank(recap,seasonKey,start(299));
    assert.deepEqual(held.change,{score:300,pending:true,delta:1});
    assert.equal(held.newTier,false);
    assert.equal(reviewRank(recap,seasonKey,held.stats),null);
    const promoted=reviewRank(recap,seasonKey,start(1999),{words:100,review:40});
    assert.equal(promoted.stats.score,2002);
    assert.equal(promoted.newTier,true);
    assert.equal(promoted.stats.shields,3);
});
const win = {arenaScore:300,correctCount:10};
const names = Array.from({length:450},(_,i)=>'word'+i);
const items = names.map((word,i)=>({id:'id'+i,word,category:'1. 單字',chinese:'詞'+i}));
const pool = n=>personalPool({correctWordIds:items.slice(0,n).map(w=>'main:'+w.id)},items).pool;
const study = (count,review)=>({learned:names.slice(0,review),waiting:{'2026-12-27':names.slice(review,count)}});
const game = (offset=0)=>({id:'play',at,seasonKey,hero:0,opponent:1,rematch:false,
    rows:items.slice(offset,offset+10).map((target,i)=>{
        const options=items.slice(offset+i,offset+i+4);
        return {target,options,answer:target.id,rival:options[1].id,elapsed:1200,delay:2000};
    })});

test('all nine tiers gate by distinct spellings AND confirmed words, divisions only by points',()=>{
    assert.deepEqual(ranks.map(r=>[r.starts[0],r.words,r.review]),[
        [0,10,0],[300,20,0],[700,40,10],[1200,70,20],[2000,100,40],
        [3000,150,60],[4200,200,100],[5600,300,150],[7500,400,200]
    ]);
    for(const [index,tier] of ranks.entries()) {
        for(const small of tier.starts.slice(1)) {
            const r=settleRank(start(small-1),win,{words:10,review:0});
            assert.ok(r.change.promoted && !r.change.newTier && !r.stats.pending);
        }
        if(!index) continue;
        const score=tier.starts[0];
        const prior=start(score-10);
        for(const metric of tier.review?['words','review']:['words']){
            const r=settleRank(prior,win,{...tier,[metric]:tier[metric]-1});
            assert.equal(r.stats.score,score);
            assert.ok(r.stats.pending && !r.change.promoted && !r.change.newTier);
            assert.equal(r.change.delta,10);
            assert.deepEqual(r.change.gains,[{kind:'limit',points:10}]);
            assert.equal(rankAt(score,r.stats.pending).index,index-1);
            assert.equal(peakRank(r.stats).index,index-1);
            for(const attempt of [win,{arenaScore:100,correctCount:4},{arenaScore:200,correctCount:7},
                {arenaScore:100,forfeit:true},{arenaScore:0,idleReason:'idle'}]){
                const held=settleRank(r.stats,attempt,{...tier,[metric]:tier[metric]-1});
                assert.equal(held.change.delta,0);
                assert.equal(held.stats.score,score);
                assert.deepEqual(held.change.gains,[]);
                assert.equal(held.stats.pending,true);
            }
            const ready=settleRank(r.stats,win,tier);
            assert.equal(ready.stats.score,score);
            assert.ok(ready.change.promoted && ready.change.newTier && ready.change.learning);
            assert.equal(peakRank(ready.stats).index,index);
            assert.equal(ready.stats.shields,tier.loss?3:0);
        }
        assert.equal(settleRank(prior,win,tier).stats.score,score+25);
    }
    assert.equal(rankChallenge(start(7500),ranks.at(-1)),null);
});

test('a points-only balance stops at the first missing gate without claiming past rewards again',()=>{
    const prior={...seasonStats({},season),score:2500,peak:2510,shields:2};
    const limited=checkLegacyRank(prior,{words:65,review:28});
    assert.deepEqual(limited.beforeLearning,{score:2500,peak:2510,shields:2});
    assert.equal(limited.score,1200);
    assert.equal(peakRank(limited).label,'銅牌 I');
    assert.equal(checkLegacyRank(limited,{words:100,review:40}),limited);
    const promoted=settleRank(limited,win,{words:70,review:28});
    assert.equal(promoted.stats.score,1200);
    assert.ok(promoted.change.promoted && !promoted.change.newTier);
    assert.equal(promoted.stats.shields,0);
    assert.equal(checkLegacyRank(prior,ranks.at(-1)),prior);
    assert.equal(prior.score,2500);
});

test('a thousand perfect games on ten words still leave the student in wood I',()=>{
    let stats=start(0);
    for(let i=0;i<1000;i++) stats=settleRank(stats,win,{words:10,review:10}).stats;
    assert.equal(stats.score,300);
    assert.equal(peakRank(stats).label,'木牌 I');
    const rows=standings([{userId:'other',score:300}],'me',stats);
    assert.equal(rows[0].place,rows[1].place);
    assert.equal(rankAt(rows[1].score,rows[1].pending).label,'木牌 I');
    const goal=rankChallenge(start(1200,true),{words:65,review:28});
    assert.deepEqual([goal.target.name,goal.missing,goal.due],['銀牌',5,0]);
});

test('held matches pay normal coins and mastery but no early hero, tickets or points',()=>{
    const user={duelStudy:study(85,28),duelSeasons:{[seasonKey]:start(1990)}};
    const first=scoreMatch(game(),user,at);
    const stats=first.updates.duelSeasons[seasonKey];
    assert.ok(stats.pending);
    assert.equal(first.recap.tickets,0);
    assert.ok(!first.updates.duelWallet.owned.includes(firstRank+4));
    const action={eventId:'next',seasonKey,pending:true,score:2000};
    const reserved=reserveMatch(first.updates,action,at);
    assert.equal(reserved.record.exitRanking.delta,0);
    const second=completeMatch({...game(),id:'next',reserved:true},{...first.updates,...reserved.updates},reserved.record,at);
    assert.equal(second.recap.ranking.delta,0);
    assert.equal(second.recap.mastery.count,2);
    assert.ok(second.recap.coins>0);
    assert.equal(second.updates.duelSeasons[seasonKey].losses,0);
    assert.equal(second.updates.duelSeasons[seasonKey].wins,2);
});

test('last missing answers from ranked, casual and solo play promote once and never bank surplus',()=>{
    const user={duelStudy:study(100,39),duelSeasons:{[seasonKey]:start(2000,true)}};
    for(const key of [seasonKey,null]){
        const r=scoreMatch({...game(39),seasonKey:key},user,at);
        const stats=r.updates.duelSeasons[seasonKey];
        assert.equal(stats.score,2000);
        assert.equal(stats.wins,key?1:0);
        assert.equal(stats.pending,false);
        assert.equal(stats.shields,3);
        assert.equal((key?r.recap.ranking:r.recap.promotion).learning,true);
        assert.equal(r.recap.tickets,2);
        assert.ok(r.updates.duelWallet.owned.includes(firstRank+4));
        assert.throws(()=>scoreMatch(game(39),r.updates,at));
    }
    const learned={duelWallet:wallet(),...studyUpdate(user.duelStudy,[{word:'WORD39'}],at)};
    assert.equal(applyStudyPromotion(user,learned,at,season.end),null);
    assert.ok(applyStudyPromotion(user,learned,at,at).learning);
    assert.equal(learned.duelWallet.tickets,2);
    assert.equal(applyStudyPromotion(learned,learned,at,at),null);
    assert.equal(learned.duelWallet.tickets,2);
    assert.equal(seasonStats(learned,semester(season.end)).score,0);
    assert.deepEqual(studyProgress(learned.duelStudy),{words:100,review:40});
    const fullyReady=scoreMatch(game(39),{...user,duelSeasons:{[seasonKey]:start(1990)}},at);
    assert.equal(fullyReady.updates.duelSeasons[seasonKey].score,2025);
});

test('a second device promotes during a reserved match without duplicating the tier payout',()=>{
    const user={duelStudy:study(100,39),duelSeasons:{[seasonKey]:start(2000,true)}};
    const reserved=reserveMatch(user,{eventId:'play',seasonKey,pending:true,score:2000},at);
    const current={...user,...reserved.updates};
    const update=studyUpdate(current.duelStudy,[{word:'word39'}],at);
    assert.ok(applyStudyPromotion(current,update,at,at));
    assert.equal(update.duelWallet.tickets,2);
    const saved={...current,...update};
    const result=completeMatch({...game(),reserved:true},saved,reserved.record,at);
    assert.equal(result.recap.ranking.newTier,false);
    assert.equal(result.recap.tickets,0);
    assert.equal(result.updates.duelWallet.tickets,2);
    assert.equal(result.updates.duelSeasons[seasonKey].losses,0);
    assert.equal(result.updates.duelSeasons[seasonKey].shields,2);
    assert.equal(completeMatch({...game(),reserved:true},result.updates,reserved.record,at),null);
});

test('recover dated history beyond 60 once, preserve claims, exclude idle matches and never date legacy IDs',()=>{
    const attempt={completed:true,plannedQuestions:10,totalQuestions:10,learnedWords:names.slice(60,70)};
    const data={duelStudy:{learned:names.slice(0,60),claimed:[5,15,30,60]},arenaHistory:{
        a:{...attempt,timestamp:'2026-12-26T15:59:00Z'}, b:{...attempt,timestamp:'2026-12-26T16:00:00Z'},
        c:{...attempt,timestamp:'2026-12-26T15:59:00Z',learnedWords:['wrong'],arenaEligible:false},
        d:{...attempt,timestamp:'2026-12-26T15:59:00Z',learnedWords:['friend'],friend:true}
    }};
    const restored=recoverStudy(data,pool(71),at);
    assert.deepEqual(studyProgress(restored),{words:71,review:70});
    assert.deepEqual(restored.undated,['word70']);
    assert.deepEqual(restored.claimed,data.duelStudy.claimed);
    assert.equal(recoverStudy({duelStudy:restored},[],at),restored);
    const batch=names.map(word=>({word}));
    const today=studyUpdate(restored,batch,at).duelStudy;
    assert.deepEqual(studyProgress(today),{words:450,review:70});
    assert.equal(reviewWords(today,at).size,0);
    const tomorrow=at+86400000;
    assert.equal(reviewWords(today,tomorrow).size,380);
    assert.deepEqual(studyProgress(studyUpdate(today,batch,tomorrow).duelStudy),{words:450,review:450});
});

test('repeat limit is soft for small libraries and includes missed words',()=>{
    const random=createSeededRandom(6);
    const last=names.slice(0,10);
    for (const n of [10,16,17,20,42]){
        const rows=pool(n);
        for(let i=0;i<15;i++){
            const qs=buildDuelQuestions(rows,random,{last});
            assert.equal(qs.length,10);
            assert.ok(qs.filter(q=>last.includes(q.target.word)).length<=Math.max(3,20-n));
        }
    }
    const mixed=pool(20);
    const recentGames=[{words:last},{words:names.slice(10,15)}];
    const rare=buildDuelQuestions(mixed,random,{recentGames});
    assert.equal(rare.filter(q=>names.slice(15,20).includes(q.target.word)).length,5);
    for(const row of mixed.slice(0,10)) row.priority=true;
    const repeat=buildDuelQuestions(mixed,random,{recentGames,review:new Set(last)});
    assert.equal(repeat.filter(q=>last.includes(q.target.word)).length,3);
    for(const row of mixed.slice(1,10)) row.priority=false;
    assert.ok(buildDuelQuestions(mixed,random,{last}).some(q=>q.target.word==='word0'));
});

test('practice offers ten new words or previous-day reviews, with known fillers only',async()=>{
    const old=study(40,35);
    const entries=practicePool(pool(40),{});
    const learned=studyWords(old);
    const due=reviewWords(old,at);
    const load=async i=>({vocab:items.slice(i*25,i*25+25),polysemy:[]});
    const fresh=await rankPractice('new',entries,learned,due,[0,1],load);
    assert.equal(fresh.length,10);
    assert.ok(fresh.every(w=>!learned.has(w.word)));
    const review=await rankPractice('review',entries,learned,due,[],load);
    assert.equal(review.length,10);
    assert.ok(review.slice(0,5).every(w=>due.has(w.word)));
    assert.ok(review.every(w=>learned.has(w.word)));
    await assert.rejects(rankPractice('review',entries,learned,new Set(),[],load),/複習已完成/);
});
