import test from 'node:test';
import assert from 'node:assert/strict';
import {TRIVIA_CARDS} from '../constants/triviaData.js';
import {claimCard,stamp,stampNotice} from './adventure.js';
import {achievementTickets,applyColorChanges,collectionCounts,createGoldDeck,drawFromDeck,
    goldBadges,ownedColorChanges,validateDeck} from './trivia-deck.js';

const ids=TRIVIA_CARDS.map(c=>c.id);
const at=Date.parse('2026-12-29T12:00:00+08:00');
const deck=createGoldDeck({},()=>.45);
const draw=(album,request)=>drawFromDeck(deck,album,request);
const legacy=(total,gold)=>Object.fromEntries(ids.slice(0,total).map((id,i)=>[id,{
    isSpecial:i<gold,unlockedAt:new Date(at+i).toISOString(),rewardKey:'old-'+i
}]));

test('each allocation has exactly 20 distinct real card IDs and does not reorder the facts',()=>{
    const other=createGoldDeck({},()=>.9);
    assert.notDeepEqual(new Set(deck.goldIds),new Set(other.goldIds));
    for(let n=0;n<500;n++) {
        const plan=createGoldDeck();
        assert.equal(new Set(plan.goldIds).size,20);
        assert.ok(plan.goldIds.every(id=>ids.includes(id)));
        validateDeck(plan);
    }
    assert.deepEqual(ids,TRIVIA_CARDS.map(c=>c.id));
    assert.throws(()=>validateDeck({...deck,goldIds:Array(20).fill(ids[0])}),/卡片/);
    assert.throws(()=>validateDeck({...deck,goldIds:[...deck.goldIds.slice(1),'invalid']}),/卡片/);
});
test('all 200 choices match the same 200 random outcomes, including old choice wrappers',async()=>{
    for(const [i,id] of ids.entries()){
        const choice={key:'choice',choice:true,isSpecial:true};
        const selected=await claimCard({},[choice],'choice',id,at,.99,draw);
        const random=await claimCard({},[{key:'random'}],'random',null,at,(i+.5)/ids.length,draw);
        assert.equal(random.card.id,id);
        assert.equal(selected.card.id,id);
        const gold=deck.goldIds.includes(id);
        assert.equal(random.updates.triviaCollection[id].isSpecial,gold);
        assert.equal(selected.updates.triviaCollection[id].isSpecial,gold);
        const retry=await claimCard(selected.updates,[],'choice',id,at+1,0,()=>assert.fail('retried a completed draw'));
        assert.deepEqual(retry.updates,{});
        assert.equal(retry.card.id,id);
    }
});
test('mixed redemptions always finish at 180 blue and 20 gold with no duplicates or leaked IDs',async()=>{
    const data={};
    for(let n=0;n<200;n++) {
        const key='claim'+n;
        const choice=n%3===0;
        const chosen=choice ? ids.findLast(id=>!data.triviaCollection?.[id]) : null;
        const {card,updates}=await claimCard(data,[{key,choice}],key,chosen,at+n,.31,draw);
        assert.ok(!data.triviaCollection?.[card.id]);
        assert.deepEqual(Object.keys(updates).sort(),['triviaCollection','triviaRewardClaims']);
        Object.assign(data,updates);
        assert.deepEqual(ownedColorChanges(deck,data.triviaCollection),{});
    }
    assert.deepEqual(collectionCounts(data.triviaCollection),{total:200,gold:20,blue:180});
    assert.equal(Object.keys(data.triviaRewardClaims).length,200);
    await assert.rejects(claimCard(data,[{key:'extra',isSpecial:true}],'extra',null,at,0,draw),/券已保留/);
    assert.ok(!data.triviaRewardClaims.extra);
    assert.deepEqual(goldBadges.map(([goal])=>goal),[1,5,10,15,20]);
});
test('guaranteed rewards select only remaining gold, then yield new blue cards without a 21st gold',async()=>{
    const data={};
    for(let n=1;n<=21;n++){
        const key='prize'+n;
        const {card,updates}=await claimCard(data,[{key,isSpecial:true}],key,null,at+n,.82,draw);
        Object.assign(data,updates);
        assert.equal(data.triviaCollection[card.id].isSpecial,n<=20);
    }
    assert.deepEqual(collectionCounts(data.triviaCollection),{total:21,gold:20,blue:1});
});
test('preserve all legacy unlocks, prioritizing the earliest gold and only recoloring if unavoidable',()=>{
    for (const [total,gold,expected,changes] of [[0,0,0,0],[80,8,8,0],[180,0,0,0],[199,19,19,0],
        [200,20,20,0],[200,12,20,8],[187,0,7,7],[199,24,20,4]]) {
        const album=legacy(total,gold);
        const plan=createGoldDeck(album);
        const delta=ownedColorChanges(plan,album);
        assert.equal(Object.keys(delta).length,changes);
        const saved=applyColorChanges(album,delta);
        assert.deepEqual(collectionCounts(saved),{total,gold:expected,blue:total-expected});
        assert.deepEqual(ownedColorChanges(plan,saved),{});
        for(const [id,old] of Object.entries(album)) {
            assert.equal(saved[id].unlockedAt,old.unlockedAt);
            assert.equal(saved[id].rewardKey,old.rewardKey);
            if (Object.hasOwn(delta,id)) assert.equal(saved[id].legacyGold,old.isSpecial);
            else assert.deepEqual(saved[id],old);
        }
        if(gold>20) assert.ok(ids.slice(0,20).every(id=>saved[id].isSpecial));
    }
});
test('30, 100, 200 days grant separate choice and guaranteed draws in either order, honoring legacy receipts',async()=>{
    for(const milestone of [30,100,200]){
        const key='milestone:'+milestone;
        const reward={key,choice:true,isSpecial:true,sourceLabel:'累積冒險'};
        assert.deepEqual(achievementTickets(reward,{[key]:{cardId:ids[0]}}),[]);
        for(const choiceFirst of [true,false]){
            const data={};
            for(const choice of [choiceFirst,!choiceFirst]){
                const pending=achievementTickets(reward,data.triviaRewardClaims);
                const ticket=pending.find(t=>t.choice===choice);
                const chosen=choice ? ids.find(id=>!deck.goldIds.includes(id)) : null;
                const {card,updates}=await claimCard(data,pending,ticket.key,chosen,at,0,draw);
                Object.assign(data,updates);
                assert.equal(data.triviaCollection[card.id].isSpecial,!choice);
            }
            assert.deepEqual(achievementTickets(reward,data.triviaRewardClaims),[]);
            assert.equal(collectionCounts(data.triviaCollection).gold,1);
        }
        let student={};
        for(let day=milestone-1;day>=0;day--) student.engagement=stamp(student,at-day*86400000).engagement;
        const notice=stampNotice(student.engagement,at);
        assert.match(notice.awards.join(' '),/隨機券.*金卡.*自選券/);
    }
});
test('failed or stale resolutions cannot consume a ticket',async()=>{
    const ticket={key:'pick',choice:true};
    for (const answer of [{id:ids[1],isSpecial:false},{id:ids[0]},{}]) {
        await assert.rejects(claimCard({},[ticket],'pick',ids[0],at,0,()=>answer),/券已保留/);
    }
    await assert.rejects(claimCard({},[],'unknown',null,at,0,draw),/已更新/);
    for (const [total,gold,isSpecial,guarantee] of [[20,20,true,false],[180,0,false,false],[0,0,false,true]]) {
        const data={triviaCollection:legacy(total,gold)};
        await assert.rejects(claimCard(data,[{key:'test',isSpecial:guarantee}],'test',null,at,0,
            ()=>({id:ids.at(-1),isSpecial})),/券已保留/);
    }
});
