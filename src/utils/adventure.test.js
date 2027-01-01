import test from 'node:test';
import assert from 'node:assert/strict';
import { TRIVIA_CARDS } from '../constants/triviaData.js';
import { ARENA_DAY_MS as day, arenaWeekRange } from './arena-scoring.js';
import { semester, firstRankedDay, seasonStats } from './duel-ranks.js';
import { starHero, rosterIds } from './duel-season.js';
import { stampWallet, playerWallet } from './duel-rewards.js';
import { activeStreak, studyProgress, stampNotice, stamp, onlineUpdate, soloQualifies, duelQualifies, weeklyLearning,
    weeklyHint, bookUpgrade, weeklyTickets, todayCard, hasReadToday, markRead, toggleTriviaFavorite,
    claimCard as redeem, recordCorrection } from './adventure.js';

import { createGoldDeck, drawFromDeck } from './trivia-deck.js';
const deck=createGoldDeck({},()=>0);
const claimCard=(...args)=>redeem(...args,(album,request)=>drawFromDeck(deck,album,request));

const monday=Date.parse('2026-12-21T00:00:00+08:00');
function student(days=0){
    const data={adventureBook:bookUpgrade({},monday,[])};
    for(let i=0;i<days;i++) data.engagement=stamp(data,monday+i*day).engagement;
    return data;
}
test('login retains legacy presence but does not stamp, Taipei midnight changes the free fact',()=>{
    const data={arenaTierProgress:{activity:{anchorAt:monday-1}}};
    assert.deepEqual(onlineUpdate(data,monday).onlineDays.dates,['2026-12-20','2026-12-21']);
    assert.notEqual(todayCard(monday-1).id,todayCard(monday).id);
    assert.equal(markRead(monday,todayCard(monday-1).id),null);
    data.triviaReading=markRead(monday,todayCard(monday).id);
    assert.equal(hasReadToday(data,monday+day-1),true);
    assert.equal(hasReadToday(data,monday+day),false);
    assert.equal(hasReadToday(data,monday+200*day),false);
    assert.equal(data.engagement,undefined);
});
test('a legacy weekly read or favorite never substitutes for ownership',()=>{
    const id=todayCard(monday).id;
    const data={triviaReading:{week:monday,ids:[id]},triviaFavorites:[id]};
    assert.ok(hasReadToday(data,monday));
    assert.ok(!hasReadToday(data,monday+day));
    assert.throws(()=>toggleTriviaFavorite(data,id),/永久收藏/);
    data.triviaFavorites=[];
    assert.throws(()=>toggleTriviaFavorite(data,id),/永久收藏/);
    data.triviaCollection={[id]:{isSpecial:false}};
    Object.assign(data,toggleTriviaFavorite(data,id));
    assert.deepEqual(data.triviaFavorites,[id]);
    assert.deepEqual(toggleTriviaFavorite(data,id).triviaFavorites,[]);
});
test('B or higher on a completed solo is required, including easy and phrase',()=>{
    for(const rank of ['S','A','B','C','D','E',null]) for(const mode of ['simple','phrase-quiz','adv']) {
        assert.equal(soloQualifies({rank,completed:true,mode}),['S','A','B'].includes(rank));
        assert.equal(soloQualifies({rank,completed:false,mode}),false);
    }
});
test('ranked and casual require five hits or every correction with at least one original hit',()=>{
    for(let n=0;n<=10;n++) for(const ranked of [true,false]){
        const rows=Array.from({length:10},(_,i)=>({target:{id:i},answer:i<n?i:null}));
        const corrected=rows.slice(n).map(r=>r.target.id);
        const game={ranked,rows,correctCount:n,completed:true,corrected:corrected.slice(1)};
        assert.equal(duelQualifies(game),n>=5);
        assert.equal(duelQualifies({...game,corrected}),n>=1);
        for(const other of [{forfeit:true},{rows:rows.slice(1)},{friend:true},{idleReason:'timeout'},{completed:false}])
            assert.equal(duelQualifies({...game,corrected,...other}),false);
    }
});
test('five different notebook entries required per day, duel reviews do not count towards five',()=>{
    const data=student();
    data.engagement=recordCorrection(data,monday,'duel');
    for(const id of [1,2,2,3,4]) data.engagement=recordCorrection(data,monday,id,true);
    assert.equal(data.engagement.adventure,undefined);
    data.engagement=recordCorrection(data,monday,5,true);
    assert.equal(weeklyLearning(data,arenaWeekRange(monday)).corrections,6);
    data.engagement=recordCorrection(data,monday+day,6,true);
    assert.equal(data.engagement.adventure.totalDays,1);
    assert.equal(stamp(data,monday+day-1).changed,false);
});
test('gaps reset only the active run, late receipts and day 30 do not duplicate rewards',()=>{
    const data=student(30);
    assert.equal(activeStreak(data.engagement.adventure,monday+31*day),0);
    data.engagement=stamp(data,monday+32*day).engagement;
    const wallet=stampWallet(data,monday+32*day,data.engagement);
    assert.ok(wallet.owned.includes(19));
    data.engagement=stamp(data,monday+31*day).engagement;
    const {totalDays,currentStreak,bestStreak}=data.engagement.adventure;
    assert.deepEqual([totalDays,currentStreak,bestStreak],[32,2,30]);
    assert.equal(stampWallet({...data,duelWallet:wallet},monday+32*day,data.engagement).owned.filter(id=>id===19).length,1);
});
test('cumulative 5 and weekly 3 random and 5/7 choice carry over into another week without duplicate claims',async()=>{
    const data=student(8);
    assert.deepEqual(weeklyTickets(data,monday+7*day).map(t=>t.choice),[false,false,true,true]);
    const tickets=weeklyTickets(data,monday+6*day);
    const first=await claimCard(data,tickets,tickets[0].key,null,monday,0);
    Object.assign(data,first.updates);
    const again=await claimCard(data,[],tickets[0].key,null,monday,.5);
    assert.deepEqual(again.updates,{});
    assert.equal(again.card.id,first.card.id);
    const second=await claimCard(data,tickets,tickets[1].key,null,monday,0);
    assert.notEqual(first.card.id,second.card.id);
    assert.equal(weeklyTickets(data,monday+7*day).length,3);
});
test('a choice ticket can choose any of the 200 numbers, including unread cards in later weeks',async()=>{
    const data=student(5), at=monday+7*day;
    const tickets=weeklyTickets(data,at), key=tickets.find(t=>t.choice).key;
    assert.equal(TRIVIA_CARDS.length,200);
    assert.equal(new Set(TRIVIA_CARDS.map(c=>c.id)).size,200);
    for (const {id} of TRIVIA_CARDS) {
        const {card,updates}=await claimCard(data,tickets,key,id,at,.5);
        assert.equal(card.id,id);
        assert.equal(updates.triviaCollection[id].isSpecial,deck.goldIds.includes(id));
        assert.equal(updates.triviaRewardClaims[key].cardId,id);
        assert.equal(updates.triviaReading,undefined);
    }
    const first=TRIVIA_CARDS[0].id,last=TRIVIA_CARDS.at(-1).id;
    await assert.rejects(()=>claimCard(data,tickets,key,null,at,0),/保留/);
    await assert.rejects(()=>claimCard(data,tickets,key,'missing',at,0),/保留/);
    await assert.rejects(()=>claimCard(data,tickets,tickets[0].key,last,at,0),/隨機券/);
    Object.assign(data,(await claimCard(data,tickets,key,last,at,0)).updates);
    assert.deepEqual((await claimCard(data,[],key,last,at,0)).updates,{});
    await assert.rejects(()=>claimCard(data,[],key,first,at,0),/其他卡片/);
    assert.equal(weeklyTickets(data,at).length,2);
});
test('already owned numbers and a complete album never spend another ticket',async()=>{
    const data=student(5), at=monday+4*day;
    const card=todayCard(at), tickets=weeklyTickets(data,at), key=tickets[2].key;
    const draw=()=>claimCard(data,tickets,key,card.id,at,0);
    data.triviaReading=markRead(at,card.id);
    data.triviaCollection={[card.id]:{isSpecial:false}};
    await assert.rejects(draw,/保留/);
    assert.equal(weeklyTickets(data,at).length,3);
    data.triviaCollection=Object.fromEntries(TRIVIA_CARDS.map(c=>[c.id,{}]));
    await assert.rejects(()=>claimCard(data,tickets,tickets[0].key,null,at,0),/保留/);
    await assert.rejects(draw,/保留/);
    assert.equal(weeklyTickets(data,at).length,3);
});
test('old ranks never seed semester standings, carry only earned rights and de-duplicate first week',()=>{
    const data=student(3), at=monday+2*day;
    delete data.adventureBook;
    data.arenaTierProgress={highestTier:'diamond'};
    data.adventureBook=bookUpgrade(data,at,[{key:monday+':basic'},{key:'rank',isSpecial:true}]);
    assert.equal(bookUpgrade(data,at+7*day,[]),data.adventureBook);
    assert.equal(weeklyTickets(data,at).length,2);
    assert.doesNotMatch(JSON.stringify(data.adventureBook),/diamond|rank/);
    data.triviaRewardClaims={[monday+':basic']:{}};
    assert.equal(weeklyTickets(data,at).length,1);
    const january = Date.parse('2027-01-01T00:00:00+08:00');
    assert.equal(semester(january-1,false).key,null);
    assert.deepEqual(semester(january,false),{key:'2027-01',title:'練兵季',days:31,end:firstRankedDay,lineupKey:'2026-09'});
    assert.equal(semester(firstRankedDay-1,false).key,'2027-01');
    assert.equal(semester(firstRankedDay,false).key,'2027-02');
    assert.equal(seasonStats(data,semester(firstRankedDay,false)).score,0);
});
test('weekend goals never promise an unreachable ticket',()=>{
    assert.match(weeklyHint(5,false,monday+5*day),/再學習 2 天/);
    assert.doesNotMatch(weeklyHint(5,false,monday+6*day),/再學習/);
    assert.match(weeklyHint(6,false,monday+6*day),/再學習 1 天/);
    assert.match(weeklyHint(7,true,monday+6*day),/全勤/);
});
test('weekly stats aggregate actual questions and deduplicate attempts, excluding idle and friend practice',()=>{
    const a={id:'a',completed:true,totalQuestions:10,correctCount:8,timestamp:new Date(monday).toISOString(),learnedWords:['one']};
    const b={...a,id:'b',mode:'duel',totalQuestions:5,correctCount:3,learnedWords:['one','two']};
    const data={arenaHistory:{a,b,duplicate:a,idle:{...a,id:'c',idleReason:'idle'},friend:{...b,id:'d',friend:true},
        earlier:{...a,id:'e',timestamp:new Date(monday-1).toISOString()},partial:{...a,id:'f',completed:false}}};
    const s=weeklyLearning(data,arenaWeekRange(monday));
    assert.deepEqual([s.solo,s.duels,s.sessions,s.words,s.correct,s.total],[1,1,2,2,11,15]);
});

