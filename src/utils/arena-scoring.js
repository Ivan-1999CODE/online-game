import { validDuelScores } from './duel-scoring.js';
// A complete Taipei week is the migration boundary. Old results are never re-scored.
export const ARENA_V2_START = Date.parse('2026-10-19T00:00:00+08:00');
export const ARENA_WEEKLY_25_START = Date.parse('2026-11-02T00:00:00+08:00');
// Attempt validation stays at v2; only weekly selection changes at this boundary.
export const ARENA_SCORING_VERSION = 2;
export const ARENA_DAY_MS = 86400000;
export const ARENA_WEEK_MS = 7 * ARENA_DAY_MS;
export const isArenaV2Week = weekStart => Number(weekStart) >= ARENA_V2_START;
// Enable the whole Taipei week containing Jan 1 so solo practice and duels agree.
const preview = typeof __DUEL_TRIAL__ === 'undefined' ? typeof window === 'undefined' : __DUEL_TRIAL__;
const configuredStart = Date.parse(preview ? '2026-12-14T00:00:00+08:00'
    : import.meta.env.VITE_DUEL_START || '2026-12-28T00:00:00+08:00');
export const DUEL_START = configuredStart >= ARENA_WEEKLY_25_START
    && (configuredStart - ARENA_WEEKLY_25_START) % ARENA_WEEK_MS === 0 ? configuredStart : Infinity;
export const isDuelWeek = ms => Number(ms) >= DUEL_START;
export const getArenaWeeklyScoringVersion = weekStart => isDuelWeek(weekStart) ? 4 : Number(weekStart) >= ARENA_WEEKLY_25_START
    ? 3 : isArenaV2Week(weekStart) ? 2 : 1;
export const getArenaScoringRuleLabel = weekStart => isDuelWeek(weekStart)
    ? '單人與對戰各取每日最高 5 場、每週最高 25 場' : getArenaWeeklyScoringVersion(weekStart) >= 3
    ? '每日最高 5 回・整週 7 天合計取最高 25 回'
    : '每日最高 5 回・每週最高 5 天';
export const arenaDateKey = ms => new Date(Number(ms) + 8 * 3600000).toISOString().slice(0, 10);
export const arenaWeekRange = ms => {
    const local = new Date(Number(ms) + 8 * 3600000);
    const startMs = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()
        - (local.getUTCDay() + 6) % 7) - 8 * 3600000;
    return { startMs, endMs: startMs + ARENA_WEEK_MS };
};

export const getArenaRoundScore = attempt => {
    if (attempt.mode === 'duel') return isArenaClear(attempt)
        ? (2 + Math.sign(attempt.score - (attempt.rivalScore ?? attempt.rivalCorrect))) * (attempt.friend ? 50 : 100) : 0;
    const count = Number(attempt.plannedQuestions);
    const score = Number(attempt.score);
    if (attempt.completed !== true || attempt.cleared === false || attempt.arenaEligible === false || !Number.isInteger(count) || count < 1 || count > 20
        || !Number.isFinite(score) || score < 0 || score > count * 100) return 0;
    return Math.round(score * 20 / count);
};

export const isArenaClear = attempt => (
    attempt.scoringVersion === ARENA_SCORING_VERSION && attempt.completed === true && attempt.cleared !== false
    && attempt.arenaEligible !== false
    && Number.isInteger(attempt.plannedQuestions) && attempt.plannedQuestions > 0 && attempt.plannedQuestions <= ((attempt.friend || (attempt.mode==='duel' && attempt.live)) ? 90 : 20)
    && (!attempt.friend || (preview && attempt.mode === 'duel'))
    && attempt.totalQuestions === attempt.plannedQuestions
    && Number.isInteger(attempt.correctCount) && attempt.correctCount >= 0 && attempt.correctCount <= attempt.plannedQuestions
    && (attempt.mode !== 'duel' || (isDuelWeek(Date.parse(attempt.timestamp))
        && (attempt.friend
            ? attempt.plannedQuestions >= 5 && attempt.correctCount > 0
                && [attempt.score, attempt.rivalScore].every(hp => Number.isInteger(hp) && hp >= 0 && hp <= 100)
            : attempt.live ? !attempt.friend && [attempt.score,attempt.rivalScore].every(hp=>Number.isInteger(hp) && hp>=0 && hp<=100)
                && Number.isInteger(attempt.rivalCorrect) && attempt.rivalCorrect>=0
            : attempt.plannedQuestions === 10 && Number.isInteger(attempt.rivalCorrect)
                && attempt.rivalCorrect >= 0 && attempt.rivalCorrect <= 10 && validDuelScores(attempt))))
    && (attempt.mode === 'duel' || (Number.isFinite(attempt.score) && attempt.score >= 0 && attempt.score <= attempt.correctCount * 100))
);

export const makeArenaAttempt = (result, context = {}) => {
    const logs = result.battleLog || [];
    const attempt = {
        id: result.sessionId,
        scoringVersion: ARENA_SCORING_VERSION,
        timestamp: new Date(context.completedAtMs).toISOString(),
        score: Number(result.score),
        plannedQuestions: Number(result.plannedQuestions),
        totalQuestions: logs.length,
        correctCount: logs.filter(log => log.isCorrect).length,
        completed: result.completed === true,
        cleared: result.arenaCleared ?? result.completed === true,
        mode: context.mode || 'quiz',
        difficulty: result.difficulty || 'hard',
        quizMode: result.quizMode || 'standard',
        unit: context.unit || '',
        rank: result.rank || null
    };
    if (typeof attempt.id !== 'string' || !attempt.id || !Number.isFinite(Date.parse(attempt.timestamp))) {
        throw new TypeError('缺少有效場次識別或完成時間。');
    }
    attempt.arenaScore = isArenaClear(attempt) ? getArenaRoundScore(attempt) : 0;
    return attempt;
};

