import test from 'node:test';
import assert from 'node:assert/strict';
import { masteryThemes } from './mastery-themes.js';
import { masteryView, battleStyle, settleMastery, styleHero } from './hero-mastery.js';
import { heroes } from './duel-rewards.js';
import { moves } from './duel-moves.js';
import { scoreMatch } from './duel-service.js';
import { DUEL_START } from './arena-scoring.js';

const owned=heroes.map((_,id)=>id);
const rows=Array.from({length:10},(_,n)=>{
    const options=Array.from({length:4},(_,i)=>({id:n+'-'+i,word:'word'+n+'-'+i,chinese:'單字'+n+'-'+i}));
    return {target:options[0],options,answer:options[0].id,id:options[0].id,rival:options[1].id,elapsed:1000,delay:2000};
});
test('all mastery themes match permanent fighter IDs, skills and distinct rewards',()=>{
    assert.equal(masteryThemes.length,heroes.length);
    assert.deepEqual(masteryThemes.map(t=>t.name),heroes);
    assert.deepEqual(moves.map(t=>t.name),heroes);
    assert.equal(new Set(masteryThemes.flatMap(t=>t.rewards.map(r=>r.name))).size,heroes.length*5);
    assert.deepEqual(masteryThemes[0].rewards.map(r=>r.name),
        ['珍珠徽章','珍珠召喚師','黑糖珍珠頭框','奶茶躍擊出場動畫','流光珍珠動態頭框']);
    for(const id of [-1,heroes.length,'1',null,1.5]) {
        assert.throws(()=>styleHero({},id,'frame','off'));
        assert.throws(()=>settleMastery({},owned,id,rows,'combat'));
    }
});

for (const [hero,{name,rewards}] of masteryThemes.entries()) {
    test(name+'：跨門檻、舊存檔、重複完賽、借角與裝備隔離',()=>{
        assert.deepEqual(rewards.map(r=>r.at),[5,15,30,60,200]);
        const other=(hero+1)%heroes.length;
        const neighbor={count:210,entrance:false,frame:'still'};
        for(const [i,{name:reward,at}] of rewards.entries()){
            const records={[hero]:{count:at-1},[other]:neighbor};
            const before=masteryView(records[hero],hero);
            assert.equal(before.remaining,1);
            assert.equal(before.next.name,reward);
            assert.equal(before.tier,i);
            assert.equal(masteryView({count:at},hero).tier,i+1);
            for(const mode of ['classic','combat']){
                const {mastery,heroMastery}=settleMastery(records,owned,hero,rows,mode);
                assert.equal(mastery.unlocked,reward);
                assert.equal(heroMastery[other],neighbor);
                assert.equal(records[hero].count,at-1);
                assert.equal(settleMastery(heroMastery,owned,hero,rows,mode).mastery.unlocked,null);
                assert.equal(settleMastery(records,[other],hero,rows,mode).heroMastery,records);
                const style=battleStyle(heroMastery,hero,false);
                assert.equal(style.frame,at>=200?'orbit':at>=30?'still':'off');
                assert.equal(style.entrance,at>=60);
                assert.deepEqual(battleStyle(heroMastery,hero,true),{...style,entrance:false});
            }
        }
        for(const [count,key,value] of [[29,'frame','still'],[59,'entrance',true],[199,'frame','orbit'],[200,'frame','bad']])
            assert.throws(()=>styleHero({[hero]:{count}},hero,key,value));
        for(const frame of ['still','off']) {
            const saved=styleHero({[hero]:{count:199},[other]:neighbor},hero,'frame',frame);
            const off=styleHero(saved,hero,'entrance',false);
            const next=settleMastery(off,owned,hero,rows,'classic').heroMastery;
            assert.deepEqual(next,{[hero]:{count:200,frame,entrance:false},[other]:neighbor});
            assert.deepEqual(battleStyle(next,hero,false),{hero,frame,entrance:false});
        }
    });
}

test('equipment never changes the outcome, weekly points, wallet or practice records',()=>{
    for(const hero of owned) {
        const score=frame=>{
            const heroMastery={[hero]:{count:200,frame,entrance:frame!=='off'}};
            const heroStyle=battleStyle(heroMastery,hero,false);
            return scoreMatch({hero,id:'demo',opponent:hero===1?2:1,rows,timed:true,at:DUEL_START+1,heroStyle},
                {heroMastery,duelWallet:{owned,hero}},DUEL_START+2);
        };
        const clean=score('off');
        for(const frame of ['orbit','still']) {
            const result=score(frame);
            assert.equal(result.recap.heroStyle.frame,frame);
            assert.deepEqual({...result.recap,heroStyle:null},{...clean.recap,heroStyle:null});
            assert.deepEqual({...result.updates,heroMastery:null},{...clean.updates,heroMastery:null});
        }
    }
});
