import { duelPoints, DUEL_MS, scoredRow } from './duel-scoring.js';
import { duelScenes, pickDuelScene, pairingTime } from './duel-scenes.js';
import { trialAnswers, trialReport } from './duel-trial.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { DUEL_START as start, ARENA_DAY_MS as day, ARENA_WEEK_MS as week, getArenaWeeklyStats, arenaWeekRange, getArenaRoundScore, promotionRequirements } from './arena-scoring.js';
import { publicArenaSummary } from './arena-session-service.js';
import { settleArenaTier } from './arena-tiers.js';
import { buildSharedArenaBots, getSharedArenaBotEntry } from './arena-simulations.js';
import { soloPractice, personalPool, buildDuelQuestions, rivalProbability, prepareRival, planOpponent } from './duel-questions.js';
import { findOpponent, wallet, playerWallet, reward, rewardDuel, rewardReview, drawPools, drawTable, purchase, legend } from './duel-rewards.js';
import { scoreMatch, reserveMatch, completeMatch } from './duel-service.js';
import { ranks, rankAt, semester, seasonStats, settleRank, rankDifficulty, standings, careerStats, hasFounderMedal, firstRankedDay } from './duel-ranks.js';
import { firstRank, rankRewards } from './duel-rewards.js';
import { createSeededRandom } from './phrase-library.js';
import { hasAmbiguousTranslation } from '../constants/quizOptionRules.js';

const words = Array.from({ length: 42 }, (_, i) => ({
    word: 'word' + i, id: 'id' + i, chinese: '意思' + i, category: '1. 單字'
}));
const pool = (n, extra = {}, items = words) => personalPool({
    correctWordIds: words.slice(0, n).map(w => 'main:' + w.id), ...extra
}, items);
const rng = () => createSeededRandom(42);
const range = arenaWeekRange(start);
const stats = history => getArenaWeeklyStats(history, range);
function attempt(i, d, mine = 10, rival = 8) {
    return { id: d + '-d-' + i, timestamp: new Date(start + d * day + i).toISOString(),
        mode: 'duel', scoringVersion: 2, completed: true, plannedQuestions: 10, totalQuestions: 10,
        correctCount: mine, score: mine, rivalCorrect: rival, opponent: 5 };
}
const solo = (i, d) => ({ ...attempt(i, d), mode: 'quiz', id: d + '-s-' + i, score: 1000 });
const rounds = (days, count) => Array.from({ length: days }, (_, d) =>
    Array.from({ length: count }, (_, i) => [solo(i, d), attempt(i, d)])).flat(2);
const questions = buildDuelQuestions(pool(10).pool, rng());
const match = { id: 'a', at: start + 1, opponent: 1, hero: 0, rematch: false,
    rows: prepareRival(questions, 0.6, 1, rng()).map(r => ({ ...r, answer: r.target.id, timeout: false })) };

test('mastery follows personal answers on wins, draws and losses, independently of weekly points', () => {
    const play = (hits, rivalHits, idle=false) => {
        const rows = match.rows.map((r,i) => {
            const wrong = r.options.find(o=>o.id!==r.target.id).id;
            const timeout = idle && i>=7;
            return {...r,answer:timeout?null:i<hits?r.target.id:wrong,rival:i<rivalHits?r.target.id:wrong,
                elapsed:timeout?DUEL_MS:1000, delay:1000};
        });
        return scoreMatch({...match,timed:true,rows},{heroMastery:{0:{count:29}}},start+2);
    };
    for (const rivalHits of [0,5,10]) {
        const earned = play(5,rivalHits);
        assert.equal(earned.recap.mastery.unlocked,'黑糖珍珠頭框');
        assert.equal(earned.updates.heroMastery[0].count,30);
        assert.throws(()=>scoreMatch(match,earned.updates,start+2));
    }
    assert.equal(play(4,0).updates.heroMastery[0].count,29);
    const idle = play(7,0,true);
    assert.equal(idle.updates.heroMastery[0].count,29);
    assert.equal(idle.recap.arenaScore,0);
    assert.equal(idle.recap.coins,0);
    assert.equal(play(7,0).recap.coins,25);
});

function timedGame(log, id = 'timed') {
    return {...match, id, timed:true, rows:match.rows.map((r,i) => {
        const wrong = r.options.find(o => o.id !== r.target.id).id;
        const answer = log[i] === '-' ? null : log[i] === 'y' ? r.target.id : wrong;
        return {...r, answer, rival:wrong, elapsed:answer === null ? DUEL_MS : DUEL_MS - 1, delay:1000};
    })};
}

test('rotation keeps five full games including mistakes and timeouts', () => {
    let data = {};
    for (let i=0;i<6;i++) {
        const game = timedGame('yn-yyyynyy','rotation'+i);
        data = scoreMatch(game,data,match.at).updates;
        assert.equal(data.duelRecentGames.length,Math.min(i+1,5));
        assert.deepEqual(data.duelRecentGames[0].words,game.rows.map(r=>r.target.word.toLowerCase()));
    }
});

test('idle games preserve first bonus, match tickets, unlocks, weekly slots and learning history', () => {
    for (const games of [4,14,29,44,99]) {
        const before = wallet({ games, coins:73, tickets:2, corrections:29, correct:149 });
        const idle = scoreMatch(timedGame('yyyyy---nn'), {duelWallet:before}, match.at);
        assert.equal(idle.recap.idleReason,'連續 3 題逾時');
        assert.deepEqual(idle.updates.duelWallet,before);
        assert.equal(idle.recap.correctCount,5);
        assert.equal(Object.values(idle.updates.duelPractice).filter(q=>q.duelCorrect).length,5);
        assert.equal(Object.keys(idle.updates.mistakeStats).length,5);
        assert.deepEqual(idle.recap.unlocked,[]);
        assert.equal(careerStats(idle.updates)[2].games,0);
        const weekly = stats(Object.values(idle.updates.arenaHistory));
        assert.deepEqual([weekly.score,weekly.sessions,weekly.activeDays,weekly.answered],[0,0,0,0]);
        const next = scoreMatch(timedGame('yy--yn--yy','slow'),idle.updates,match.at);
        assert.equal(next.recap.coins,25);
        assert.equal(next.recap.tickets,games === 99 ? 1 : 2); // includes 150 correct
        assert.equal(next.updates.duelWallet.games,games+1);
        assert.equal(next.recap.mastery.count,1);
        assert.ok(next.updates.duelWallet.owned.includes(games===99 ? 12 : games>=29 ? 4 : 1));
    }
});