test('2 + 2 + 1 across weeks earns exactly one ordinary ticket, with no day-one ticket',()=>{
    const data=student(2);
    for (const i of [7,8,14]) data.engagement=stamp(data,monday+i*day).engagement;
    const now=monday+14*day;
    assert.equal(weeklyTickets(data,now-day).length,0);
    assert.deepEqual(weeklyTickets(data,now).map(t=>t.key),['study-total/5']);
    assert.deepEqual(stampNotice(data.engagement,now).awards,['隨機券 ×1']);
    assert.equal(stamp(data,now+1).changed,false);
    const tracker=data.engagement.adventure;
    assert.equal(studyProgress({...tracker,totalDays:99,dates:[...tracker.dates,...tracker.dates,'bad','2099-01-01']},now).days,5);
});
test('weekly, repeat and achievement tickets stack and consecutive full weeks are optional',()=>{
    const data=student(3);
    assert.deepEqual(stampNotice(data.engagement,monday+2*day).awards,['隨機券 ×2']);
    for(let i=3;i<35;i++){
        if(i>=7 && i<14) continue;
        const at=monday+i*day;
        data.engagement=stamp(data,at).engagement;
        if(i===4) assert.deepEqual(stampNotice(data.engagement,at).awards,['隨機券 ×1','自選券 ×1']);
    }
    const at=monday+34*day;
    const tickets=weeklyTickets(data,at);
    assert.equal(tickets.filter(t=>!t.choice).length,9);
    assert.equal(tickets.filter(t=>t.choice).length,8);
    assert.equal(studyProgress(data.engagement.adventure,at+180*day).stars,4);
    assert.deepEqual(stampNotice(data.engagement,at).awards,['自選券 ×1','全勤星星 ×1','解鎖晨星徽章']);
});
test('V1 preserves unused first-day rewards once and will not generate more',()=>{
    const data=student(8);
    data.adventureBook={version:1,firstWeek:monday,credits:[]};
    data.triviaRewardClaims={['study-week/'+monday+'/1']:{}};
    data.adventureBook=bookUpgrade(data,monday+7*day,[]);
    data.engagement=stamp(data,monday+14*day).engagement;
    assert.equal(bookUpgrade(data,monday+14*day,[]),data.adventureBook);
    assert.deepEqual(weeklyTickets(data,monday+14*day).filter(t=>t.key.endsWith('/1')).map(t=>t.key),['study-week/'+(monday+7*day)+'/1']);
});
test('star rewards at 8, 12 and 20 weeks, independent of seasonal heroes',()=>{
    const data=student();
    for(let i=0;i<140;i++){
        const at=monday+i*day;
        data.engagement=stamp(data,at).engagement;
        if(i===55) assert.ok(stampNotice(data.engagement,at).awards.includes('解鎖星輝頭框'));
        if(i===82) assert.ok(!playerWallet(data,at).owned.includes(starHero));
        if(i===83) {
            assert.ok(stampNotice(data.engagement,at).awards.includes('解鎖星羽企鵝'));
            data.duelWallet=stampWallet(data,at,data.engagement);
            assert.ok(data.duelWallet.owned.includes(starHero));
            assert.deepEqual(rosterIds(monday,data.duelWallet.owned),[...rosterIds(monday),starHero]);
        }
        if(i===139) assert.ok(stampNotice(data.engagement,at).awards.includes('解鎖流星光環'));
    }
    assert.equal(playerWallet(data,monday+200*day).owned.filter(id=>id===starHero).length,1);
});
