import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENA_DAY_MS, arenaWeekRange } from './arena-scoring.js';
import { getStudentWeeklyChallenge } from './student-weekly-challenge.js';

const start = Date.parse('2026-11-23T00:00:00+08:00');
const range = arenaWeekRange(start);
const attempt = (id, time, score, overrides = {}) => ({
    id, timestamp: new Date(time).toISOString(), scoringVersion: 2, completed: true,
    score, plannedQuestions: 20, totalQuestions: 20, correctCount: 20, ...overrides
});

test('本週明細以台北週一開始，重送、週界與尚未通關的練習沿用競技場口徑', () => {
    const first = attempt('start', start, 2000);
    const arenaHistory = {
        before: attempt('before', start - 1, 2000),
        first, retry: first,
        invalid: { ...first, id: 'invalid', timestamp: '缺少日期' },
        sunday: attempt('sunday', range.endMs - 1, 300, { completed: false }),
        next: attempt('next', range.endMs, 2000)
    };
    const summary = getStudentWeeklyChallenge({ arenaHistory, trialHistory: [first] }, range);
    assert.equal(summary.practiceSessions, 2);
    assert.equal(summary.countedSessions, 1);
    assert.equal(summary.score, 2000);
    assert.deepEqual(summary.days.map(day => day.date), [
        '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26',
        '2026-11-27', '2026-11-28', '2026-11-29'
    ]);
    assert.deepEqual(summary.days[0], { date: '2026-11-23', practiceSessions: 1, countedSessions: 1, score: 2000 });
    assert.deepEqual(summary.days[6], { date: '2026-11-29', practiceSessions: 1, countedSessions: 0, score: 0 });
});

test('每日與全週積分只含入選的場次，仍可查看超額與未通關的實際次數', () => {
    const scoresByDay = [
        Array(6).fill(2000), Array(5).fill(1800), Array(5).fill(1800), Array(5).fill(1800),
        [1800, 1300, 1300, 1300, 1300], Array(4).fill(1600)
    ];
    const history = scoresByDay.flatMap((scores, day) => scores.map((score, index) =>
        attempt(`${day}-${index}`, start + day * ARENA_DAY_MS + index, score)));
    history.push(attempt('failed', start + 6 * ARENA_DAY_MS, 0, { cleared: false }));
    const arenaHistory = Object.fromEntries(history.map(record => [record.id, record]));
    const summary = getStudentWeeklyChallenge({ arenaHistory }, range);

    assert.equal(summary.practiceSessions, 31);
    assert.equal(summary.countedSessions, 25);
    assert.equal(summary.score, 45200);
    assert.deepEqual(summary.days.map(day => day.practiceSessions), [6, 5, 5, 5, 5, 4, 1]);
    assert.deepEqual(summary.days.map(day => day.countedSessions), [5, 5, 5, 5, 1, 4, 0]);
    assert.deepEqual(summary.days.map(day => day.score), [10000, 9000, 9000, 9000, 1800, 6400, 0]);
});

test('沒有競技場紀錄時仍保留七個可讀的每日摘要', () => {
    const summary = getStudentWeeklyChallenge({}, range);
    assert.equal(summary.practiceSessions, 0);
    assert.equal(summary.countedSessions, 0);
    assert.equal(summary.score, 0);
    assert.equal(summary.days.length, 7);
    assert.ok(summary.days.every(day => day.practiceSessions === 0 && day.countedSessions === 0 && day.score === 0));
});