test('0/10 excludes both draws and losses without using a bonus, weekly slot or mastery', () => {
    for (const log of ['nnnnnnnnnn','n--nn--nnn']) {
        for (const loss of [false,true]) {
            const game = timedGame(log);
            if (loss) game.rows[0].rival = game.rows[0].target.id;
            const {recap,updates} = scoreMatch(game,{},match.at);
            assert.equal(recap.idleReason,'');
            assert.equal(recap.zeroCorrect,true);
            assert.equal(recap.resultScore,loss?100:200);
            assert.equal(recap.coins,0);
            assert.equal(recap.coinDetail,null);
            assert.equal(recap.added,undefined);
            assert.equal(recap.arenaScore,0);
            assert.equal(updates.duelWallet.day,undefined);
            assert.equal(updates.duelWallet.games,1);
            assert.equal(careerStats(updates)[1][loss?'losses':'draws'],1);
            assert.equal(recap.mastery.reason,'答對未滿 5 題');
            assert.equal(Object.keys(updates.mistakeStats).length,10);
            const saved = updates.arenaHistory[game.id];
            assert.equal(getArenaRoundScore(saved),0);
            assert.equal(stats([saved]).duel.count,0);
            const next = scoreMatch(timedGame('ynnnnnnnnn','next'),updates,match.at);
            assert.equal(next.recap.coins,25);
            assert.equal(next.recap.added,undefined);
            assert.equal(next.recap.coinDetail.first,10);
            assert.equal(next.recap.mastery.count,0);
        }
    }
});

test('a ranked 0/10 preserves real outcomes but cannot pay promotion coins or change a previous payout', () => {
    const season = semester(match.at);
    const previous = scoreMatch(timedGame('yyyyynnnnn','good'),{},match.at).updates;
    const data = {...previous,duelStudy:{learned:words.slice(0,20).map(w=>w.word)},
        duelSeasons:{[season.key]:{...seasonStats({},season),score:290,peak:290}}};
    const ranked = {...timedGame('nnnnnnnnnn'),seasonKey:season.key};
    const draw = scoreMatch(ranked,data,match.at);
    assert.equal(draw.recap.ranking.newTier,true);
    assert.equal(draw.updates.duelSeasons[season.key].draws,1);
    assert.equal(draw.recap.coins,0);
    assert.equal(draw.updates.duelWallet.coins,previous.duelWallet.coins);
    assert.deepEqual(draw.updates.duelWallet.day,previous.duelWallet.day);
    assert.equal(draw.recap.added,undefined);
    assert.equal(draw.recap.total,undefined);
    ranked.rows[0].rival=ranked.rows[0].target.id;
    const loss = scoreMatch(ranked,data,match.at);
    assert.equal(loss.updates.duelSeasons[season.key].losses,1);
    assert.equal(loss.recap.coins,0);
    assert.equal(loss.recap.added,undefined);
});

test('receipts distinguish four-hit wins, five-hit losses, bonuses and capped daily payouts', () => {
    const won=scoreMatch(timedGame('yyyynnnnnn'),{},match.at).recap;
    assert.deepEqual([won.arenaScore,won.mastery.reason,won.coins],[300,'答對未滿 5 題',25]);
    const loss=timedGame('yyyyynnnnn');
    for (const row of loss.rows) row.rival=row.target.id;
    const lost=scoreMatch(loss,{},match.at).recap;
    assert.deepEqual([lost.arenaScore,lost.mastery.count,lost.coins],[100,1,15]);
    assert.equal(lost.coinDetail.base,5);
    const perfect=timedGame('yyyyyyyyyy');
    const first=scoreMatch(perfect,{},match.at);
    assert.deepEqual(first.recap.coinDetail,{base:15,first:10,bonus:10,earned:35,capped:false,expired:false,rank:0});
    const w=first.updates.duelWallet;
    for (const earned of [96,100]) {
        const seasonKey=semester(match.at).key;
        const capped=scoreMatch({...perfect,seasonKey},{duelWallet:{...w,day:{...w.day,earned}},
            duelStudy:{learned:words.slice(0,20).map(w=>w.word)},
            duelSeasons:{[seasonKey]:{...blank,score:299,peak:299}}},match.at).recap;
        assert.equal(capped.coinDetail.capped,true);
        assert.equal(capped.coinDetail.first,0);
        assert.equal(capped.coinDetail.rank,100);
        assert.equal(capped.coinDetail.earned,100-earned);
        assert.equal(capped.coins,capped.coinDetail.earned+capped.coinDetail.rank);
    }
    assert.equal(scoreMatch(timedGame('----------'),{},match.at).recap.coinDetail,null);
});

test('verified legacy IDs only, 9→10 across courses, never count duplicate spellings, phrases or missing translations', () => {
    const items = [...words, { ...words[1], id: 'dup', lesson: 2, series: 'advanced', word: ' WORD1  ' },
        { ...words[10], id: 'bad', chinese: '' }, { ...words[11], id: 'p', category: '3. 片語' }];
    const keys = words.slice(0, 9).map(w => 'main:' + w.id);
    const data = { correctWordIds: [...keys, 'advanced:2:dup', 'main:bad', 'main:p', 'main:unknown'], mistakeStats: { id20: { count: 1 } } };
    const before = personalPool(data, items);
    assert.equal(before.pool.length, 9);
    assert.equal(before.unlocked, false);
    data.correctWordIds.push('main:id9');
    assert.equal(personalPool(data, items).unlocked, true);
    assert.equal(pool(0, { duelUnlocked: true }).unlocked, true);
});

test('actual wrong selections enter pool but first timeouts do not, only completed en-ch samples count', () => {
    const battleLog = words.slice(0, 3).map((w, i) => ({ mode: 'en-ch', targetWord: w.word, targetId: w.id,
        targetChinese: w.chinese, targetCategory: w.category, isCorrect: i === 0, selectedAnswer: '回答', isTimeout: i === 2 }));
    const result = { battleLog, completedAtMs: start, completed: true };
    const data = soloPractice({}, result);
    assert.deepEqual(data.soloSamples, [false, false, true]);
    assert.equal(pool(0, data).pool.length, 2);
    assert.equal(pool(0, data).count, 1);
    assert.equal(data.duelPractice['main:id2'].selected, false);
    assert.deepEqual(soloPractice({}, { ...result, completed: false }).soloSamples, []);
    assert.deepEqual(soloPractice({}, { ...result, quizMode: 'listening' }).soloSamples, []);
});

