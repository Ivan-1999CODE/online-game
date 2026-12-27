import { arenaDateKey, ARENA_DAY_MS } from './arena-scoring.js';

// Each row lists the exact start of III, II and I. Legend has no ceiling.
export const ranks = [
    { name:'木牌', hero:'泡湯水豚', starts:[0,100,200], loss:0, color:'#f3bc83', bonus:'首場排位解鎖' },
    { name:'石牌', hero:'蛤？土撥鼠', starts:[300,450,600], loss:0, color:'#d6d6e4', coins:100 },
    { name:'銅牌', hero:'破音羊', starts:[800,1000,1250], loss:0, color:'#ffa47a', tickets:1 },
    { name:'銀牌', hero:'踩點喵', starts:[1500,1800,2150], loss:0, color:'#b1e3ff', coins:200 },
    { name:'金牌', hero:'肌肉鴨', starts:[2500,3000,3500], loss:-6, color:'#ffda64', tickets:2 },
    { name:'白金', hero:'吐司升天', starts:[4000,4650,5300], loss:-12, color:'#79ffde', bonus:'極光外框' },
    { name:'鑽石', hero:'氣噗河豚', starts:[6000,6800,7650], loss:-20, color:'#80cbff', tickets:3 },
    { name:'大師', hero:'咕咕法師', starts:[8500,9600,10800], loss:-28, color:'#dbadff', bonus:'單字大師稱號' },
    { name:'傳奇', hero:'金湯匙蝦王', starts:[12000], loss:-35, color:'#ff9967', bonus:'賽季限定角色' }
];
const divisions = ranks.flatMap((rank, index) => rank.starts.map((min, step) => ({
    ...rank, index, min, label: rank.name + (rank.starts.length > 1 ? ' ' + ['III','II','I'][step] : '')
})));

export function rankAt(score) {
    const i = divisions.findIndex(d => d.min > score);
    const n = i < 0 ? divisions.length - 1 : Math.max(0, i - 1);
    return { ...divisions[n], next: divisions[n + 1]?.min ?? null };
}

export function semester(at) {
    const [year, month] = arenaDateKey(at).split('-').map(Number);
    const summer = month === 7 || month === 8;
    const spring = month >= 2 && month <= 6;
    const startYear = month === 1 ? year - 1 : year;
    const end = Date.UTC(summer || spring ? year : startYear + 1, summer ? 8 : spring ? 6 : 1, 1) - 8 * 3600000;
    const key = summer ? null : startYear + (spring ? '-02' : '-09');
    return { key, title: summer ? '季前賽' : startYear + (spring ? ' 春季' : ' 秋季'),
        days: Math.ceil((end - at) / ARENA_DAY_MS), end };
}

export function seasonStats(data, season) {
    return data.duelSeasons?.[season.key] ?? {
        title: season.title, score:0, peak:0, wins:0, losses:0, draws:0, correct:0, streak:0, best:0, shields:0
    };
}

export const shieldCount = 3;

export function settleRank(previous, { arenaScore, correctCount, forfeit = false, idleReason }) {
    const from = rankAt(previous.score);
    // Idle matches take the exit penalty without adding a game or any answers.
    const idle = Boolean(idleReason);
    const win = !idle && arenaScore === 300;
    const loss = idle || arenaScore === 100;
    const streak = win ? previous.streak + 1 : 0;
    // Keep the receipt in reveal order and award exactly the entries shown.
    const gains = [];
    if (!loss) {
        gains.push(win ? { kind:'win', points:20 } : { kind:'draw', points:10 });
        if (correctCount) gains.push({ kind:'correct', points:correctCount });
        if (correctCount === 10) gains.push({ kind:'perfect', points:5 });
        if (streak >= 3) gains.push({ kind:'streak', points:3 });
    }
    const shieldBefore = previous.shields ?? 0;
    const blocked = loss && !forfeit && !idle && shieldBefore > 0 && from.loss < 0;
    const delta = loss ? (blocked ? 0 : from.loss) : gains.reduce((sum, gain) => sum + gain.points, 0);
    const score = previous.score + delta;
    const to = rankAt(score);
    const newTier = to.index > rankAt(previous.peak).index;
    const shields = newTier && to.loss < 0 ? shieldCount : Math.max(0,shieldBefore - 1);
    const stats = { ...previous, score, peak: Math.max(score,previous.peak), streak, shields,
        best: Math.max(previous.best,streak), correct: previous.correct + (idle ? 0 : correctCount),
        wins: previous.wins + Number(win), losses: previous.losses + Number(loss && !idle),
        draws: previous.draws + Number(!win && !loss) };
    return { stats, change: { before:previous.score, score, delta, streak, gains,
        promoted: to.min > from.min, demoted: to.min < from.min, newTier,
        shieldBefore, shields, blocked, forfeit } };
}

// A given tier always uses the same odds and timing distribution.
const rankedAccuracy = [.45, .50, .55, .60, .68, .75, .82, .89, .95];
export function rankDifficulty(index) {
    return { chance: rankedAccuracy[index], pace: (112 - index * 5) / 100 };
}

// Ranked totals include forfeits. The shared history contains only completed
// games, including older results saved before the mode flag was introduced.
export function careerStats(data) {
    const empty = () => ({ wins:0, draws:0, losses:0, correct:0, forfeits:0 });
    const ranked = empty();
    for (const season of Object.values(data.duelSeasons || {})) {
        for (const key of Object.keys(ranked)) ranked[key] += season[key] || 0;
    }
    const finished = empty();
    const casual = empty();
    for (const row of Object.values(data.arenaHistory || {})) {
        const score = row.resultScore ?? row.arenaScore;
        if (row.mode !== 'duel' || row.friend || !row.completed || (row.arenaEligible === false && !row.zeroCorrect) ||
            row.totalQuestions !== 10 || ![100,200,300].includes(score)) continue;
        const result = score === 300 ? 'wins' : score === 200 ? 'draws' : 'losses';
        finished[result]++;
        finished.correct += row.correctCount;
        if (row.ranked === false) {
            casual[result]++;
            casual.correct += row.correctCount;
        }
    }
    // A trial profile can have seeded rank totals without the underlying matches.
    for (const key of ['wins','draws','losses','correct']) {
        const completed = ranked[key] - (key === 'losses' ? ranked.forfeits : 0);
        casual[key] = Math.max(casual[key], finished[key] - completed);
    }
    casual.forfeits = data.duelCasualForfeits || 0;
    casual.losses += casual.forfeits;
    const all = empty();
    for (const key of Object.keys(all)) all[key] = ranked[key] + casual[key];
    return [ranked,casual,all].map(row => {
        const games = row.wins + row.draws + row.losses;
        const questions = (games - row.forfeits) * 10;
        return { ...row, games, questions, winRate:games ? row.wins / games : null,
            accuracy:questions ? row.correct / questions : null };
    });
}

// Same score, same place. Use only the season's public scores, never weekly points.
export function standings(entries, uid, stats) {
    const rows = entries.filter(row => row.userId !== uid && Number.isFinite(row.score));
    if (stats.wins + stats.draws + stats.losses) rows.push({ userId:uid, score:stats.score });
    rows.sort((a,b) => b.score - a.score);
    let place = 0;
    return rows.map(({userId,score,maskedName},i) => {
        if (!i || score !== rows[i-1].score) place = i + 1;
        return { place, score, mine:userId === uid, name:userId === uid ? '我' : maskedName };
    });
}
