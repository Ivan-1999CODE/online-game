import { arenaDateKey, ARENA_DAY_MS } from './arena-scoring.js';

// Each row lists the exact start of III, II and I. Legend has no ceiling.
export const ranks = [
    { name:'木牌', hero:'泡湯水豚', starts:[0,100,200], words:10, review:0, loss:0, color:'#f3bc83', bonus:'首場排位解鎖' },
    { name:'石牌', hero:'蛤？土撥鼠', starts:[300,450,600], words:20, review:0, loss:0, color:'#d6d6e4', coins:100 },
    { name:'銅牌', hero:'破音羊', starts:[700,850,1000], words:40, review:10, loss:0, color:'#ffa47a', tickets:1 },
    { name:'銀牌', hero:'踩點喵', starts:[1200,1450,1750], words:70, review:20, loss:0, color:'#b1e3ff', coins:200 },
    { name:'金牌', hero:'肌肉鴨', starts:[2000,2350,2650], words:100, review:40, loss:-6, color:'#ffda64', tickets:2 },
    { name:'白金', hero:'吐司升天', starts:[3000,3400,3800], words:150, review:60, loss:-12, color:'#79ffde', bonus:'極光外框' },
    { name:'鑽石', hero:'氣噗河豚', starts:[4200,4650,5100], words:200, review:100, loss:-20, color:'#80cbff', tickets:3 },
    { name:'大師', hero:'咕咕法師', starts:[5600,6200,6850], words:300, review:150, loss:-28, color:'#dbadff', bonus:'單字大師稱號' },
    { name:'傳奇', hero:'金湯匙蝦王', starts:[7500], words:400, review:200, loss:-35, color:'#ff9967', bonus:'賽季限定角色' }
];
const divisions = ranks.flatMap((rank, index) => rank.starts.map((min, step) => ({
    ...rank, index, min, label: rank.name + (rank.starts.length > 1 ? ' ' + ['III','II','I'][step] : '')
})));

// A held score is exactly the next major threshold. Keep it visible in full
// while using the earned division for pairing, rewards, history and the board.
export function rankAt(score, pending = false) {
    if (pending) score -= 1;
    const i = divisions.findIndex(d => d.min > score);
    const n = i < 0 ? divisions.length - 1 : Math.max(0, i - 1);
    return { ...divisions[n], next: divisions[n + 1]?.min ?? null };
}

export function rankChallenge(stats, progress = {}) {
    const target = ranks[rankAt(stats.score, stats.pending).index + 1];
    if (!target) return null;
    const {words = 0, review = 0} = progress;
    return {target, words, review, missing:Math.max(0,target.words-words),
        due:Math.max(0,target.review-review), pending:!!stats.pending};
}

export function peakRank(stats) {
    return rankAt(stats.peak, stats.pending && stats.peak === stats.score);
}

// Only the active, points-only season is eligible for this one-time check.
// Keep the old values for audit, never as spendable/banked points. Older
// completed seasons and the retired weekly leaderboard are left untouched.
const formerStarts = [0,300,800,1500,2500,4000,6000,8500,12000];
export function checkLegacyRank(stats, progress) {
    if (!stats || stats.pending != null || stats.beforeLearning) return stats;
    const gate = ranks.slice(1).find(t=>stats.peak>=t.starts[0] &&
        (progress.words<t.words || progress.review<t.review));
    if (!gate) return stats;
    const cap = gate.starts[0];
    const pending = stats.score>=cap;
    const beforeLearning = {score:stats.score,peak:stats.peak,shields:stats.shields || 0};
    return {...stats,beforeLearning,pending,score:Math.min(stats.score,cap),
        peak:pending?cap:cap-1, shields:0,
        rewardedThrough:formerStarts.findLastIndex(s=>stats.peak>=s)};
}

// January has its own leaderboard and reuses the existing fall mission roster.
export const trainingKey = '2027-01';
const trainingStart = Date.parse('2027-01-01T00:00:00+08:00');
export const firstRankedDay = Date.parse('2027-02-01T00:00:00+08:00');
const simulateRanks = typeof __DUEL_TRIAL__ === 'undefined' ? typeof window === 'undefined'
    : __DUEL_TRIAL__ && !new URLSearchParams(location.search).has('preseason');