test('2 mistakes, 3 recent, 3 due and 2 older, all options are distinct and owned', () => {
    const practice = Object.fromEntries(words.map((w, i) => ['main:' + w.id, { at: start + i, correct: start + i, wrong: i < 2 ? start + 90 : 0 }]));
    const review = new Set(['word11','word12','word13']);
    const qs = buildDuelQuestions(pool(42, { duelPractice: practice }).pool, rng(),{review});
    assert.equal(new Set(qs.map(q => q.target.id)).size, 10);
    assert.equal(qs.filter(q => Number(q.target.id.slice(2)) >= 22).length, 3);
    assert.equal(qs.filter(q => review.has(q.target.word)).length, 3);
    assert.equal(qs.filter(q => ['id0', 'id1'].includes(q.target.id)).length, 2);
    for (const q of qs) {
        assert.equal(q.options.length, 4);
        for (const a of q.options) {
            assert.ok(words.some(w => w.id === a.id));
            assert.ok(q.options.every(b => a === b || !hasAmbiguousTranslation(a, b)));
        }
    }
});

test('ambiguous translations never fill empty slots, exactly ten works and rematches shuffle', () => {
    assert.equal(questions.length, 10);
    assert.notDeepEqual(questions, buildDuelQuestions(pool(10).pool, createSeededRandom(9)));
    const ambiguous = words.map(w => ({ ...w, chinese: '兒童；小孩' }));
    assert.equal(buildDuelQuestions(pool(10, {}, ambiguous).pool).length, 0);
    assert.equal(buildDuelQuestions(pool(9).pool).length, 9);
});

test('opponent probability uses last five games, first game, loss streak and draw reset, capped', () => {
    const loss = attempt(0, 0, 8, 9), draw = attempt(0, 0, 8, 8);
    const answers = Array.from({ length: 20 }, (_, i) => i % 5 !== 0);
    assert.equal(rivalProbability(), 0.5);
    assert.ok(Math.abs(rivalProbability([], answers) - 0.7) < 1e-9);
    assert.equal(rivalProbability([loss], answers), 0.75);
    assert.ok(Math.abs(rivalProbability([loss, loss]) - 0.7) < 1e-9);
    assert.equal(rivalProbability([draw, loss, loss]), 0.75);
    assert.equal(rivalProbability(Array(5).fill(attempt(0, 0)).concat(loss)), 0.9);
    assert.equal(rivalProbability([], Array(12).fill(false)), 0.1);
    assert.ok(prepareRival(questions, 0, 2, rng()).every(q => q.rival !== q.target.id && q.delay < DUEL_MS));
});

test('daily and weekly limits are independent, 700 + 700 runs keep seven days', () => {
    const daily = stats(rounds(1, 5));
    assert.equal(daily.activeDays, 1);
    assert.equal(daily.score, 11500);
    const history = rounds(7, 100);
    const result = stats(history);
    assert.equal(result.score, 57500);
    assert.equal(result.activeDays, 7);
    assert.equal(result.solo.count, 25);
    assert.equal(result.duel.count, 25);
    assert.equal(result.duel.score, 7500);
    assert.equal(result.countedSessions, 50);
    const summary = publicArenaSummary('student', { arenaHistory: history }, range);
    assert.equal(summary.score, result.score);
    assert.equal(summary.scoringVersion, 4);
    assert.equal(stats([solo(0,0), attempt(0,0,0)]).accuracy, 50);
    assert.equal(stats([attempt(0,0,0),attempt(0,0,0)]).score, 100);
    assert.equal(getArenaRoundScore({ ...attempt(0,0), totalQuestions: 9 }), 0);
});

test('a full week never limits match rewards and has no league totals', () => {
    const previous = [10,10,8,7,7].map((n,i) => attempt(i,0,n));
    const data = { arenaHistory: Object.fromEntries(previous.map(a => [a.id,a])) };
    assert.equal(stats(previous).score, 1000);
    const win = { ...match, rows: match.rows.map(r => ({ ...r, rival: r.options.find(o => o.id !== r.target.id).id })) };
    assert.equal(scoreMatch(win, data, start + 20).recap.added, undefined);
    const full = rounds(5, 5).filter(a => a.mode === 'duel');
    const outcome = scoreMatch(win, { arenaHistory: full, duelWallet: { games: 25, wins: 25 } }, start + 99);
    assert.equal(outcome.recap.added, undefined);
    assert.deepEqual(outcome.updates.heroMastery,{0:{count:1}});
    assert.equal(outcome.updates.duelWallet.wins, 26);
    assert.equal(outcome.recap.total, undefined);
});

test('legacy wallet starts each fighter at zero, keeps appearance and counts across Taipei seasons', () => {
    const before = wallet({hero:1,owned:[0,1,6],seen:[0,1,6],games:78,coins:700,tickets:4,shards:3});
    const first = scoreMatch({...match,seasonKey:semester(match.at).key},
        {heroMastery:null,duelWallet:before},match.at);
    assert.deepEqual(first.updates.heroMastery,{0:{count:1}});
    assert.equal(first.updates.duelWallet.hero,1);
    assert.ok(first.updates.duelWallet.owned.includes(6));
    assert.equal(first.updates.duelWallet.shards,3);
    assert.equal(first.updates.duelWallet.tickets,4);
    assert.equal(first.updates.duelWallet.coins,before.coins+first.recap.coins);
    const nextSeason = Date.parse('2027-02-01T00:00:00+08:00');
    const styles = {count:200,frame:'still',entrance:false};
    const data = {...first.updates,heroMastery:{0:styles,6:{count:4}}};
    const next = scoreMatch({...match,hero:1,id:'spring',at:nextSeason,seasonKey:semester(nextSeason).key},data,nextSeason);
    assert.equal(Object.keys(next.updates.duelSeasons).length,2);
    assert.deepEqual(next.updates.heroMastery,{0:styles,1:{count:1},6:{count:4}});
    const frog = scoreMatch({...match,id:'frog',at:nextSeason},next.updates,nextSeason);
    assert.deepEqual(frog.updates.heroMastery,{0:{...styles,count:201},1:{count:1},6:{count:4}});
});

