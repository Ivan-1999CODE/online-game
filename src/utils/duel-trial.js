import { normaliseEnglish } from '../constants/quizOptionRules.js';
import { arenaDateKey, arenaWeekRange, ARENA_DAY_MS, ARENA_WEEK_MS, DUEL_START, promotionRequirements } from './arena-scoring.js';

// Count only the first answer per word the day after a duel mistake. Retain
// just two days of words and aggregate counters for the preceding weeks.
export function trialAnswers(state = {}, at, answers, duel = false) {
    const date = arenaDateKey(at);
    if (state.date > date) return state;
    const yesterday = arenaDateKey(at - ARENA_DAY_MS);
    const sameDay = state.date === date;
    const pending = new Set(sameDay ? state.pending : state.date === yesterday ? state.wrong : []);
    const wrong = new Set(sameDay ? state.wrong : []);
    const week = arenaWeekRange(at).startMs;
    const weeks = Object.fromEntries(Object.entries(state.weeks || {}).filter(([ms]) => Number(ms) >= week - ARENA_WEEK_MS * 6));
    const metrics = { tried: 0, correct: 0, ...weeks[week] };
    for (const { word, correct } of answers) {
        const key = normaliseEnglish(word);
        if (!key) continue;
        if (pending.delete(key)) {
            metrics.tried++;
            if (correct) metrics.correct++;
        }
        if (duel && !correct) wrong.add(key);
    }
    return { date, wrong: [...wrong], pending: [...pending], weeks: { ...weeks, [week]: metrics } };
}

export function trialReport(students, now) {
    const current = arenaWeekRange(now).startMs;
    return Array.from({ length: 5 }, (_, i) => current - i * ARENA_WEEK_MS).filter(start => start >= DUEL_START).map(start => {
        const totals = { start, players: 0, returned: 0, tried: 0, correct: 0, promoted: 0, score: 0, days: 0, rank: 0, settled: 0 };
        for (const data of students) {
            const dates = new Set(Object.values(data.arenaHistory || {})
                .filter(row => row.mode === 'duel' && row.completed && row.arenaEligible !== false)
                .map(row => Date.parse(row.timestamp)).filter(ms => ms >= start && ms < start + ARENA_WEEK_MS)
                .map(arenaDateKey));
            if (dates.size) totals.players++;
            if (dates.size > 1) totals.returned++;
            const metrics = data.duelTrial?.weeks?.[start];
            totals.tried += metrics?.tried || 0;
            totals.correct += metrics?.correct || 0;
            const result = data.weeklyArenaResults?.[start];
            if (!result?.participated || result.scoringVersion !== 4) continue;
            totals.settled++;
            if (result.tierOutcome === 'promoted') totals.promoted++;
            const requirement = promotionRequirements(4)[result.tierBefore];
            if (!requirement?.score) continue;
            if (result.score < requirement.score) totals.score++;
            if (result.activeDays < requirement.days) totals.days++;
            if (result.rank > 2) totals.rank++;
        }
        return totals;
    });
}
