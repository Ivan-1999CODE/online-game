import assert from 'node:assert/strict';
import test from 'node:test';
import { createFight, advance, ROUND, createDeck, planBot, difficulty, move } from './duel-combat.js';
import { heroes } from './duel-rewards.js';
import { moves, phase, technique } from './duel-moves.js';
import { createSeededRandom } from './phrase-library.js';

const card = () => ({ target:{id:1}, options:[{id:1},{id:2}] });
function fight(...times) {
    const s=createFight(times.map(at=>({at,correct:true})));
    return [s,(t,id)=>advance(s,t,card,id)];
}

test('each hero has three techniques, a distinct prop and the same combo timing',()=>{
    assert.deepEqual(moves.map(m=>m.name),heroes);
    assert.equal(new Set(moves.flatMap(m=>[m.quick,m.skill,m.ultimate])).size,heroes.length*3);
    assert.deepEqual([1,2,3,4,5,6,7,8,9,10,11,12].map(phase),[0,2,3,0,2,6,0,2,3,0,2,6]);
    moves.forEach((m,id)=>{
        assert.deepEqual([2,3,5,6].map(s=>technique(id,s)),[m.quick,m.skill,m.quick,m.ultimate]);
        assert.ok(m.stance&&m.reaction&&m.sound);
    });
    assert.equal(new Set(moves.map(m=>m.path+m.light)).size,heroes.length);
});
test('feedback holds, timeout and wrong reset combo, spam cannot skip',()=>{
    const [s,tick]=fight();
    tick(0,1);
    tick(849,2);
    assert.equal(s.log.length,1);
    assert.equal(s.hp[1],93);
    tick(850);
    assert.equal(s.lock,null);
    tick(900,2);
    tick(2899,1);
    assert.equal(s.lock.correct,false);
    assert.equal(s.streak[0],0);
    tick(2900);
    assert.equal(s.lock,null);
    tick(12900,1);
    assert.equal(s.lock.id,null);
    assert.equal(s.log.length,3);
});
test('both 300ms boundaries block, 301ms hits, blocked attacks preserve combo',()=>{
    for(const delta of [-301,-300,0,300,301]){
        const [s,tick]=fight(1000+delta);
        tick(1000,1);
        tick(2000);
        assert.deepEqual(s.hp,Math.abs(delta)>300?[93,93]:[100,100]);
        assert.deepEqual(s.streak,[1,1]);
        assert.equal(s.blocks,Number(Math.abs(delta)<=300));
    }
    const [s,tick]=fight(6000);
    for(let n=1;n<=6;n++)tick(n*1000,1);
    tick(7100);
    assert.equal(s.hp[1],62);
    assert.equal(s.log[5].attack.blocked,6000);
    assert.deepEqual(s.best,[6,1]);
    for (const side of [0,1])
        assert.deepEqual([1,2,3,4,5,6,7].map(n=>move(side,n,1).power),[7,7,10,7,7,15,7]);
});
test('both players stop at exactly 60 seconds and keep the final HP',()=>{
    assert.equal(ROUND,60000);
    const [s,tick]=fight(ROUND);
    tick(ROUND,1);
    tick(ROUND+500,1);
    assert.equal(s.ended,60000);
    assert.deepEqual(s.hp,[100,100]);
    assert.deepEqual(s.hits,[0,0]);
});
test('last shot lands after time and an earlier KO blocks later submissions',()=>{
    const [s,tick]=fight();
    // A completely idle player is locked by the fifth timeout at 58s.
    s.start=ROUND-1000;
    tick(ROUND-5,1);
    tick(ROUND,1);
    assert.equal(s.ended,null);
    tick(ROUND+301);
    assert.deepEqual(s.hp,[100,93]);
    assert.equal(s.ended,ROUND);
    const [knockout,step]=fight(1000);
    knockout.hp[0]=4;
    step(1301,1);
    assert.equal(knockout.ended,1300);
    assert.deepEqual(knockout.hp,[0,100]);
    assert.equal(knockout.log.length,0);
});
test('practice bridges warm-up and standard without changing existing bot parameters',()=>{
    assert.deepEqual(difficulty.map(d=>[d.id,d.label,d.ms,d.accuracy]),[
        ['warm','暖身',3400,.5], ['practice','練習',3000,.65],
        ['standard','標準',2450,.75], ['expert','高手',1650,.9]
    ]);
    for (const [level,{accuracy,ms}] of difficulty.entries()) {
        const rolls = [.5,accuracy-.0001,.5,accuracy];
        const bot = planBot(card,level,()=>rolls.shift()??.5);
        assert.deepEqual(bot.slice(0,3).map(a=>[a.at,a.correct]),[
            [ms,true],[2*ms+850,false],[3*ms+850+2000,.5<accuracy]
        ]);
    }
});
test('all bot speeds use independent valid cards, late ticks produce identical HP',()=>{
    const pool=Array.from({length:24},(_,i)=>({target:{id:String(i),word:'term'+i,chinese:'字義'+i}}));
    const random=createSeededRandom(123);
    const draw=createDeck(pool,random);
    const series=Array.from({length:48},()=>draw());
    assert.equal(new Set(series.slice(0,24).map(q=>q.target.id)).size,24);
    assert.ok(series.every((q,i)=>q.options.length===4 && q.target!==series[i-1]?.target));
    for (const level of difficulty.keys()){
        const bot=planBot(draw,level,random);
        const a=createFight(bot), b=createFight(bot);
        for(let t=0;t<ROUND+1000;t+=50) advance(a,t,card);
        advance(b,ROUND+1000,card);
        assert.deepEqual(a.hp,b.hp);
        assert.deepEqual(a.best,b.best);
        assert.equal(a.ended,b.ended);
        assert.ok(a.ended>0);
    }
});