test('old weekly settlements no longer block matches, invalid or duplicate receipts still fail', () => {
    assert.ok(scoreMatch(match, {}, start + week));
    assert.ok(scoreMatch(match, { weeklyArenaResults: { [start]: {} } }, start + 2));
    assert.throws(() => scoreMatch({ ...match, rows: match.rows.slice(1) }, {}, start + 2));
    const first = scoreMatch(match, {}, start + 2);
    assert.throws(() => scoreMatch(match, first.updates, start + 2));
    assert.equal(Object.keys(first.updates.mistakeStats).length, 0);
    const timeout = scoreMatch({ ...match, rows: match.rows.map(r => ({ ...r, answer: null, timeout: true })) }, {}, start + 2);
    assert.equal(timeout.recap.correctCount, 0);
    assert.equal(Object.keys(timeout.updates.mistakeStats).length, 10);
});

test('wood placement and older settlements use the correct thresholds', () => {
    const tier = (score, activeDays, rank = 2, weekStart = start) => settleArenaTier({
        progress: { currentTier: 'wood' }, participated: true, weekStart, score, activeDays, rank
    }).settlement.tierAfter;
    assert.equal(tier(8000,2),'stone');
    assert.equal(tier(7999,2),'wood');
    assert.equal(tier(8000,1),'wood');
    assert.equal(tier(8000,2,3),'wood');
    assert.equal(tier(8000,2,2,start-week),'wood');
    assert.equal(promotionRequirements(4).stone.score,12000);
    assert.equal(promotionRequirements(4).bronze.days,3);
    assert.equal(promotionRequirements(3).wood.score,12000);
    const bots = buildSharedArenaBots({ groupId: 'trial', weekStart: start, tier: 'wood', count: 7 });
    assert.ok(bots.some(b => getSharedArenaBotEntry(b, start + week).weekly.duel.count > 0));
});

test('shared daily economy, new unlock thresholds and stackable tickets', () => {
    let w = reward({}, 'solo', start, { perfect: true });
    assert.equal(w.coins, 30);
    w = reward(reward(w, 'review', start), 'review', start);
    assert.equal(w.coins, 40);
    for (let i = 1; i <= 180; i++) {
        w = rewardDuel(w, { ...attempt(i,0), arenaScore: 300 }, start);
        if (i === 5) {
            assert.equal(w.tickets,2);
            assert.deepEqual(w.owned,[0,1]);
        }
        if (i === 10) assert.deepEqual(w.owned,[0,1,2]);
        if (i === 15) assert.equal(w.tickets,4);
        if (i === 30) assert.ok([4,5,9].every(id => w.owned.includes(id)));
        if (i === 50) assert.ok(w.owned.includes(10));
        if (i === 99) assert.ok([7,12,18,20].every(id => !w.owned.includes(id)));
        if (i === 100) assert.ok([7,12,18,20].every(id => w.owned.includes(id)));
    }
    assert.equal(w.tickets,26);
    assert.equal(w.owned.length,11);
    assert.equal(w.coins,100);
    assert.equal(reward(w,'solo',start+week).coins,120);
    assert.ok(!w.seen.includes(findOpponent(w)));
});

test('fixed odds apply even to purchased heroes, stale balances and repeated ticket purchases rejected', () => {
    let w = wallet({ coins: 1000, seen: [0,6,8] });
    const action = (kind,id = null) => ({ kind, id, revision: w.revision, week: start });
    const buy = action('buy',6);
    assert.equal(drawPools(w).odds.find(o=>o.id===6).probability,0.2);
    w = purchase(w,buy,start).duelWallet;
    assert.equal(w.coins,700);
    assert.equal(purchase(w,buy,start),null);
    assert.equal(drawPools(w).odds.find(o=>o.id===6).probability,0.2);
    w = purchase(w,action('ticket'),start).duelWallet;
    assert.equal(purchase(w,action('ticket'),start),null);
    w.tickets = 12;
    assert.ok(purchase(w,action('buy',8),start));
    assert.equal(purchase(w,{...action('draw'),week:start-week},start), null);
});

const spend = (w, kind, roll = 0, at = start) => purchase(w,
    { kind, revision: w.revision, week: arenaWeekRange(at).startMs }, at, () => roll);

test('100 equal slices yield the documented exact odds, and actual duplicate prizes grant tier shards', () => {
    const counts = {};
    for (let i = 0; i < 100; i++) {
        const roll = (i + .5) / 100;
        const { prize, duelWallet: next, shards } = spend(wallet({tickets: 2}), 'draw', roll);
        counts[prize] = (counts[prize] || 0) + 1;
        assert.equal(shards,0);
        const result = spend(next,'draw',roll);
        assert.equal(result.prize,prize);
        assert.deepEqual(result.duelWallet.owned,[0,prize]);
        assert.equal(result.duelWallet.shards, ({8:1,6:1,15:1,13:1,17:2,3:2,11:3,14:3,16:5})[prize]);
        assert.equal(result.duelWallet.tickets,0);
        assert.equal(spend(result.duelWallet,'draw'),null);
    }
    assert.deepEqual(counts,{8:24,6:20,15:16,13:12,17:10,3:8,11:6,14:3,16:1});
});

test('five duplicates, shard redemption, week rollover and weighted non-legend guarantee', () => {
    let w = wallet({tickets:5, owned:[0,8,6], shards:2});
    assert.equal(spend(w,'shards'),null);
    for (let i=1; i<=5; i++) {
        const result = spend(w,'draw');
        assert.equal(result.prize,8);
        w = result.duelWallet;
        assert.equal(w.duplicates,i);
    }
    const redeem = {kind:'shards',revision:w.revision,week:start};
    w = purchase(w,redeem,start).duelWallet;
    assert.equal(purchase(w,redeem,start),null);
    assert.equal(w.tickets,1);
    assert.equal(w.shards,2);
    const { guaranteed, odds } = drawPools(w);
    assert.ok(guaranteed);
    assert.deepEqual(odds.map(row=>row.id),[15,13,17,3,11,14]);
    assert.equal(odds[0].probability,16/55);
    assert.ok(Math.abs(odds.reduce((n,o)=>n+o.probability,0)-1)<1e-9);
    const last = spend(w,'draw',.999999,start+week);
    assert.equal(last.prize,14);
    assert.equal(last.duelWallet.duplicates,0);
    assert.equal(last.guaranteed,true);
    assert.equal(spend(wallet({tickets:1,duplicates:4}),'draw').duelWallet.duplicates,0);
});

