import { trialAnswers } from './duel-trial.js';
import { doc, setDoc, getDocFromServer, serverTimestamp, runTransaction } from 'firebase/firestore';
import { soloPractice } from './duel-questions.js';
import { soloWords, studyUpdate, studyProgress } from './duel-study.js';
import { semester, qualifyRank, rankAt } from './duel-ranks.js';
import { advanceSeason } from './duel-season.js';
import { playerWallet, reward, stampWallet, rankRewards, drawPools } from './duel-rewards.js';
import { isDuelWeek, arenaWeekRange, getArenaWeeklyStats, makeArenaAttempt } from './arena-scoring.js';
import { onlineUpdate, stamp, soloQualifies } from './adventure.js';
import { normalizeArenaTierProgress } from './arena-tiers.js';
import { maskArenaName } from './arena-simulations.js';
import { normaliseEnglish } from '../constants/quizOptionRules.js';

let clockAnchor = null;
export const arenaNow = () => clockAnchor
    ? clockAnchor.serverMs + (performance.now() - clockAnchor.monotonicMs) : Date.now();
export const hasArenaServerClock = () => Boolean(clockAnchor);

// The server timestamp is independent of changes to the device wall clock.
export const synchronizeArenaSession = async (db, userId) => {
    const ref = doc(db, 'users', userId);
    await setDoc(ref, { arenaClock: serverTimestamp() }, { merge: true });
    const snapshot = await getDocFromServer(ref);
    const serverMs = snapshot.data()?.arenaClock?.toMillis();
    if (!Number.isFinite(serverMs)) throw new Error('無法取得伺服器時間，請連線後重試。');
    clockAnchor = { serverMs, monotonicMs: performance.now() };
    return { serverMs, snapshot };
};

export const synchronizeArenaClock = async (db, userId) =>
    (await synchronizeArenaSession(db, userId)).serverMs;

export const publicArenaSummary = (userId, data, range) => {
    const stats = getArenaWeeklyStats(Object.values(data.arenaHistory || {}), range);
    const assignment = data.weeklyArenaGroupAssignments?.[String(range.startMs)];
    return {
        userId, weekStart: range.startMs, scoringVersion: stats.scoringVersion,
        maskedName: maskArenaName(data.studentName || '神秘勇者'),
        groupId: assignment?.groupId || null,
        tier: assignment?.tier || normalizeArenaTierProgress(data.arenaTierProgress).currentTier,
        score: stats.score, sessions: stats.sessions, activeDays: stats.activeDays,
        accuracy: stats.accuracy, hasAccuracy: stats.hasAccuracy,
        updatedAt: serverTimestamp()
    };
};

// This runs inside the same transaction as the completed learning attempt.
// Only a previously held rank can be released by non-ranked play.
export function applyStudyPromotion(data, learning, at, now) {
    const {key} = semester(now);
    const prior = data.duelSeasons?.[key];
    if (!key || semester(at).key !== key || !prior?.pending || !learning.duelStudy) return null;
    const qualified = qualifyRank(prior,studyProgress(learning.duelStudy));
    if (!qualified) return null;
    const {stats,change} = qualified;
    learning.duelSeasons = {...data.duelSeasons,[key]:stats};
    if (!learning.duelWallet) {
        learning.duelWallet = playerWallet(data,now);
        learning.duelWallet.revision++;
    }
    rankRewards(learning.duelWallet,rankAt(stats.score).index,change.newTier);
    change.poolComplete = drawPools(learning.duelWallet).covered;
    return change;
}

export function publishRank(tx, db, uid, data, key, stats) {
    tx.set(doc(db,'duelLeaderboard',key + '_' + uid), {
        userId:uid, seasonKey:key, score:stats.score, pending:!!stats.pending,
        eligible:stats.wins + stats.draws + stats.losses > 0,
        maskedName:maskArenaName(data.studentName || '勇者')
    });
}

