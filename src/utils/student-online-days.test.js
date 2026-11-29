import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENA_DAY_MS, ARENA_V2_START, arenaWeekRange } from './arena-scoring.js';
import { applyArenaInactivity } from './arena-tiers.js';
import { getStudentOnlineDays, shouldTouchStudentActivity } from './student-online-days.js';

const monday = Date.parse('2026-11-23T00:00:00+08:00');
const week = arenaWeekRange(monday);
const login = (progress, ms) => applyArenaInactivity(progress, ms, { touch: true });

test('登入而未練習也上線，同日多次互動只計一天，單純結算不會增加天數', () => {
    let progress = login({}, monday + 10000);
    progress = login(progress, monday + 20000);
    progress = applyArenaInactivity(progress, monday + ARENA_DAY_MS);
    const report = getStudentOnlineDays({ arenaTierProgress: progress }, week, monday + ARENA_DAY_MS);
    assert.deepEqual(report, { count: 1, dateKeys: ['2026-11-23'], isPartial: false });
});

test('台北週日跨到週一的第一個互動會立即同步，保留原有每分鐘節流', () => {
    const sunday = monday - 2000;
    const prior = login({}, sunday);
    assert.equal(shouldTouchStudentActivity(sunday, sunday + 1000), false);
    assert.equal(shouldTouchStudentActivity(sunday, monday), true);
    assert.equal(shouldTouchStudentActivity(monday, monday + 60000), true);
    const next = login(prior, monday);
    assert.deepEqual(next.activity.onlineDays, { trackedFrom: '2026-11-23', dates: ['2026-11-23'] });
});

test('跨裝置的延遲交易仍補記同週日期，且不會倒退到上週', () => {
    const tuesday = monday + ARENA_DAY_MS;
    const delayed = login(login({}, tuesday), tuesday - 1000);
    assert.deepEqual(delayed.activity.onlineDays.dates, ['2026-11-23', '2026-11-24']);
    assert.equal(delayed.activity.anchorAt, tuesday);
    assert.deepEqual(login(delayed, monday - 1).activity.onlineDays, delayed.activity.onlineDays);
});

test('舊帳號的練習、打卡及最後活動合併去重，無法確定的日期保留未知', () => {
    const student = {
        arenaTierProgress: { activity: { anchorAt: monday + 2 * ARENA_DAY_MS } },
        arenaHistory: {
            incomplete: { timestamp: new Date(monday).toISOString(), completed: false },
            invalid: { timestamp: 'invalid' }, old: { timestamp: new Date(monday - 1).toISOString() }
        },
        trialHistory: [{ date: { seconds: monday / 1000 } }],
        engagement: { adventure: { dates: ['2026-11-23', '2026-11-27'] } },
        arenaClock: { toMillis: () => monday + 3 * ARENA_DAY_MS }
    };
    assert.deepEqual(getStudentOnlineDays(student, week, monday + 5 * ARENA_DAY_MS), {
        dateKeys: ['2026-11-23', '2026-11-25', '2026-11-26', '2026-11-27'],
        count: 4, isPartial: true
    });
    const firstTracked = login(student.arenaTierProgress, monday + 5 * ARENA_DAY_MS);
    assert.deepEqual(firstTracked.activity.onlineDays, {
        trackedFrom: '2026-11-28', dates: ['2026-11-25', '2026-11-28']
    });
});

test('排除未來、週外及制度預設錨點，未追蹤資料不冒充完整零天', () => {
    assert.deepEqual(getStudentOnlineDays({
        arenaTierProgress: { activity: { anchorAt: ARENA_V2_START } }
    }, arenaWeekRange(ARENA_V2_START), ARENA_V2_START), { count: 0, dateKeys: [], isPartial: true });
    assert.deepEqual(getStudentOnlineDays({
        engagement: { adventure: { dates: ['2026-11-22', '2026-11-27', '2026-11-30'] } },
        trialHistory: [{ timestamp: new Date(week.endMs).toISOString() }]
    }, week, monday), { count: 0, dateKeys: [], isPartial: true });
});