test('when only legend remains normal odds persist until drawn or earned, then suspend ticket sources', () => {
    const owned = [0, ...drawTable.filter(r=>r.id!==legend).map(r=>r.id)];
    const w = wallet({ owned, seen:owned, duplicates:5, shards:7, tickets:4, coins:900, correct:3992 });
    assert.equal(drawPools(w).onlyLegend,true);
    assert.equal(drawPools(w).guaranteed,false);
    assert.equal(drawPools(w).odds.at(-1).probability,.01);
    assert.equal(spend(w,'draw',.98999).prize,14);
    assert.equal(spend(w,'draw',.99).prize,legend);
    assert.ok(!rewardDuel(w,attempt(1,0,7),start).owned.includes(legend));
    const full = rewardDuel(w,attempt(1,0,8),start);
    assert.ok(full.owned.includes(legend) && full.seen.includes(legend));
    assert.equal(drawPools(full).odds.length,0);
    for (const kind of ['draw','shards','ticket']) assert.equal(spend(full,kind),null);
    assert.equal(rewardDuel({...full,games:14,correct:4049,perfectRun:2},attempt(2,0),start).tickets,4);
    assert.equal(rewardReview({...full,corrections:29},start,true,true).tickets,4);
    assert.equal(full.shards,7);
});

test('a weekly perfect streak resets on misses or a new Taipei week, crossings pay once', () => {
    let w = wallet();
    for (const n of [10,10,9,10,10]) w = rewardDuel(w,attempt(1,0,n),start);
    assert.equal(w.tickets,1);
    for (let i=1; i<=6; i++) {
        w = rewardDuel(w,attempt(i,7),start+week);
        assert.equal(w.tickets,i<3 ? 1 : 2);
    }
    w = rewardDuel({...w,correct:149,games:14,perfectRun:2,runWeek:start+2*week},attempt(1,14),start+2*week);
    assert.equal(w.tickets,5);
    assert.equal(w.correct,159);
});

test('legacy progress, correct reviews, daily streaks and study-only heroes', () => {
    const migrated = playerWallet({duelWallet:{owned:[0,12],tickets:3},arenaHistory:[
        attempt(0,0,8),solo(1,1),{...attempt(2,1),arenaEligible:false}],mistakeStats:{a:{practiceCorrectCount:29}}});
    assert.equal(migrated.correct,8);
    assert.equal(migrated.studyCorrect,18);
    assert.ok(migrated.owned.includes(12));
    assert.equal(migrated.tickets,3);
    let w = rewardReview(migrated,start,false,true);
    assert.equal(w.corrections,29);
    w = rewardReview(w,start,true,true);
    assert.equal(w.tickets,4);
    assert.equal(w.coins,10);
    assert.ok(rewardReview({...w,corrections:499},start,true,false).owned.includes(21));
    for (let i=1; i<30; i++) w = reward({...w, studyCorrect:4999},'solo',start+i*day,{hits:1});
    assert.equal(w.studyDays,30);
    assert.ok([18,19,22].every(id=>w.owned.includes(id)));
    assert.equal(w.correct,8);
    assert.equal(reward(w,'solo',start+32*day).studyDays,1);
    const equip = purchase(w,{kind:'equip',id:22,revision:w.revision,week:start},start);
    assert.equal(equip.duelWallet.hero,22);
});

test('four complete weeks plus current week, first next-day answers only, no promotion metrics', () => {
    const wrong = [{ word: 'word', correct: false }, { word: 'other', correct: false }];
    const state = trialAnswers({}, start, wrong, true);
    const answers = trialAnswers(state, start + day, [
        { word: 'WORD', correct: false }, { word: 'word', correct: true }, { word: 'other', correct: true }
    ]);
    const data = { duelTrial: answers, arenaHistory: [attempt(0,0),attempt(0,1)],
        weeklyArenaResults: { [start]: { scoringVersion: 4, participated: true, tierBefore: 'wood',
            score: 7900, activeDays: 2, rank: 3 } } };
    const report = trialReport([data],start + week * 4);
    assert.equal(report.length,5);
    assert.deepEqual(report.at(-1),{ start, players: 1, returned: 1, tried: 2, correct: 1 });
});

test('both players score at lock time, misses and timeouts earn zero and a later reveal never changes scores', () => {
    assert.equal(DUEL_MS, 10000);
    assert.deepEqual([0,5000,9999].map(ms => duelPoints(true, ms)), [100,80,60]);
    assert.deepEqual([0,5000,9999].map(ms => duelPoints(false, ms)), [0,0,0]);
    const q = match.rows[0];
    const early = scoredRow({ ...q, elapsed: 1000, delay: 9200, rival: q.target.id });
    assert.equal(early.points, 96);
    assert.equal(early.rivalPoints, 63);
    assert.equal(scoredRow({ ...early, delay: 500 }).points, 96);
    assert.equal(scoredRow({ ...early, answer: null, elapsed: DUEL_MS }).points,0);
    assert.throws(() => scoredRow({ ...early, elapsed: DUEL_MS }));
    assert.throws(() => scoredRow({ ...early, elapsed: -1 }));
    assert.throws(() => scoredRow({ ...early, answer: null, elapsed: 9000 }));
});

test('a faster 8/10 beats a slower 9/10, accuracy and achievements still use actual answer counts', () => {
    const rows = match.rows.map((r,i) => {
        const wrong = r.options.find(o=>o.id!==r.target.id).id;
        return { ...r, elapsed:1000, delay:9000, answer:i<8 ? r.target.id : wrong,
            rival:i<9 ? r.target.id : wrong, points:9999 };
    });
    const outcome = scoreMatch({ ...match, rows, timed:true }, {}, start + 2);
    assert.equal(outcome.recap.score,768);
    assert.equal(outcome.recap.rivalScore,576);
    assert.equal(outcome.recap.arenaScore,300);
    assert.equal(outcome.recap.rows[0].points,96);
    assert.equal(outcome.updates.duelWallet.wins,1);
    assert.equal(outcome.updates.duelWallet.nine,0);
    const weekly = stats(Object.values(outcome.updates.arenaHistory));
    assert.equal(weekly.accuracy,80);
    assert.equal(weekly.duel.wins,1);
    assert.equal(weekly.score,300);
    assert.equal(publicArenaSummary('trial',outcome.updates,range).score,300);
    const flipped = rows.map(r=>({...r, answer:r.rival, rival:r.answer, elapsed:r.delay, delay:r.elapsed}));
    const loss = scoreMatch({ ...match, rows:flipped, timed:true }, {}, start + 2);
    assert.equal(loss.recap.arenaScore,100);
    const recent = loss.updates.duelWallet.recent;
    assert.equal(rivalProbability([...recent,...recent]),0.8);
    assert.equal(getArenaRoundScore({ ...outcome.recap, score:1000 }),0);
    assert.equal(getArenaRoundScore({ ...outcome.recap, rivalScore:-500 }),0);
    assert.throws(()=>scoreMatch({ ...match,timed:true },{},start+5));
});

