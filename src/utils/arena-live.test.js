import assert from 'node:assert/strict';
import test from 'node:test';
import { advance, createFight, ROUND, GUARD } from './duel-combat.js';
import { liveReceipt, replayLive } from './arena-live.js';
import { reserveMatch, completeMatch } from './duel-service.js';
import { careerStats, hasFounderMedal, trainingKey } from './duel-ranks.js';
import { duelQualifies } from './adventure.js';

const now = Date.parse('2027-01-03T12:00:00+08:00');
const options = Array.from({length:4},(_,i)=>({word:'word'+i,chinese:'字'+i,id:'id'+i}));
function battle(ranked, bot, answerTimes) {
    const game={id:'fight',reserved:true,live:true,opponent:2,hero:0,rematch:false,seasonKey:ranked?trainingKey:null};
    const state=createFight(bot);
    const card=()=>({target:options[0],options});
    for(const t of answerTimes) advance(state,t,card,'id0');
    advance(state,ROUND+GUARD+1,card);
    const receipt=liveReceipt(game,state,now);
    const {updates,record}=reserveMatch({}, {eventId:game.id,seasonKey:game.seasonKey,score:0}, now-ROUND);
    const result=completeMatch(receipt,updates,record,now);
    return {...result,receipt,state};
}

test('live knockout settles once, using health and actual question count for career and mastery',()=>{
    const {recap,updates,receipt,state}=battle(true,[{at:1100,correct:true}],
        Array.from({length:17},(_,i)=>1000+i*1500));
    assert.equal(recap.blocks,1);
    assert.deepEqual([recap.score,recap.rivalScore],state.hp);
    assert.equal(recap.rivalScore,0);
    assert.equal(recap.arenaScore,300);
    assert.equal(recap.knockout,true);
    assert.ok(recap.totalQuestions>10);
    assert.equal(careerStats(updates)[0].accuracy,1);
    assert.equal(recap.ranking.delta,35);
    assert.equal(recap.mastery.count,1);
    assert.equal(duelQualifies(recap),true);
    assert.equal(hasFounderMedal(updates.duelSeasons),true);
    assert.equal(completeMatch(receipt,updates,{recap},now),null);
    assert.throws(()=>replayLive(receipt.rows.slice(0,-1),receipt.bot));
});

test('casual round at the bell uses HP, and does not issue a founder medal',()=>{
    const {recap,updates}=battle(false,[],[7000,15000,23000,31000,39000,47000,55000]);
    assert.equal(recap.knockout,false);
    assert.equal(recap.totalQuestions,7);
    assert.equal(recap.ranking,null);
    assert.equal(careerStats(updates)[1].questions,7);
    assert.equal(hasFounderMedal(updates.duelSeasons),false);
    assert.equal(duelQualifies(recap),true);
});

test('timeouts never award a ranked game, stamp or medal',()=>{
    const {recap,updates}=battle(true,[],[]);
    assert.ok(recap.idleReason);
    assert.equal(recap.coins,0);
    assert.equal(duelQualifies(recap),false);
    assert.equal(hasFounderMedal(updates.duelSeasons),false);
});

test('live double strike on the bell and malformed answer timing',()=>{
    const {receipt,recap}=battle(false,[{at:59999,correct:true}],[8000,16000,24000,32000,40000,48000,55000,59800]);
    assert.equal(recap.blocks,1);
    receipt.rows[0].elapsed=1;
    assert.throws(()=>replayLive(receipt.rows,receipt.bot));
});
