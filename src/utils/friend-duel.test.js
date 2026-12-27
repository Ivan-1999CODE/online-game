import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { allowance, friendService, settle } from '../../scripts/friend-rooms.mjs';
import { getArenaWeeklyStats, arenaWeekRange } from './arena-scoring.js';
import { playerWallet } from './duel-rewards.js';
import { careerStats } from './duel-ranks.js';

const base=Date.parse('2026-12-21T00:00:00+08:00');
function match(users,hp=[70,35],n=8,hits=[4,2]) {
    return {match:randomUUID(),players:users.map(user=>({user,log:Array.from({length:n},()=>({id:'x',correct:true}))})),
        state:{hp,hits}};
}
const pair=['ready','blue'];
test('three consecutive timeouts for either player void both scores and preserve the valid match quota',()=>{
    for(const side of [0,1]) for(const log of ['---yyyyy','yy---yyy','yyyyy---','yyyyy----n']){
        const game=match(pair,[90,90],8,[5,5]);
        game.players[side].log=[...log].map(key=>({id:key==='-'?null:key,correct:key==='y'}));
        const result=settle(game,[],base);
        assert.equal(result.valid,false);
        for(const user of pair) {
            const entry=result.entries[user];
            assert.match(entry.reason,/連續 3 題逾時/);
            assert.equal(entry.points,0);
            assert.equal(entry.attempt.arenaEligible,false);
            assert.equal(getArenaWeeklyStats([entry.attempt],arenaWeekRange(base)).duel.count,0);
        }
        assert.equal(settle(game,[result],base+1),result);
        assert.deepEqual(allowance([result],pair,base).map(q=>q.used),[0,0]);
        const next=settle(match(pair),[result],base+2);
        assert.equal(next.entries.ready.points,150);
        assert.equal(next.entries.blue.points,50);
    }
});

test('two timeouts followed by an active wrong answer reset the streak even when both sides time out',()=>{
    const game=match(pair,[90,90],10,[5,5]);
    for(const p of game.players) {
        p.log=[...'yyy--n--yy'].map(key=>({id:key==='-'?null:key,correct:key==='y'}));
    }
    const result=settle(game,[],base);
    assert.equal(result.valid,true);
    for(const user of pair) assert.equal(result.entries[user].points,100);
});
test('friend receipts use actual result and half points without wallet, win or season credit',()=>{
    for(const [hp,points,category] of [[[88,25],150,'wins'],[[41,41],100,'draws'],[[0,33],50,'losses']]) {
        const r=settle(match(pair,hp,10),[],base);
        assert.equal(r.entries.ready.points,points);
        assert.equal(r.entries.blue.points,200-points);
        const a=r.entries.ready.attempt;
        const stats=getArenaWeeklyStats([a,a],arenaWeekRange(base));
        assert.equal(stats.duel[category],1);
        assert.equal(stats.duel.score,points);
        const record={arenaHistory:{x:a}};
        assert.equal(playerWallet(record).correct,0);
        assert.deepEqual(careerStats(record),careerStats({}));
    }
});
test('first valid pair only, switch sides, per-account cap, Taipei reset and duplicate settlement',()=>{
    const history=[];
    function pay(game,t=base) {
        const result=settle(game,history,t);
        history.push(result);
        return result.entries.ready.points;
    }
    assert.equal(pay(match(pair,undefined,4)),0);
    assert.equal(pay(match(pair,undefined,5,[4,0])),0);
    const timeout=match(pair,undefined,5);
    timeout.players[1].log[0].id=null;
    assert.equal(pay(timeout),0);
    const first=match(pair);
    assert.equal(pay(first),150);
    assert.equal(settle(first,history,base),history.at(-1));
    assert.equal(pay(match([...pair].reverse())),0);
    assert.equal(pay(match(['ready','green'])),150);
    assert.equal(pay(match(['ready','gold']),base+86400000-1),0);
    assert.equal(history.at(-1).entries.gold.points,50);
    assert.equal(pay(match(pair),base+86400000),150);
});
test('friend scores share the ordinary daily 5 and weekly 25 slots',()=>{
    const rows=[];
    for(let i=0;i<7;i++) {
        const day=base+i*86400000;
        rows.push(settle(match(pair),[],day).entries.ready.attempt);
        for(let j=0;j<5;j++) rows.push({timestamp:new Date(day+j).toISOString(),mode:'duel',id:randomUUID(),
            completed:true,scoringVersion:2,plannedQuestions:10,totalQuestions:10,correctCount:4,score:4,rivalCorrect:5});
    }
    const result=getArenaWeeklyStats(rows,arenaWeekRange(base));
    assert.equal(result.duel.score,7*150+18*100);
    assert.equal(result.duel.count,25);
    assert.ok(result.daily.every(d=>d.selected.length===5));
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
    assert.equal(h[0].entries.blue.points,0);
    assert.equal(act(0,'poll',80000).phase,'result');
    start();
    assert.equal(act(1,'leave',1000).phase,'closed');
    assert.equal(h.length,1);
});
