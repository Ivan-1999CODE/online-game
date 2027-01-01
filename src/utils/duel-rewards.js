import { ARENA_DAY_MS, arenaDateKey, arenaWeekRange, isDuelWeek } from './arena-scoring.js';
import { ranks } from './duel-ranks.js';
import { changeCosmetic } from './duel-shop.js';
import {studyProgress} from './adventure.js';
import { seasonHeroes, starHero, starName } from './duel-season.js';

export const DAILY_COINS = 100;

const originals = ['奶蛙','香蕉貓','刀盾狗','牛來','奶蛋','邪惡小貓','老吳','雞你太美','黑豬肉',
    '咕咕嘎嘎','菲比啾比','木棍人','奶鼠','大肥魚','耄耋','蛤貓','oiioi','奶粉',
    '書寶鴞','焰尾狐','滿分兔','補丁熊','星冠龍'];
export const firstRank = originals.length;
export const heroes = [...originals,...ranks.map(rank=>rank.hero)];
for (const h of seasonHeroes) heroes[h.id]=h.name;
heroes[starHero]=starName;
export const firstSecret = 18;
export const prices = { 8: 200, 6: 300, 15: 450, 13: 600, 17: 800 };
export const shop = [8, 6, 15, 13, 17];
export const legend = 16;
export const pityLimit = 5;
export const shardCost = 5;
export const rarities = ['普通', '稀有', '菁英', '史詩', '傳說'];
const shardValues = [1, 1, 2, 3, 5];
export const drawTable = [
    [8,24,0], [6,20,0], [15,16,1], [13,12,1], [17,10,2],
    [3,8,2], [11,6,3], [14,3,3], [legend,1,4]
].map(([id, weight, tier]) => ({ id, weight, tier, shards: shardValues[tier] }));
export const achievements = {
    1: ['games', 5, '完賽'], 4: ['games', 30, '完賽'], 12: ['games', 100, '完賽'],
    2: ['wins', 10, '獲勝'], 5: ['wins', 30, '獲勝'], 7: ['wins', 100, '獲勝'],
    9: ['nine', 30, '答對至少 9 題'], 10: ['perfect', 50, '全對'],
    [legend]: ['correct', 4000, '對戰答對', '題'],
    18: ['studyCorrect', 1000, '累積答對', '題'], 19: ['studyDays', 30, '連續學習', '天'],
    20: ['perfect', 100, '全對'], 21: ['corrections', 500, '訂正', '題'],
    22: ['studyCorrect', 5000, '累積答對', '題']
};
export function wallet(state) {
    return { coins: 0, tickets: 0, hero: 0, games: 0, wins: 0, nine: 0, perfect: 0,
        shards: 0, duplicates: 0, correct: 0, corrections: 0, perfectRun: 0, studyCorrect: 0, studyDays: 0,
        owned: [0], seen: [0], recent: [], encounters: [], revision: 0, ...state };
}
const add = (list, id) => list.includes(id) ? list : [...list, id];
const pick = (list, random) => list[Math.floor(random() * list.length)];

function unlock(w) {
    for (const [id, [field, required]] of Object.entries(achievements)) {
        if (w[field] >= required) w.owned = add(w.owned, Number(id));
    }
    w.seen = [...new Set([...w.seen, ...w.owned])];
    return w;
}

function study(w, at, hits, qualifies = true) {
    const date = arenaDateKey(at);
    w.studyCorrect += hits;
    if (!qualifies) return;
    if (!w.studyDate || date > w.studyDate) {
        w.studyDays = w.studyDate === arenaDateKey(at - ARENA_DAY_MS) ? w.studyDays + 1 : 1;
        w.studyDate = date;
    }
}

// A valid correction can complete a study day without paying another match bonus.
export function stampWallet(data, at, engagement) {
    const w = playerWallet({...data,engagement},at);
    study(w, at, 0);
    if (engagement?.adventure?.bestStreak >= 30) w.owned = add(w.owned, 19);
    return unlock(w);
}

