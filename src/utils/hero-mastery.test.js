import test from 'node:test';
import assert from 'node:assert/strict';
import { masteryView, settleMastery, styleFrog } from './hero-mastery.js';

function finish(log, mode='classic', records={}, hero=0) {
    const rows = [...log].map(key=>({
        target:{id:'y'}, [mode==='combat'?'id':'answer']:key==='-'?null:key
    }));
    return settleMastery(records,[0,1],hero,rows,mode);
}

test('only completed ten-question duels with five correct answers count',()=>{
    assert.throws(()=>finish('yyyyy'));
    assert.equal(finish('yyyynnnnnn').mastery.count,0);
    assert.equal(finish('yyyyynnnnn').mastery.count,1);
    assert.equal(finish('yyyyyyyyyy').mastery.count,1);
});
test('three consecutive timeouts anywhere invalidate the match, even after five hits',()=>{
    for (const mode of ['classic','combat']) {
        for (const log of ['---yyyyyyy','yyyyy---yy','yyyyyyy---']) {
            assert.match(finish(log,mode).mastery.reason,/連續 3/);
        }
        assert.equal(finish('yy--yn--yy',mode).mastery.count,1);
    }
});
test('combat requires five hits and at least half of resolved questions, including timeouts',()=>{
    assert.equal(finish('yyyy','combat').mastery.count,0);
    assert.equal(finish('yyyyynnnn-','combat').mastery.count,1);
    assert.match(finish('yyyyynnnnn-','combat').mastery.reason,/50%/);
});
test('cross-mode progress stays separate per owned fighter and trial fighters earn nothing',()=>{
    const first=finish('yyyyynnnnn').heroMastery;
    const second=finish('yyyyy','combat',first).heroMastery;
    const third=finish('yyyyy','combat',second,1).heroMastery;
    assert.deepEqual(third,{0:{count:2},1:{count:1}});
    assert.equal(finish('yyyyy','combat',third,2).heroMastery,third);
    assert.throws(()=>finish('yyyyyyyyyy','friend'));
});
test('each milestone unlocks once, appearance choices survive later matches',()=>{
    for (const [tier,at] of [5,15,30,60,200].entries()) {
        const {heroMastery,mastery}=finish('yyyyy','combat',{0:{count:at-1}});
        assert.ok(mastery.unlocked);
        const view=masteryView(heroMastery[0]);
        assert.equal(view.tier,tier+1);
        assert.equal(view.entrance,at>=60);
        assert.equal(view.frame,at===200?'orbit':at>=30?'still':'off');
        assert.equal(finish('yyyyy','combat',heroMastery).mastery.unlocked,null);
    }
    assert.throws(()=>styleFrog({0:{count:199}},'frame','orbit'));
    assert.throws(()=>styleFrog({0:{count:59}},'entrance',true));
    const records=styleFrog(styleFrog({0:{count:200}},'frame','still'),'entrance',false);
    assert.deepEqual(finish('yyyyy','combat',records).heroMastery[0],{count:201,frame:'still',entrance:false});
});

test('the album and receipt use the same remaining games and current tier progress',()=>{
    for (const [count,level,remaining,progress] of [
        [0,'見習',5,0],[4,'見習',1,.8],[5,'初識',10,0],[29,'熟手',1,14/15],
        [59,'專精',1,29/30],[199,'精通大師',1,139/140],[200,'傳奇精通',0,1],[305,'傳奇精通',0,1]
    ]) {
        const view=masteryView({count});
        assert.deepEqual([view.level,view.remaining,view.progress],[level,remaining,progress]);
        assert.equal(view.next?.at ?? count,count+remaining);
    }
});