export function semester(at, simulation = simulateRanks) {
    if (at >= trainingStart && at < firstRankedDay) return {
        key:trainingKey, title:'練兵季', lineupKey:'2026-09',
        days:Math.ceil((firstRankedDay-at)/ARENA_DAY_MS), end:firstRankedDay};
    if (!simulation && at < trainingStart) return {key:null, title:'季前賽',
        days:Math.ceil((trainingStart-at)/ARENA_DAY_MS), end:trainingStart};
    const [year, month] = arenaDateKey(at).split('-').map(Number);
    const summer = month === 7 || month === 8;
    const spring = month >= 2 && month <= 6;
    const startYear = month === 1 ? year - 1 : year;
    const end = Date.UTC(summer || spring ? year : startYear + 1, summer ? 8 : spring ? 6 : 1, 1) - 8 * 3600000;
    const key = summer ? null : startYear + (spring ? '-02' : '-09');
    return { key, title: summer ? '季前賽' : startYear + (spring ? ' 春季' : ' 秋季'),
        days: Math.ceil((end - at) / ARENA_DAY_MS), end };
}

// Reservations count as losses until settled. Idle games add no completed result.
export function hasFounderMedal(seasons) {
    const stats = seasons?.[trainingKey];
    return !!stats && stats.wins + stats.draws + stats.losses > (stats.forfeits || 0);
}

export function seasonStats(data, season) {
    return data.duelSeasons?.[season.key] ?? {
        title: season.title, score:0, peak:0, wins:0, losses:0, draws:0, correct:0, streak:0, best:0, shields:0
    };
}

export const shieldCount = 3;

// Can also be called from a solo or casual result. Never creates points, a game
// or a streak, and consumes the pending state exactly once.
export function qualifyRank(previous, progress) {
    if (!previous.pending) return null;
    const goal = rankChallenge(previous, progress);
    if (!goal || previous.score !== goal.target.starts[0] || goal.missing || goal.due) return null;
    const {score,shields:shieldBefore=0} = previous;
    const newTier = rankAt(score).index > (previous.rewardedThrough ?? 0);
    const shields = newTier && goal.target.loss < 0 ? shieldCount : 0;
    return {stats:{...previous,pending:false,shields},change:{
        before:score, beforePending:true, score, pending:false, delta:0, gains:[],
        shieldBefore, shields, promoted:true, newTier, learning:true
    }};
}

function rankChange(previous, raw, progress) {
    const goal = rankChallenge(previous, progress);
    const pending = !!previous.pending || !!(goal && previous.score + raw >= goal.target.starts[0]
        && previous.peak < goal.target.starts[0] && (goal.missing || goal.due));
    const score = pending ? goal.target.starts[0] : previous.score + raw;
    const to = rankAt(score,pending);
    const newTier = to.index > Math.max(peakRank(previous).index,previous.rewardedThrough ?? 0);
    return {score,pending,to,newTier,delta:score-previous.score};
}

export function reviewRank(recap, seasonKey, previous, progress) {
    if (!seasonKey || recap.seasonKey !== seasonKey || !recap.ranking || recap.idleReason ||
        recap.reviewRank || !previous || previous.pending) return null;
    const {score,pending,to,newTier,delta} = rankChange(previous,3,progress);
    const stats = {...previous,score,pending,peak:Math.max(previous.peak,score)};
    if (newTier && to.loss < 0) stats.shields = shieldCount;
    return {stats,newTier,tier:to.index,change:{score,pending,delta}};
}

