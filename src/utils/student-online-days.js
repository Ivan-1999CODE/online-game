import { ARENA_DAY_MS, ARENA_V2_START, arenaDateKey } from './arena-scoring.js';

export const STUDENT_ONLINE_RETENTION_DAYS = 14;

// The login and foreground-activity transactions both call this before replacing
// the inactivity anchor. A previous anchor is evidence even on the first upgrade.
export const recordStudentOnlineDay = (activity, nowMs) => {
    const today = arenaDateKey(nowMs);
    // A delayed transaction may add an earlier day, but must not move the
    // retention window backwards or discard a newer device's recorded day.
    const latestMs = Math.max(nowMs, Number(activity.anchorAt) || nowMs);
    const latestDay = arenaDateKey(latestMs);
    const earliestDay = arenaDateKey(latestMs - (STUDENT_ONLINE_RETENTION_DAYS - 1) * ARENA_DAY_MS);
    const existing = activity.onlineDays;
    const dates = new Set(existing?.dates || []);
    if (activity.anchorAt > ARENA_V2_START) dates.add(arenaDateKey(activity.anchorAt));
    dates.add(today);
    const trackedFrom = existing?.trackedFrom || today;
    return {
        trackedFrom: trackedFrom < earliestDay ? earliestDay : trackedFrom,
        dates: [...dates].filter(date => typeof date === 'string'
            && /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= earliestDay && date <= latestDay).sort()
    };
};

export const shouldTouchStudentActivity = (lastTouchMs, nowMs) =>
    nowMs - lastTouchMs >= 60000 || arenaDateKey(lastTouchMs) !== arenaDateKey(nowMs);

const getTimestampMs = value => {
    if (typeof value?.toMillis === 'function') return value.toMillis();
    if (Number.isFinite(value?.seconds)) return value.seconds * 1000;
    if (typeof value === 'number') return value;
    if (value instanceof Date) return value.getTime();
    return typeof value === 'string' ? Date.parse(value) : NaN;
};

export const getStudentOnlineDays = (student, range, nowMs = Date.now()) => {
    const activity = student.onlineActivity || student.arenaTierProgress?.activity;
    const tracker = activity?.onlineDays;
    const known = new Set([
        ...(tracker?.dates || []),
        ...(student.engagement?.login?.dates || []),
        ...(student.engagement?.adventure?.dates || [])
    ]);
    const addTimestamp = value => {
        const ms = getTimestampMs(value);
        if (ms >= range.startMs && ms < range.endMs && ms <= nowMs) known.add(arenaDateKey(ms));
    };
    addTimestamp(student.arenaClock);
    if (activity?.anchorAt > ARENA_V2_START) addTimestamp(activity.anchorAt);
    for (const record of Object.values(student.arenaHistory || {})) addTimestamp(record?.timestamp);
    for (const record of student.trialHistory || []) addTimestamp(record?.timestamp || record?.date || record?.lastPlayed);

    const dateKeys = [];
    let isPartial = false;
    for (let ms = range.startMs; ms < range.endMs && ms <= nowMs; ms += ARENA_DAY_MS) {
        const date = arenaDateKey(ms);
        if (known.has(date)) dateKeys.push(date);
        else if (!tracker?.trackedFrom || date < tracker.trackedFrom) isPartial = true;
    }
    return { dateKeys, count: dateKeys.length, isPartial };
};
