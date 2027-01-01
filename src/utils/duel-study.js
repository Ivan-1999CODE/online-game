import { arenaDateKey } from './arena-scoring.js';
import { normaliseEnglish } from '../constants/quizOptionRules.js';
import { logItem, wordKey } from './duel-questions.js';
import { DAILY_COINS } from './duel-rewards.js';

export const studyGoals = [
    { words:5, coins:10 }, { words:15, coins:20 },
    { words:30, coins:30 }, { words:60, coins:50 }
];

// The four milestones only limit coins. Lifetime rank progress uses distinct
// spellings, including verified legacy answers without a trustworthy date.
export function studyWords(study) {
    return new Set([...(study?.learned || []), ...(study?.undated || []),
        ...Object.values(study?.waiting || {}).flat()]);
}

export function studyProgress(study) {
    return {words:studyWords(study).size, review:study?.learned?.length || 0};
}

export function reviewWords(study, at) {
    const today = arenaDateKey(at);
    return new Set(Object.entries(study?.waiting || {}).filter(([date])=>date < today).flatMap(([,words])=>words));
}

// Only one date is needed per pending spelling. Store the words as values,
// never as field paths. A late upload from a different day works in either order.
export function studyUpdate(previous, answers, completedAt) {
    const learned = new Set(previous?.learned);
    const pending = new Map();
    for (const [date,words] of Object.entries(previous?.waiting || {}))
        for (const word of words) pending.set(word,date);
    let changed = false;
    for (const {word,answeredAt} of answers) {
        const key = normaliseEnglish(word);
        if (!key || learned.has(key)) continue;
        const date = arenaDateKey(Number.isFinite(answeredAt) && answeredAt>0 && answeredAt<=completedAt
            ? answeredAt : completedAt);
        if (pending.get(key)===date) continue;
        changed = true;
        if (pending.has(key)) {
            pending.delete(key);
            learned.add(key);
        } else pending.set(key,date);
    }
    if (!changed) return {};
    const waiting = {};
    for (const [word,date] of pending) (waiting[date] ??= []).push(word);
    const duelStudy = {...previous,waiting,learned:[...learned]};
    if (previous?.undated) duelStudy.undated = previous.undated.filter(w=>!pending.has(w) && !learned.has(w));
    return {duelStudy};
}

// The old tracker discarded waiting words at 60. Rebuild only missing entries
// from completed, dated attempts. Never turn legacy IDs into invented dates.
export function recoverStudy(data, pool, now) {
    const previous = data.duelStudy;
    if (previous?.recovered) return previous;
    const recorded = studyWords(previous);
    const answers = [];
    for (const row of Object.values(data.arenaHistory || {})) {
        const answeredAt = Date.parse(row.timestamp);
        if (!row.completed || row.friend || row.arenaEligible === false || !Number.isFinite(answeredAt)
            || answeredAt>now || row.totalQuestions !== row.plannedQuestions || !Array.isArray(row.learnedWords)) continue;
        for (const word of row.learnedWords) {
            if (!recorded.has(normaliseEnglish(word))) answers.push({word,answeredAt});
        }
    }
    const study = studyUpdate(previous,answers,now).duelStudy || previous;
    const known = studyWords(study);
    const undated = new Set(study?.undated);
    for (const row of pool) {
        const word = normaliseEnglish(row.target.word);
        if (row.correct && !known.has(word)) undated.add(word);
    }
    return {...study, recovered:true, undated:[...undated]};
}

export function soloWords(result) {
    return (result.battleLog || []).filter(r=>r.isCorrect && !r.isTimeout && r.selectedAnswer && wordKey(logItem(r)))
        .map(r=>({word:r.targetWord,answeredAt:r.answeredAt}));
}

export function soloStudy(previous,result) {
    return studyUpdate(previous,soloWords(result),result.completedAtMs);
}

export function studyStatus(study,w,at) {
    const date = arenaDateKey(at);
    const earned = w.day?.date===date ? w.day.earned : 0;
    const room = w.day?.date>date ? 0 : Math.max(0,DAILY_COINS-earned);
    const count = study?.learned?.length || 0;
    const goals = studyGoals.map(goal=>{
        const claimed = !!study?.claimed?.includes(goal.words);
        const ready = !claimed && count>=goal.words;
        return {...goal,claimed,ready,canClaim:ready && room>=goal.coins};
    });
    return {date,earned,room,count,goals};
}

// Pay the full amount or leave the goal available. Claiming is not a game and
// must not use up the day's first-play or correction bonus.
export function claimStudy(study,w,action,at) {
    const {date,earned,goals} = studyStatus(study,w,at);
    const goal = goals.find(g=>g.words===action.id);
    if (!goal?.canClaim || action.revision!==w.revision || action.date!==date) return null;
    const day = w.day?.date===date ? {...w.day} : {date};
    day.earned = earned+goal.coins;
    return {duelStudy:{...study,claimed:[...(study.claimed || []),goal.words]},
        duelWallet:{...w,coins:w.coins+goal.coins,day,revision:w.revision+1}};
}
