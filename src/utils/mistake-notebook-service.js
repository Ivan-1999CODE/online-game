import { trialAnswers } from './duel-trial.js';
import { recordCorrection, stampNotice } from './adventure.js';
import { playerWallet, rewardReview, stampWallet } from './duel-rewards.js';
import { isDuelWeek } from './arena-scoring.js';
import { arenaNow } from './arena-session-service.js';
import { doc, runTransaction } from 'firebase/firestore';
import {
    applyMistakePractice,
    removeMistakes,
    selectMistakes,
    setMistakeReviewStatus
} from './mistake-notebook.js';

// Compute from the latest server record, so another device's edits and deleted
// entries are not overwritten by an older notebook snapshot.
export const getMistakeNotebookUpdates = (data, change) => {
    const stats = data.mistakeStats || {};
    if (change.type === 'practice-answer') {
        const result = change.result;
        const answer = result?.answers?.[0];
        if (!result?.sessionId || !result.completedAt || !Number.isFinite(Date.parse(result.completedAt))
            || !Array.isArray(result.answers) || result.answers.length !== 1
            || answer?.id == null || !String(answer.id).trim() || typeof answer.isCorrect !== 'boolean') {
            throw new Error('單題練習紀錄不完整，請重新作答。');
        }
        const mistakeStats = applyMistakePractice(stats, result);
        // The entry itself records the latest answer ID and time. A retry or an
        // older answer needs no write and does not grow the legacy session ledger.
        if (mistakeStats[String(answer.id)] === stats[String(answer.id)]) return null;
        return { mistakeStats };
    }
    if (change.type === 'practice') {
        const result = change.result;
        if (!result?.sessionId || !Array.isArray(result.answers)) {
            throw new Error('練習紀錄不完整，請重新開始。');
        }
        const savedSessions = data.savedMistakePracticeSessions || {};
        if (savedSessions[result.sessionId]) return null;
        return {
            mistakeStats: applyMistakePractice(stats, result),
            savedMistakePracticeSessions: { ...savedSessions, [result.sessionId]: true }
        };
    }
    if (change.type === 'status') {
        if (change.status === 'familiar' && !change.correctSessionId) {
            throw new Error('請先完成練習，再標記本次答對的單字。');
        }
        if (change.status === 'familiar' && change.ids.some(id => {
            const entry = stats[id];
            return !entry || entry.lastPracticeSessionId !== change.correctSessionId
                || entry.lastPracticeCorrect !== true
                || Date.parse(entry.lastWrongAt) > Date.parse(entry.lastPracticedAt);
        })) {
            throw new Error('部分單字已有新的練習或刪除紀錄，請返回筆記本後重新練習。');
        }
        const mistakeStats = setMistakeReviewStatus(stats, change.ids, change.status, change.changedAt,
            { correctSessionId: change.correctSessionId });
        return { mistakeStats };
    }
    if (change.type === 'remove') {
        return { mistakeStats: removeMistakes(stats, change.ids) };
    }
    if (change.type === 'clear-familiar') {
        if (!['main', 'adv', 'phrases'].includes(change.scope)) throw new Error('找不到指定的錯題分類。');
        if (!Array.isArray(change.ids) || change.unit == null || String(change.unit).trim() === '') {
            throw new Error('清除範圍不完整，請重新開啟確認視窗。');
        }
        const confirmedIds = new Set(change.ids.map(String));
        // The confirmation is a snapshot: never add newly familiar entries to
        // it, and retain words that another device has moved back to practice.
        const ids = selectMistakes(stats, { scope: change.scope, unit: change.unit, status: 'familiar' })
            .filter(entry => confirmedIds.has(entry.id))
            .map(entry => entry.id);
        return { mistakeStats: removeMistakes(stats, ids) };
    }
    throw new Error('不支援的錯題操作。');
};

export const saveMistakeNotebookChange = (db, userId, change) => {
    if (!userId) throw new Error('登入已失效，請重新登入後再試。');
    return runTransaction(db, async transaction => {
        const userRef = doc(db, 'users', userId);
        const snapshot = await transaction.get(userRef);
        if (!snapshot.exists()) throw new Error('找不到學習資料，請重新登入後再試。');
        const data = snapshot.data();
        let reward;
        const updates = getMistakeNotebookUpdates(data, change);
        if (updates && change.type === 'practice-answer' && isDuelWeek(arenaNow())) {
            const answer = change.result.answers[0];
            const row = updates.mistakeStats[answer.id];
            if (row?.source !== 'phrases') {
                updates.duelTrial = trialAnswers(data.duelTrial, arenaNow(), [{ word: row?.word, correct: answer.isCorrect }]);
            }
            const corrected = answer.isCorrect && !data.mistakeStats[answer.id].lastPracticeCorrect;
            if (corrected || change.result.finishedReview) {
                updates.duelWallet = rewardReview(playerWallet(data), arenaNow(), corrected, change.result.finishedReview);
            }
        }
        if (updates && change.type === 'practice-answer' && change.result.answers[0].isCorrect) {
            const now = arenaNow();
            updates.engagement = recordCorrection(data,now,change.result.answers[0].id,true);
            if (updates.engagement.adventure?.totalDays > (data.engagement?.adventure?.totalDays || 0)) {
                reward = stampNotice(updates.engagement,now);
                if (isDuelWeek(now)) updates.duelWallet = stampWallet({...data,...updates},now,updates.engagement);
            }
        }
        if (updates) transaction.update(userRef, updates);
        if (change.includeWallet) return { reward, engagement:updates?.engagement || data.engagement, mistakeStats: updates?.mistakeStats || data.mistakeStats || {},
            duelWallet: updates?.duelWallet || data.duelWallet };
        return updates?.mistakeStats || data.mistakeStats || {};
    });
};