test('old signed trial results and new bonus-only matches share a weekly history', () => {
    const old = { ...attempt(1,0,6,7), score:447, rivalScore:559 };
    const next = { ...attempt(2,0,6,7), bonusOnly:true, score:600, rivalScore:420 };
    assert.equal(getArenaRoundScore(old),100);
    assert.equal(getArenaRoundScore(next),300);
    assert.equal(stats([old,next]).score,400);
    assert.equal(getArenaRoundScore({ ...next, score:359 }),0);
    assert.equal(getArenaRoundScore({ ...next, rivalScore:undefined }),0);
});

test('ties, all zero totals, legacy matches and independent preselected rival delays', () => {
    const rows = match.rows.map(r=>({...r,answer:null,timeout:true,elapsed:DUEL_MS,delay:100,
        rival:r.options.find(o=>o.id!==r.target.id).id}));
    const tied = scoreMatch({ ...match,rows,timed:true },{},start+3);
    assert.equal(tied.recap.score,0);
    assert.equal(tied.recap.rivalScore,0);
    assert.equal(getArenaRoundScore({ ...tied.recap, score:-1 }),0);
    assert.equal(getArenaRoundScore({ ...tied.recap, rivalScore:-1 }),0);
    assert.equal(tied.recap.idleReason,'全場未作答');
    assert.equal(tied.recap.arenaScore,0);
    assert.deepEqual(tied.updates.duelWallet,wallet());
    assert.equal(stats([tied.recap]).duel.draws,0);
    assert.equal(getArenaRoundScore(attempt(0,0,7,8)),100);
    const plan = prepareRival(questions,0.5,2,rng());
    assert.ok(plan.some(q=>q.delay > 7000));
    assert.ok(plan.some(q=>q.delay < 3000));
    assert.ok(plan.every(q=>q.delay > 0 && q.delay < DUEL_MS));
});

test('scene draws cover all backgrounds and avoid the previous preview and previous match', () => {
    const ids = duelScenes.map(s => s.id);
    assert.equal(new Set(ids).size, 3);
    assert.deepEqual([0, 0.5, 0.999].map(value => pickDuelScene(null, null, () => value).id), ids);
    for (const last of ids) {
        const remaining = ids.filter(id => id !== last);
        assert.deepEqual([0,0.999].map(value => pickDuelScene(last, last, () => value).id), remaining);
        assert.equal(pickDuelScene(last, remaining[0]).id, remaining[1]);
        assert.equal(pickDuelScene(last, remaining[1]).id, remaining[0]);
    }
});

const blank = seasonStats({},semester(start));
const ranked = (score, arenaScore, correctCount=10, extra={}) =>
    settleRank({...blank,score,peak:score,...extra},{arenaScore,correctCount},ranks.at(-1));

test('rank gains reveal the exact credited amounts in order, including a fifth win', () => {
    const fifth = ranked(100,300,8,{streak:4}).change;
    assert.equal(fifth.streak,5);
    assert.deepEqual(fifth.gains, [
        {kind:'win',points:20}, {kind:'correct',points:8}, {kind:'streak',points:3}
    ]);
    assert.equal(fifth.delta,31);
    assert.equal(fifth.score,131);
    assert.deepEqual(ranked(100,300,10,{streak:2}).change.gains.map(g => g.kind),
        ['win','correct','perfect','streak']);
    assert.deepEqual(ranked(100,200,0,{streak:4}).change.gains,[{kind:'draw',points:10}]);
    for (const shields of [0,1]) {
        assert.deepEqual(ranked(2500,100,10,{streak:4,shields}).change.gains,[]);
    }
});

test('search uses 25/60/15 percent buckets and reserves the extra wait for long matches', () => {
    const buckets = [0,0,0];
    for (let i=0; i<100; i++) {
        const draws=[i/100,.9999];
        const duration=pairingTime(()=>draws.shift());
        const bucket=[2999,3999,5999].indexOf(duration);
        assert.ok(bucket>=0);
        buckets[bucket]++;
    }
    assert.deepEqual(buckets,[25,60,15]);
});

test('first promotion from gold through legend grants exactly three games, never on re-entry', () => {
    for(const tier of ranks.slice(1)) {
        const threshold=tier.starts[0];
        const promoted=ranked(threshold-1,300);
        assert.equal(promoted.stats.shields,tier.loss<0 ? 3 : 0);
        if (!tier.loss) continue;
        let current=promoted.stats;
        for (let i=2; i>=0; i--) {
            const {stats,change}=settleRank(current,{arenaScore:100,correctCount:10});
            assert.ok(change.blocked);
            assert.equal(stats.score,current.score);
            assert.equal(stats.shields,i);
            assert.equal(stats.losses,3-i);
            assert.equal(stats.streak,0);
            current=stats;
        }
        assert.equal(settleRank(current,{arenaScore:100,correctCount:9}).change.delta,tier.loss);
        assert.equal(ranked(threshold-1,300,10,{peak:threshold}).stats.shields,0);
    }
    assert.equal(ranked(2349,300).stats.shields,0);
    const victory=ranked(2500,300,10,{shields:3});
    assert.equal(victory.change.delta,35);
    assert.equal(victory.stats.shields,2);
    const draw=settleRank(victory.stats,{arenaScore:200,correctCount:8});
    assert.equal(draw.change.delta,18);
    assert.equal(draw.stats.shields,1);
    assert.equal(semester(match.at).key,semester(start).key);
    assert.equal(seasonStats({duelSeasons:{old:draw.stats}},{key:'new'}).shields,0);
});