// Reconstruct available learning history once for pre-shard wallets. Keep old
// heroes and tickets, without paying past milestones again on every login.
export function playerWallet(data, now=Date.now()) {
    const w = wallet(data.duelWallet);
    const stars=studyProgress(data.engagement?.adventure,now).stars;
    if (stars>=12) {
        w.owned=add(w.owned,starHero);
        w.seen=add(w.seen,starHero);
    }
    if (data.duelWallet?.correct != null) return w;
    const history = Object.values(data.arenaHistory || {}).filter(a => !a.friend && a.completed && a.arenaEligible !== false
        && a.totalQuestions === a.plannedQuestions && Number.isInteger(a.correctCount) && isDuelWeek(Date.parse(a.timestamp)))
        .sort((a,b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
    for (const a of history) {
        study(w, Date.parse(a.timestamp), a.correctCount);
        if (w.studyDays === 30) unlock(w);
        if (a.mode === 'duel') w.correct += a.correctCount;
    }
    w.corrections = Object.values(data.mistakeStats || {}).reduce((sum, row) => sum + (Number(row?.practiceCorrectCount) || 0), 0);
    return unlock(w);
}

export function findOpponent(w, random = Math.random) {
    const all = heroes.slice(0, firstSecret).map((_, id) => id);
    const fresh = all.filter(id => !w.seen.includes(id));
    const unique = all.filter(id => !w.encounters.includes(id) && id !== w.hero);
    return pick(fresh.length ? fresh : unique.length ? unique : all.filter(id => id !== w.hero), random);
}

export function drawPools(w) {
    const missing = drawTable.filter(row => !w.owned.includes(row.id));
    const eligible = missing.filter(row => row.id !== legend);
    const guaranteed = eligible.length > 0 && w.duplicates >= pityLimit;
    const pool = !missing.length ? [] : guaranteed ? eligible : drawTable;
    const total = pool.reduce((n, row) => n + row.weight, 0);
    return { covered: !missing.length, guaranteed, onlyLegend: !!missing.length && !eligible.length,
        odds: pool.map(row => ({ ...row, probability: row.weight / total })), total };
}

// The receipt uses the same amounts as the wallet, before the daily limit.
export function coinPlan(state, kind, at, {points = 0, perfect = false} = {}) {
    const date = arenaDateKey(at);
    const day = state?.day?.date === date ? state.day : {};
    const review = kind === 'review';
    const base = kind === 'duel' ? points / 20 : 10;
    const first = !review && !day.played ? 10 : 0;
    const bonus = !review && perfect ? 10 : 0;
    const total = base + first + bonus;
    const expired = state?.day?.date > date;
    const earned = expired || (review && day.review) ? 0 : Math.min(DAILY_COINS - (day.earned || 0), total);
    return {base, first, bonus, earned, expired, capped:!expired && !review && earned < total};
}

// Award inside the same transaction as the completed run or answer.
export function reward(state, kind, at, { points = 0, perfect = false, hits = 0, qualifies = true } = {}) {
    const w = wallet(state);
    if (kind !== 'review') {
        study(w, at, hits, qualifies);
        // Record a played 0/10 without spending today's first-game bonus.
        if (kind === 'duel' && hits === 0) return { ...w, revision: w.revision + 1 };
        // Duel achievements are awarded together after updating the match counters.
        if (kind === 'solo') unlock(w);
    }
    const date = arenaDateKey(at);
    const day = w.day?.date === date ? { ...w.day } : { date, earned: 0 };
    if (w.day?.date > date || (kind === 'review' && day.review)) {
        if (kind !== 'review') w.revision++;
        return w;
    }
    const {earned} = coinPlan(w, kind, at, {points, perfect});
    day.earned += earned;
    day[kind === 'review' ? 'review' : 'played'] = true;
    return { ...w, coins: w.coins + earned, day, revision: w.revision + 1 };
}

export function rewardDuel(state, attempt, at) {
    if (attempt.arenaEligible === false) return wallet(state);
    const { arenaScore, correctCount, rivalCorrect, opponent, rematch } = attempt;
    const perfect = correctCount === (attempt.totalQuestions ?? 10);
    const w = reward(state, 'duel', at, { points: arenaScore, perfect, hits: correctCount, qualifies: correctCount >= 5 });
    const week = arenaWeekRange(at).startMs;
    w.games++;
    w.correct += correctCount;
    if (arenaScore === 300) w.wins++;
    if (correctCount >= 9) w.nine++;
    if (perfect) w.perfect++;
    w.seen = add(w.seen, opponent);
    if (!rematch) w.encounters = [...w.encounters, opponent].slice(-3);
    w.recent = [{ correctCount, rivalCorrect, arenaScore, ...(attempt.live?{totalQuestions:attempt.totalQuestions}:{}) }, ...w.recent].slice(0, 5);
    unlock(w);
    w.perfectRun = perfect ? (w.runWeek === week ? w.perfectRun : 0) + 1 : 0;
    w.runWeek = week;
    if (!drawPools(w).covered) {
        if (w.games === 5 || w.games % 15 === 0) w.tickets++;
        if (w.correct % 150 < correctCount) w.tickets++;
        if (w.perfectRun >= 3 && w.perfectWeek !== week) {
            w.tickets++;
            w.perfectWeek = week;
        }
    }
    return w;
}

export function rewardReview(state, at, corrected, finished) {
    const w = finished ? reward(state, 'review', at) : wallet(state);
    if (!corrected) return w;
    w.corrections++;
    if (w.corrections % 30 === 0 && !drawPools(w).covered) w.tickets++;
    w.revision = (state?.revision || 0) + 1;
    return unlock(w);
}

// The season peak gates one-time bonuses. Companions stay in the permanent album.
export function rankRewards(w, tier, newTier, allowCoins = true) {
    for (let i = 0; i <= tier; i++) {
        w.owned = add(w.owned, firstRank + i);
        w.seen = add(w.seen, firstRank + i);
    }
    if (!newTier) return;
    if (allowCoins) w.coins += ranks[tier].coins || 0;
    if (!drawPools(w).covered) w.tickets += ranks[tier].tickets || 0;
}

export function purchase(state, action, at, random = Math.random) {
    const w = wallet(state);
    const { odds, total, covered, guaranteed, onlyLegend } = drawPools(w);
    const week = arenaWeekRange(at).startMs;
    const { kind, id, revision } = action;
    if (revision !== w.revision || action.week !== week) return null;
    let prize = null, shards = 0;
    if (kind === 'buyCosmetic' || kind === 'wearCosmetic') {
        if (!changeCosmetic(w,action)) return null;
    } else if (kind === 'equip' && w.owned.includes(id)) {
        w.hero = id;
    } else if (kind === 'draw' && w.tickets > 0 && !covered) {
        let roll = random() * total;
        const row = odds.find(r => (roll -= r.weight) < 0);
        prize = row.id;
        w.tickets--;
        if (w.owned.includes(prize)) {
            shards = row.shards;
            w.shards += shards;
            if (!onlyLegend) w.duplicates++;
        } else {
            w.duplicates = 0;
            w.owned = add(w.owned, prize);
            w.seen = add(w.seen, prize);
        }
    } else if (!covered && kind === 'shards' && w.shards >= shardCost) {
        w.shards -= shardCost;
        w.tickets++;
    } else if (!covered && kind === 'ticket' && w.ticketWeek !== week && w.coins >= 300) {
        w.coins -= 300;
        w.ticketWeek = week;
        w.tickets++;
    } else if (!covered && kind === 'buy' && shop.includes(id) && w.seen.includes(id)
        && !w.owned.includes(id) && w.coins >= prices[id]) {
        w.coins -= prices[id];
        w.owned = add(w.owned, id);
    } else return null;
    w.revision++;
    return { duelWallet: w, prize, shards, guaranteed: kind === 'draw' && guaranteed };
}