export const saveArenaAttempt = async ({ db, userId, result, mode, unit }) => {
    if (!hasArenaServerClock()) await synchronizeArenaClock(db, userId);
    const attempt = makeArenaAttempt(result, { mode, unit, completedAtMs: result.completedAtMs });
    const range = arenaWeekRange(Date.parse(attempt.timestamp));
    const ref = doc(db, 'users', userId);
    return runTransaction(db, async transaction => {
        const snapshot = await transaction.get(ref);
        if (!snapshot.exists()) throw new Error('尚未建立玩家資料，請重新登入。');
        const data = snapshot.data();
        const history = data.arenaHistory || {};
        // An acknowledged attempt is immutable even if retried from another device.
        if (history[attempt.id]) return { history, attempt: history[attempt.id], learning: {
            duelWallet: data.duelWallet, duelPractice: data.duelPractice, soloSamples: data.soloSamples, duelStudy: data.duelStudy,
            duelSeasons:data.duelSeasons
        } };
        const acceptedAttempt = {...attempt};
        // Solo grade and timing remain on the attempt. No weekly score is published.
        delete acceptedAttempt.arenaScore;
        const answers = soloWords(result);
        acceptedAttempt.learnedWords = [...new Set(answers.map(a=>normaliseEnglish(a.word)).filter(Boolean))];
        const next = { ...history, [attempt.id]: acceptedAttempt };
        const learning = isDuelWeek(range.startMs) ? soloPractice(data, result) : {};
        if (isDuelWeek(range.startMs) && acceptedAttempt.arenaEligible !== false) {
            learning.duelTrial = trialAnswers(data.duelTrial, result.completedAtMs, (result.battleLog || [])
                .filter(log => log.targetSeries !== 'phrases').map(log => ({ word: log.targetWord, correct: log.isCorrect })));
            const now = arenaNow();
            // A submitted solo loss can still introduce a word (as it does
            // for the 10-word unlock). Keep ordinary game rewards completion-only.
            if (acceptedAttempt.completed && acceptedAttempt.totalQuestions === acceptedAttempt.plannedQuestions) {
                learning.duelWallet = reward(playerWallet(data), 'solo', result.completedAtMs,
                    { perfect: acceptedAttempt.correctCount === acceptedAttempt.totalQuestions, hits: acceptedAttempt.correctCount, qualifies:soloQualifies(result) });
                learning.duelWallet = advanceSeason(learning.duelWallet,answers,false,result.completedAtMs,now);
            }
            Object.assign(learning,studyUpdate(data.duelStudy,answers,result.completedAtMs));
            const promotion = applyStudyPromotion(data,learning,result.completedAtMs,now);
            if (promotion) {
                acceptedAttempt.promotion = promotion;
                const {key} = semester(now);
                publishRank(transaction,db,userId,data,key,learning.duelSeasons[key]);
            }
        }
        transaction.update(ref, { arenaHistory: next, ...learning });
        return { history: next, attempt: acceptedAttempt, learning };
    });
};

export const touchArenaActivity = async (db, userId) => {
    const nowMs = await synchronizeArenaClock(db, userId);
    return runTransaction(db, async transaction => {
        const ref = doc(db, 'users', userId);
        const snapshot = await transaction.get(ref);
        if (!snapshot.exists()) return null;
        const progress = onlineUpdate(snapshot.data(), nowMs);
        transaction.update(ref, { onlineActivity:progress });
        return progress;
    });
};

export const saveLearningUpdates = async (db, userId, sessionId, updates, stampAt = null) => runTransaction(db, async transaction => {
    const ref = doc(db, 'users', userId);
    const snapshot = await transaction.get(ref);
    const data = snapshot.data();
    const completed = data.savedBattleSessions || {};
    if (completed[sessionId]) return {engagement:data.engagement, duelWallet:data.duelWallet};
    const day = stampAt == null ? null : stamp(data, stampAt);
    const patch = { ...updates, savedBattleSessions: { ...completed, [sessionId]: true } };
    if (day?.changed) {
        patch.engagement = day.engagement;
        if (isDuelWeek(stampAt)) patch.duelWallet = stampWallet(data, stampAt,day.engagement);
    }
    transaction.update(ref, patch);
    return {engagement:patch.engagement || data.engagement, duelWallet:patch.duelWallet || data.duelWallet, stamped:day?.changed};
});
