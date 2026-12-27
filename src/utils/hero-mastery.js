// Mastery follows the selected fighter across seasons. Never infer it from wallet totals.
import { masteryThemes } from './mastery-themes.js';
import { hasTimeoutStreak } from './duel-scoring.js';
const validHero = hero=>Number.isInteger(hero) && hero>=0 && hero<masteryThemes.length;

export function masteryView(record, hero=0) {
    if (!validHero(hero)) throw Error('找不到這個角色。');
    const {rewards} = masteryThemes[hero];
    const count = record?.count || 0;
    const tier = rewards.filter(r => count >= r.at).length;
    const frame = tier < 3 || record.frame === 'off' ? 'off'
        : tier >= 5 && record.frame !== 'still' ? 'orbit' : 'still';
    const next = rewards[tier] || null;
    const previous = rewards[tier - 1];
    const start = previous?.at || 0;
    return {hero, count, tier, frame, entrance:tier >= 4 && record.entrance !== false,
        level:previous?.level || '見習', next, remaining:next ? next.at - count : 0,
        progress:next ? (count - start) / (next.at - start) : 1};
}

export function battleStyle(records,hero,rematch) {
    const {frame,entrance} = masteryView(records?.[hero],hero);
    return {hero,frame,entrance:entrance && !rematch};
}

export function styleHero(records, hero, option, value) {
    const record = records?.[hero];
    const {tier} = masteryView(record,hero);
    const allowed = (option === 'frame' && tier >= 3 &&
        (['off','still'].includes(value) || (value === 'orbit' && tier >= 5)))
        || (option === 'entrance' && tier >= 4 && typeof value === 'boolean');
    if (!allowed) throw Error('尚未取得這個精通獎勵。');
    return {...records, [hero]:{...record, [option]:value}};
}

export const styleFrog = (records,option,value)=>styleHero(records,0,option,value);

// Only call from a match's original completion transaction, never from review.
export function settleMastery(records = {}, owned, hero, rows, mode) {
    records ??= {}; // Some pre-mastery profiles explicitly store null.
    const live = mode === 'combat';
    if (!validHero(hero) || !Array.isArray(rows) || (!live && (mode !== 'classic' || rows.length !== 10)))
        throw Error('精通紀錄不完整。');
    const choiceKey = live ? 'id' : 'answer';
    let hits = 0, answered = 0;
    for (const row of rows) {
        const choice = row[choiceKey];
        if (choice == null) continue;
        answered++;
        if (choice === row.target.id) hits++;
    }
    // Participation is independent of ownership, accuracy and response speed.
    const idleReason = !answered ? '全場未作答' : hasTimeoutStreak(rows,choiceKey) ? '連續 3 題逾時' : '';
    const reason = idleReason || (!owned.includes(hero) ? '試用角色不累積精通'
        : hits < 5 ? '答對未滿 5 題'
        : live && hits * 2 < rows.length ? '正確率未達 50%' : '');
    const before = records[hero] || {};
    const count = (before.count || 0) + (reason ? 0 : 1);
    const unlocked = !reason ? masteryThemes[hero].rewards.find(r => r.at === count)?.name : null;
    const mastery = {hero, count, reason, unlocked:unlocked || null};
    const heroMastery = reason ? records : {...records, [hero]:{...before, count}};
    return {heroMastery, mastery, idleReason};
}