test('forfeit bypasses protection, finish replaces it once and casual never spends shields', () => {
    const seasonKey=semester(match.at).key;
    const data={duelSeasons:{[seasonKey]:{...blank,score:2000,peak:2000,shields:3}}};
    const action={eventId:match.id,seasonKey,score:2000,shields:3};
    assert.equal(reserveMatch(data,{...action,shields:2},match.at),null);
    const {updates,record}=reserveMatch(data,action,match.at);
    assert.equal(updates.duelSeasons[seasonKey].score,1994);
    assert.equal(updates.duelSeasons[seasonKey].shields,2);
    assert.ok(record.exitRanking.demoted);
    const played={...match,seasonKey,reserved:true,rows:match.rows.map(r=>({...r,answer:r.options.find(o=>o.id!==r.target.id).id,rival:r.target.id}))};
    const outcome=completeMatch(played,{...data,...updates},record,match.at);
    assert.equal(outcome.updates.duelSeasons[seasonKey].score,2000);
    assert.equal(outcome.updates.duelSeasons[seasonKey].shields,2);
    assert.equal(outcome.recap.ranking.blocked,true);
    const casual=reserveMatch(data,{...action,seasonKey:null},match.at);
    assert.equal(casual.updates.duelSeasons,undefined);
    const result=completeMatch({...played,seasonKey:null},{...data,...casual.updates},casual.record,match.at);
    assert.equal(result.updates.duelSeasons,undefined);
});

test('every division advances in order and a loss deducts the entire tier penalty from gold on', () => {
    assert.equal(ranks.length,9);
    assert.equal(new Set(ranks.map(t=>t.hero)).size,9);
    const levels = ranks.flatMap(r=>r.starts);
    assert.equal(levels.length,25);
    for (const [i,points] of levels.entries()) {
        const tier = rankAt(points);
        assert.equal(tier.index, Math.floor(i/3));
        assert.equal(tier.next, levels[i+1] ?? null);
        if (i>0) assert.equal(rankAt(points-1).min,levels[i-1]);
        const loss = [0,0,0,0,-6,-12,-20,-28,-35][tier.index];
        assert.equal(ranked(points,100,0).change.delta,loss);
        assert.equal(ranked(points,100,9).change.delta,loss);
        assert.equal(ranked(points,100,10).change.delta,loss);
    }
    assert.equal(rankAt(1999).label,'銀牌 I');
    assert.equal(rankAt(2000).label,'金牌 III');
    assert.equal(rankAt(ranked(2000,100).stats.score).label,'銀牌 I');
    assert.equal(rankAt(20000).label,'傳奇');
});

test('streaks, perfect answers, small promotions and repeat crossings respect season peak', () => {
    assert.equal(ranked(100,300,9).change.delta,29);
    assert.equal(ranked(100,300,10,{streak:2}).change.delta,38);
    assert.equal(ranked(100,200,8,{streak:8}).stats.streak,0);
    assert.equal(ranked(100,200,8).change.delta,18);
    const minor=ranked(2349,300);
    assert.ok(minor.change.promoted && !minor.change.newTier);
    const regained=ranked(1999,300,10,{peak:2010});
    assert.ok(regained.change.promoted && !regained.change.newTier);
    assert.equal(regained.stats.peak,2034);
    const w=wallet();
    ranks.forEach((_,i)=>rankRewards(w,i,true));
    assert.equal(w.coins,300);
    assert.equal(w.tickets,6);
    assert.equal(w.owned.length,10);
    assert.ok(w.owned.includes(firstRank+8));
    rankRewards(w,4,false);
    assert.equal(w.tickets,6);
    const full=wallet({owned:drawTable.map(r=>r.id)});
    rankRewards(full,4,true);
    assert.equal(full.tickets,0);
});

test('Taipei semester boundaries reset ranked statistics without erasing historic records', () => {
    const at = day => semester(Date.parse(day+'T00:00:00+08:00'));
    assert.equal(at('2027-01-31').key,'2027-01');
    assert.equal(at('2027-01-31').days,1);
    assert.equal(at('2027-02-01').key,'2027-02');
    assert.equal(at('2027-06-30').days,1);
    assert.equal(at('2027-07-01').key,null);
    assert.equal(at('2027-08-31').days,1);
    assert.equal(at('2027-09-01').key,'2027-09');
    const data = {duelSeasons:{'2027-01':{...blank,peak:12345,score:12300}}};
    assert.equal(seasonStats(data,at('2027-02-01')).score,0);
    assert.equal(seasonStats(data,at('2027-01-31')).peak,12345);
});

test('創始挑戰者只認練兵季排位完賽，含全錯落敗，換季永久保留', () => {
    const at = firstRankedDay - 1000;
    const seasonKey = semester(at).key;
    const game = {...timedGame('nnnnnnnnnn'),at,seasonKey,reserved:true};
    game.rows[0].rival = game.rows[0].target.id;
    const {updates,record} = reserveMatch({},{seasonKey,eventId:game.id,score:0},at);
    assert.equal(hasFounderMedal(updates.duelSeasons),false);
    const idle = completeMatch({...game,rows:timedGame('yyyyy---yy').rows},updates,record,at);
    assert.equal(hasFounderMedal(idle.updates.duelSeasons),false);
    assert.equal(hasFounderMedal(scoreMatch({...game,seasonKey:null},{},at).updates.duelSeasons),false);
    assert.equal(completeMatch(game,updates,record,firstRankedDay),null);
    const played = completeMatch(game,updates,record,at).updates;
    assert.equal(played.duelSeasons[seasonKey].losses,1);
    assert.equal(hasFounderMedal(played.duelSeasons),true);
    const spring = {...timedGame('yyyyyyyyyy','spring'),at:firstRankedDay,seasonKey:'2027-02'};
    assert.equal(hasFounderMedal(scoreMatch(spring,{},spring.at).updates.duelSeasons),false);
    assert.equal(hasFounderMedal(scoreMatch(spring,played,spring.at).updates.duelSeasons),true);
});

test('neither mode awards weekly points and only ranked matches advance season and award once', () => {
    const seasonKey = semester(match.at).key;
    const data = {duelStudy:{learned:Array.from({length:100},(_,i)=>'word'+i)},
        duelSeasons:{[seasonKey]:{...blank,score:1999,peak:1999}}};
    const win = { ...match, rows: match.rows.map(r=>({...r,rival:r.options.find(o=>o.id!==r.target.id).id})) };
    const casual=scoreMatch(win,data,match.at);
    assert.equal(casual.recap.ranking,null);
    assert.ok(!casual.updates.duelSeasons);
    const result=scoreMatch({...win,seasonKey},data,match.at);
    assert.equal([result,casual].some(r=>Object.hasOwn(r.recap,"added")),false);
    assert.equal(result.recap.ranking.delta,35);
    assert.equal(result.recap.tickets,2);
    assert.ok(result.recap.unlocked.includes(firstRank+4));
    assert.equal(result.updates.duelSeasons[seasonKey].score,2034);
    assert.equal(data.duelSeasons[seasonKey].score,1999);
    assert.throws(()=>scoreMatch({...win,seasonKey},result.updates,match.at));
    const restored = scoreMatch({...win,seasonKey},{...data,duelSeasons:{[seasonKey]:{...blank,score:1999,peak:2001}}}, match.at);
    assert.equal(restored.recap.tickets,0);
    assert.equal(scoreMatch({...win,seasonKey:'2027-02'},data,match.at).recap.ranking,null);
});

