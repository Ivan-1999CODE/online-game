import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { friendService, settle } from '../../scripts/friend-rooms.mjs';
import { getArenaWeeklyStats, arenaWeekRange } from './arena-scoring.js';
import { playerWallet } from './duel-rewards.js';
import { careerStats } from './duel-ranks.js';

const base=Date.parse('2026-12-21T00:00:00+08:00');
function match(users,hp=[70,35],n=8,hits=[4,2]) {
    return {match:randomUUID(),players:users.map(user=>({user,log:Array.from({length:n},()=>({id:'x',correct:true}))})),
        state:{hp,hits}};
}
const pair=['ready','blue'];
test('three consecutive timeouts for either player invalidate the practice without affecting the next practice',()=>{
    for(const side of [0,1]) for(const log of ['---yyyyy','yy---yyy','yyyyy---','yyyyy----n']){
        const game=match(pair,[90,90],8,[5,5]);
        game.players[side].log=[...log].map(key=>({id:key==='-'?null:key,correct:key==='y'}));
        const result=settle(game,[],base);
        assert.equal(result.valid,false);
        for(const user of pair) {
            const entry=result.entries[user];
            assert.match(entry.reason,/連續 3 題逾時/);
            assert.equal(entry.points,undefined);
            assert.equal(entry.attempt.arenaEligible,false);
            assert.equal(getArenaWeeklyStats([entry.attempt],arenaWeekRange(base)).duel.count,0);
        }
        assert.equal(settle(game,[result],base+1),result);
        const next=settle(match(pair),[result],base+2);
        assert.equal(next.valid,true);
    }
});

test('two timeouts followed by an active wrong answer reset the streak even when both sides time out',()=>{
    const game=match(pair,[90,90],10,[5,5]);
    for(const p of game.players) {
        p.log=[...'yyy--n--yy'].map(key=>({id:key==='-'?null:key,correct:key==='y'}));
    }
    const result=settle(game,[],base);
    assert.equal(result.valid,true);
    for(const user of pair) assert.equal(result.entries[user].points,undefined);
});
test('friend receipts retain actual result without points, wallet, win or season credit',()=>{
    for(const hp of [[88,25],[41,41],[0,33]]) {
        const r=settle(match(pair,hp,10),[],base);
        const a=r.entries.ready.attempt;
        assert.deepEqual([a.score,a.rivalScore],hp);
        assert.equal(a.arenaScore,undefined);
        assert.equal(getArenaWeeklyStats([a,a],arenaWeekRange(base)).duel.score,0);
        const record={arenaHistory:{x:a}};
        assert.equal(playerWallet(record).correct,0);
        assert.deepEqual(careerStats(record),careerStats({}));
    }
});
test('practice requires active answers, ignores former daily quota and is idempotent',()=>{
    const history=[];
    function play(game) {
        const result=settle(game,history,base);
        history.push(result);
        return result.valid;
    }
    assert.equal(play(match(pair,undefined,4)),false);
    assert.equal(play(match(pair,undefined,5,[4,0])),false);
    const timeout=match(pair,undefined,5);
    timeout.players[1].log[0].id=null;
    assert.equal(play(timeout),false);
    const first=match(pair);
    assert.equal(play(first),true);
    assert.equal(settle(first,history,base),history.at(-1));
    for(const users of [[...pair].reverse(),['ready','green'],['ready','gold'],pair]) {
        assert.equal(play(match(users)),true);
        assert.equal(history.at(-1).entries.ready.points,undefined);
    }
});

function open() {
    const h=[], service=friendService(h);
    const tokens=pair.map(()=>randomUUID());
    let code, match;
    const act=(i,op,t=0,values={})=>service({op,user:pair[i],token:tokens[i],code,match,hero:i,...values},base+t);
    ({code,match}=act(0,'create'));
    act(1,'join');
    return {h,act,start:()=>{act(0,'ready',0,{ready:true});match=act(1,'ready',0,{ready:true}).match;}};
}
test('server locks two seats, conceals answer, rejects forged/stale input and cancels disconnect',()=>{
    const {h,act,start}=open();
    assert.throws(()=>act(0,'join',0,{user:'green',token:randomUUID()}),/已滿/);
    assert.throws(()=>act(0,'join',0,{token:randomUUID()}),/已在房/);
    start();
    assert.equal(act(0,'poll',2000).question,null);
    const q=act(0,'poll',3000).question;
    assert.equal(q.target.id,undefined);
    assert.equal(q.options[0].word,undefined);
    assert.equal(act(0,'answer',3010,{since:0,id:'invented'}).state.count,0);
    const row=act(0,'answer',3200,{since:0,id:q.options[0].id});
    assert.equal(row.state.count,1);
    assert.equal(act(0,'answer',5500,{since:0,id:q.options[0].id}).state.count,1);
    assert.equal(act(0,'poll',10001).phase,'closed');
    assert.equal(h.length,0);
});
test('inactive players time out, neither earns credit, rematch then leave does not award twice',()=>{
    const {h,act,start}=open();
    start();
    for(let n=1000;n<=79000;n+=1000) {act(0,'poll',n);act(1,'poll',n);}
    assert.equal(h.length,1);
    assert.equal(h[0].valid,false);
    assert.equal(h[0].entries.blue.points,undefined);
    assert.equal(act(0,'poll',80000).phase,'result');
    start();
    assert.equal(act(1,'leave',1000).phase,'closed');
    assert.equal(h.length,1);
});