export function settleRank(previous, { arenaScore, correctCount, totalQuestions=10, forfeit = false, idleReason }, progress) {
    const from = rankAt(previous.score, previous.pending);
    // Idle matches take the exit penalty without adding a game or any answers.
    const idle = Boolean(idleReason);
    const win = !idle && arenaScore === 300;
    const loss = idle || arenaScore === 100;
    const streak = win ? previous.streak + 1 : 0;
    // Keep the receipt in reveal order and award exactly the entries shown.
    const gains = [];
    if (!loss && !previous.pending) {
        gains.push(win ? { kind:'win', points:20 } : { kind:'draw', points:10 });
        if (correctCount) gains.push({ kind:'correct', points:Math.min(10,correctCount) });
        if (correctCount === totalQuestions) gains.push({ kind:'perfect', points:5 });
        if (streak >= 3) gains.push({ kind:'streak', points:3 });
    }
    const shieldBefore = previous.shields ?? 0;
    const blocked = !previous.pending && loss && !forfeit && !idle && shieldBefore > 0 && from.loss < 0;
    const raw = loss ? (blocked || previous.pending ? 0 : from.loss) : gains.reduce((sum, gain) => sum + gain.points, 0);
    const {score,pending,to,newTier,delta} = rankChange(previous,raw,progress);
    if (delta < raw) gains.splice(0,gains.length,{kind:'limit',points:delta});
    const shields = previous.pending ? shieldBefore : newTier && to.loss < 0 ? shieldCount : Math.max(0,shieldBefore - 1);
    const priorQuestions = previous.questions ?? (previous.wins + previous.draws + previous.losses - (previous.forfeits || 0))*10;
    const stats = { ...previous, ...(!idle && !forfeit && {questions:priorQuestions+totalQuestions}), ...(pending && {pending:true}), score, peak: Math.max(score,previous.peak), streak, shields,
        best: Math.max(previous.best,streak), correct: previous.correct + (idle ? 0 : correctCount),
        wins: previous.wins + Number(win), losses: previous.losses + Number(loss && !idle),
        draws: previous.draws + Number(!win && !loss) };
    const qualified = !idle && !forfeit && previous.pending && qualifyRank(stats,progress);
    if (qualified) return {...qualified,change:{...qualified.change,streak}};
    return { stats, change: { before:previous.score, score, delta, streak, gains, pending, beforePending:!!previous.pending,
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
    let rankedQuestions=0, casualExtra=0;
    for (const season of Object.values(data.duelSeasons || {})) {
        rankedQuestions += season.questions ?? ((season.wins||0)+(season.draws||0)+(season.losses||0)-(season.forfeits||0))*10;
        for (const key of Object.keys(ranked)) ranked[key] += season[key] || 0;
    }
    const finished = empty();
    const casual = empty();
    for (const row of Object.values(data.arenaHistory || {})) {
        const score = row.resultScore ?? row.arenaScore;
        if (row.mode !== 'duel' || row.friend || !row.completed || (row.arenaEligible === false && !row.zeroCorrect) ||
            (!row.live && row.totalQuestions !== 10) || ![100,200,300].includes(score)) continue;
        const result = score === 300 ? 'wins' : score === 200 ? 'draws' : 'losses';
        finished[result]++;
        finished.correct += row.correctCount;
        if (row.ranked === false) {
            casualExtra+=row.totalQuestions-10;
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
        const casualQuestions=(casual.wins+casual.draws+casual.losses-casual.forfeits)*10+casualExtra;
        const questions = row===ranked ? rankedQuestions : row===casual ? casualQuestions : rankedQuestions+casualQuestions;
        return { ...row, games, questions, winRate:games ? row.wins / games : null,
            accuracy:questions ? row.correct / questions : null };
    });
}

// Same score, same place. Use only the season's public scores, never weekly points.
export function standings(entries, uid, stats) {
    const rows = entries.filter(row => row.userId !== uid && Number.isFinite(row.score));
    if (stats.wins + stats.draws + stats.losses) rows.push({ userId:uid, score:stats.score, pending:stats.pending });
    rows.sort((a,b) => b.score - a.score || Number(!!a.pending)-Number(!!b.pending));
    let place = 0;
    return rows.map(({userId,score,maskedName,pending},i) => {
        if (!i || score !== rows[i-1].score) place = i + 1;
        return { place, score, ...(pending && {pending:true}), mine:userId === uid, name:userId === uid ? '我' : maskedName };
    });
}
