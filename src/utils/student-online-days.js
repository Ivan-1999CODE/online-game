import { ARENA_DAY_MS, ARENA_V2_START, arenaDateKey, arenaWeekRange } from './arena-scoring.js';

// The login and foreground-activity transactions both call this before replacing
// the inactivity anchor. A previous anchor is evidence even on the first upgrade.
export const recordStudentOnlineDay = (activity, nowMs) => {
    const today = arenaDateKey(nowMs);
    const monday = arenaDateKey(arenaWeekRange(Math.max(nowMs, activity.anchorAt)).startMs);
    const existing = activity.onlineDays;
    const dates = new Set(existing?.dates || []);
    if (activity.anchorAt > ARENA_V2_START) dates.add(arenaDateKey(activity.anchorAt));
    dates.add(today);
    const trackedFrom = existing?.trackedFrom || today;
    return {
        trackedFrom: trackedFrom < monday ? monday : trackedFrom,
        dates: [...dates].filter(date => date >= monday).sort()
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
    const activity = student.arenaTierProgress?.activity;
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
