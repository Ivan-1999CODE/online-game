import { ARENA_DAY_MS, arenaDateKey, getArenaHistory, getArenaWeeklyStats } from './arena-scoring.js';

export const getStudentWeeklyChallenge = (student, range) => {
    const stats = getArenaWeeklyStats(getArenaHistory(student, range), range);
    const days = Array.from({ length: 7 }, (_, index) => {
        const date = arenaDateKey(range.startMs + index * ARENA_DAY_MS);
        const countedDay = stats.selectedDays.find(day => day.date === date);
        return {
            date,
            practiceSessions: stats.practiceSessionsByDate[date] || 0,
            countedSessions: countedDay?.selected.length || 0,
            score: countedDay?.score || 0
        };
    });
    return {
        score: stats.score,
        practiceSessions: stats.practiceSessions,
        countedSessions: stats.countedSessions,
        days
    };
};
