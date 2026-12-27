export const DUEL_MS = 10000;

// Evaluate the whole log. A later answer cannot erase an earlier idle streak.
export function hasTimeoutStreak(rows, choiceKey = 'id') {
    let consecutive = 0;
    for (const row of rows) {
        consecutive = row[choiceKey] == null ? consecutive + 1 : 0;
        if (consecutive >= 3) return true;
    }
    return false;
}

// Lock time determines the bonus for a correct answer. Scores never decrease.
export function duelPoints(correct, ms) {
    if (!correct || ms >= DUEL_MS) return 0;
    return 60 + Math.round(40 * (1 - ms / DUEL_MS));
}

export function scoredRow(row) {
    if (!Number.isInteger(row.delay) || row.delay < 0 || row.delay >= DUEL_MS
        || !Number.isInteger(row.elapsed) || row.elapsed < 0 || row.elapsed > DUEL_MS
        || (row.elapsed === DUEL_MS) !== (row.answer === null)) {
        throw new Error('作答時間不完整。');
    }
    return { ...row, timeout: row.answer === null,
        points: duelPoints(row.target.id === row.answer, row.elapsed),
        rivalPoints: duelPoints(row.target.id === row.rival, row.delay) };
}

export function totals(rows) {
    return rows.reduce((sum, row) => ({
        score: sum.score + row.points, rivalScore: sum.rivalScore + row.rivalPoints
    }), { score: 0, rivalScore: 0 });
}

export function validDuelScores(attempt) {
    // Previous trial matches used one point per correct answer.
    if (!attempt.bonusOnly && attempt.rivalScore === undefined) return attempt.score === attempt.correctCount;
    // Keep previously settled matches valid under their original penalty rules.
    const valid = (score, hits) => {
        const misses = attempt.bonusOnly ? 0 : 10 - hits;
        return Number.isInteger(score) && score >= hits * 60 - misses * 20 && score <= hits * 100 - misses * 10;
    };
    return valid(attempt.score, attempt.correctCount) && valid(attempt.rivalScore, attempt.rivalCorrect);
}

export function rivalDelay(hero, random = Math.random) {
    // Some words come quickly, some take a second look. Sample before play.
    const pace = random();
    const base = pace < 0.25 ? 900 + random() * 1300
        : pace < 0.84 ? 2200 + random() * 2900 : 5100 + random() * 3800;
    // Ranked matches use the middle of the casual timing offsets for every skin.
    return Math.round(base + (hero == null ? 300 : (hero % 5) * 150));
}