test('ranked AI is progressively faster and more accurate on a common baseline', () => {
    const settings=ranks.map((_,i)=>rankDifficulty(i));
    assert.deepEqual(settings.map(s=>s.chance),[.45,.50,.55,.60,.68,.75,.82,.89,.95]);
    for(const [i,level] of settings.entries()) {
        if(i) {
            assert.ok(level.chance>settings[i-1].chance);
            assert.ok(level.pace<settings[i-1].pace);
        }
        const plan=prepareRival(questions,level.chance,4,rng(),level.pace);
        assert.ok(plan.every(q=>q.delay>0 && q.delay<DUEL_MS));
    }
});

test('throwing games and changing skins cannot alter ranked plans, casual plans adapt', () => {
    const plan = (tier, hits, hero) => planOpponent(questions,tier,hero,
        Array(5).fill({correctCount:hits,arenaScore:hits ? 300 : 100}),[],rng());
    for (const i of ranks.keys()) assert.deepEqual(plan(i,0,0),plan(i,10,4));
    assert.notDeepEqual(plan(null,0,1),plan(null,10,1));
});

test('career stats split ranked, casual and legacy matches without counting forfeits as questions', () => {
    const seasonKey=semester(match.at).key;
    const win = { ...match, rows: match.rows.map(r=>({...r,rival:r.options.find(o=>o.id!==r.target.id).id})) };
    const first = scoreMatch({...win,seasonKey},{},match.at).updates;
    const second = scoreMatch({...win,id:'other'},first,match.at).updates;
    const data = {...first,...second,duelCasualForfeits:1};
    assert.equal(data.arenaHistory[match.id].ranked,true);
    assert.equal(data.arenaHistory.other.ranked,false);
    const [ranked,casual,all] = careerStats(data);
    assert.equal(ranked.wins,1);
    assert.equal(casual.winRate,.5);
    assert.equal(all.accuracy,1);
    assert.equal(all.games,3);
    assert.equal(all.questions,20);
    assert.equal(all.forfeits,1);
    for (const row of Object.values(data.arenaHistory)) delete row.ranked;
    assert.deepEqual(careerStats(data),[ranked,casual,all]);
    assert.equal(careerStats({})[2].accuracy,null);
    const onlyExit=careerStats({duelSeasons:{[seasonKey]:{...blank,losses:1,forfeits:1}}})[2];
    assert.equal(onlyExit.winRate,0);
    assert.equal(onlyExit.accuracy,null);
});

test('abandoned games record one loss, break the streak and grant no weekly or learning rewards', () => {
    const seasonKey=semester(match.at).key;
    const data={duelSeasons:{[seasonKey]:{...blank,score:2500,peak:2500,streak:2}}};
    const action={eventId:match.id,seasonKey,score:2500};
    const {updates,record}=reserveMatch(data,action,match.at);
    assert.deepEqual(Object.keys(updates).sort(),['duelSeasons','duelStartId']);
    const now={...data,...updates};
    const s=now.duelSeasons[seasonKey];
    assert.deepEqual([s.score,s.peak,s.streak,s.losses,s.forfeits],[2494,2500,0,1,1]);
    assert.equal(reserveMatch(now,action,match.at),null);
    const played={...match,seasonKey,reserved:true};
    assert.equal(completeMatch(played,now,null,match.at),null);
    assert.equal(completeMatch(played,{...now,duelStartId:'other'},record,match.at),null);
    assert.equal(completeMatch({...played,seasonKey:null},now,record,match.at),null);
    const won=completeMatch({...played,rows:played.rows.map(r=>({...r,rival:r.options.find(o=>o.id!==r.target.id).id}))},now,record,match.at);
    assert.equal(won.recap.ranking.delta,38);
    assert.equal(won.updates.duelSeasons[seasonKey].score,2538);
    assert.equal(won.updates.duelSeasons[seasonKey].losses,0);
    assert.equal(won.updates.duelStartId,null);
    const lost=completeMatch({...played,rows:played.rows.map(r=>({...r,answer:null,rival:r.target.id}))},now,record,match.at);
    assert.equal(lost.updates.duelSeasons[seasonKey].score,2494);
    assert.equal(lost.updates.duelSeasons[seasonKey].losses,0);
});

test('idle ranked result only takes the exit penalty, no games, tier unlock or promotion', () => {
    const seasonKey = semester(match.at).key;
    for (const score of [295,2500]) {
        const prior = {...blank,score,peak:score,shields:2,streak:2};
        const data = {duelSeasons:{[seasonKey]:prior}};
        const {updates,record} = reserveMatch(data,{eventId:'timed',seasonKey,score,shields:2},match.at);
        const result = completeMatch({...timedGame('yyyyy---yy'),seasonKey,reserved:true},{...data,...updates},record,match.at);
        assert.deepEqual(result.updates.duelWallet,wallet());
        assert.deepEqual(result.updates.duelSeasons[seasonKey],{...prior,score:score===295?295:2494,shields:1,streak:0});
        assert.equal(careerStats(result.updates)[2].games,0);
        assert.equal(result.recap.ranking.blocked,false);
        assert.equal(result.updates.duelStartId,null);
    }
});

test('casual forfeits never change rank and completed games remove the provisional forfeit', () => {
    const {updates,record}=reserveMatch({}, {eventId:match.id,seasonKey:null},match.at);
    assert.equal(updates.duelCasualForfeits,1);
    assert.equal(updates.duelSeasons,undefined);
    const result=completeMatch({...match,reserved:true,seasonKey:null},updates,record,match.at);
    assert.equal(result.updates.duelCasualForfeits,0);
    assert.equal(result.recap.ranking,null);
});

test('season leaderboard ties share a place and current player replaces stale public score', () => {
    const players=[{userId:'me',score:90},{userId:'a',score:55},{userId:'b',score:73},{userId:'c',score:10}];
    const order=standings(players,'me',{...blank,score:55,wins:1});
    assert.deepEqual(order.map(r=>r.place),[1,2,2,4]);
    assert.equal(order.find(r=>r.mine).score,55);
    assert.equal(standings(players,'me',blank).length,3);
});