export const mergeArenaAttempt = (history = {}, attempt) => {
    if (Object.prototype.hasOwnProperty.call(history, attempt.id)) return history;
    return { ...history, [attempt.id]: attempt };
};

// Closed weeks must remain immutable, including a result screen left open overnight.
export const qualifyArenaSubmission = (attempt, receivedAtMs) => {
    const range = arenaWeekRange(Date.parse(attempt.timestamp));
    return isArenaV2Week(range.startMs) && receivedAtMs >= range.endMs
        ? { ...attempt, arenaEligible: false, arenaScore: 0, exclusionReason: 'closed-week' }
        : attempt;
};

export const getArenaHistory = (data = {}, range) => isArenaV2Week(range.startMs)
    ? Object.values(data.arenaHistory || {}) : (data.trialHistory || []);

export const getArenaWeeklyStats = (history = [], range) => {
    const unique = new Map();
    for (const attempt of history) {
        const time = Date.parse(attempt?.timestamp);
        if (!attempt?.id || unique.has(attempt.id) || !Number.isFinite(time)
            || time < range.startMs || time >= range.endMs) continue;
        unique.set(attempt.id, attempt);
    }
    const records = [...unique.values()].filter(a => a.mode !== 'duel' || isArenaClear(a));
    const practiceSessionsByDate = {};
    const byDate = new Map();
    let clearedSessions = 0;
    for (const attempt of records) {
        const key = arenaDateKey(Date.parse(attempt.timestamp));
        practiceSessionsByDate[key] = (practiceSessionsByDate[key] || 0) + 1;
        if (!isArenaClear(attempt)) continue;
        clearedSessions += 1;
        if (!byDate.has(key)) byDate.set(key, []);
        byDate.get(key).push({ ...attempt, arenaScore: getArenaRoundScore(attempt) });
    }
    const scoringVersion = getArenaWeeklyScoringVersion(range.startMs);
    const compareAttempts = (a, b) => b.arenaScore - a.arenaScore
        || (scoringVersion >= 3 ? Date.parse(a.timestamp) - Date.parse(b.timestamp) : 0)
        || a.id.localeCompare(b.id);
    const select = (attempts, limit) => {
        const top = list => list.sort(compareAttempts).slice(0, limit);
        if (scoringVersion < 4) return top(attempts);
        return [...top(attempts.filter(a => a.mode !== 'duel')), ...top(attempts.filter(a => a.mode === 'duel'))];
    };
    const daily = [...byDate].map(([date, attempts]) => {
        const selected = select(attempts, 5);
        return { date, selected, sessions: attempts.length, score: selected.reduce((sum, a) => sum + a.arenaScore, 0) };
    }).sort((a, b) => b.score - a.score || a.date.localeCompare(b.date));
    const counted = scoringVersion >= 3
        ? select(daily.flatMap(day => day.selected), 25)
        : daily.slice(0, 5).flatMap(day => day.selected);
    const countedIds = new Set(counted.map(attempt => attempt.id));
    const selectedDays = daily.map(day => {
        const selected = day.selected.filter(attempt => countedIds.has(attempt.id));
        return { ...day, selected, score: selected.reduce((sum, attempt) => sum + attempt.arenaScore, 0) };
    }).filter(day => day.selected.length > 0);
    const breakdown = duel => {
        const selected = counted.filter(a => (a.mode === 'duel') === duel);
        const outcomes = score => selected.filter(a => a.arenaScore === (a.friend ? score / 2 : score)).length;
        return {
            score: selected.reduce((sum, a) => sum + a.arenaScore, 0), count: selected.length,
            ...(duel ? { wins: outcomes(300), draws: outcomes(200), losses: outcomes(100) } : {})
        };
    };
    return {
        ...(scoringVersion >= 4 ? { solo: breakdown(false), duel: breakdown(true) } : {}),
        scoringVersion,
        score: counted.reduce((sum, attempt) => sum + attempt.arenaScore, 0),
        countedSessions: counted.length,
        sessions: clearedSessions,
        activeDays: daily.length,
        accuracy: counted.length ? counted.reduce((sum, a) => sum + a.correctCount / a.plannedQuestions * 100, 0) / counted.length : 0,
        hasAccuracy: counted.length > 0,
        answered: records.reduce((sum, a) => sum + (Number(a.totalQuestions) || 0), 0),
        correct: records.reduce((sum, a) => sum + (Number(a.correctCount) || 0), 0),
        practiceSessions: records.length,
        practiceSessionsByDate,
        rawScore: records.reduce((sum, a) => sum + (Number(a.score) || 0), 0),
        daily, selectedDays
    };
};

export const ARENA_PROMOTION_REQUIREMENTS = Object.freeze({
    unranked: { score: 0, days: 1 }, wood: { score: 12000, days: 3 },
    stone: { score: 16000, days: 3 }, bronze: { score: 20000, days: 4 },
    silver: { score: 24000, days: 4 }, gold: { score: 28000, days: 5 },
    platinum: { score: 32000, days: 5 }, diamond: { score: 36000, days: 5 },
    warlord: { score: 0, days: 0 }
});
const duelRequirements = {
    ...ARENA_PROMOTION_REQUIREMENTS,
    wood: { score: 8000, days: 2 }, stone: { score: 12000, days: 2 }, bronze: { score: 16000, days: 3 }
};
export const promotionRequirements = version => version >= 4 ? duelRequirements : ARENA_PROMOTION_REQUIREMENTS;
