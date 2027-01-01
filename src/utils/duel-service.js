import { replayLive } from './arena-live.js';
import { scoredRow, totals } from './duel-scoring.js';
import { settleMastery, styleHero } from './hero-mastery.js';
import { trialAnswers } from './duel-trial.js';
import { studyUpdate, claimStudy, studyProgress, recoverStudy } from './duel-study.js';
import { advanceSeason, claimSeason } from './duel-season.js';
import { collection, doc, documentId, getDocs, query, runTransaction, where } from 'firebase/firestore';
import { normaliseEnglish } from '../constants/quizOptionRules.js';
import { getArenaRoundScore, isDuelWeek } from './arena-scoring.js';
import { arenaNow, applyStudyPromotion, publishRank } from './arena-session-service.js';
import { duelQualifies, recordCorrection, stamp, stampNotice } from './adventure.js';
import { applyMistakePractice } from './mistake-notebook.js';
import { coinPlan, drawPools, firstSecret, playerWallet, purchase, stampWallet, rewardReview, rewardDuel, rankRewards } from './duel-rewards.js';
import { rankAt, semester, seasonStats, settleRank, checkLegacyRank, reviewRank } from './duel-ranks.js';
import { personalPool } from './duel-questions.js';

export async function loadStandings(db, key) {
    const result = await getDocs(query(collection(db, 'duelLeaderboard'), where('seasonKey','==',key)));
    return result.docs.map(row => row.data()).filter(row => row.eligible !== false);
}

// Record a loss before showing the first question. Closing a tab or going offline
// needs no unload request. A completed match replaces this loss in one transaction.
export function reserveMatch(data, action, now) {
    const season = semester(now);
    const { eventId, seasonKey, previousId, score } = action;
    if (!isDuelWeek(now) || previousId !== data.duelStartId || (seasonKey && seasonKey !== season.key)) return null;
    const updates = { duelStartId:eventId };
    const record = { forfeit:true, seasonKey, at:now };
    if (seasonKey) {
        const prior = seasonStats(data, season);
        if (prior.score !== score || (prior.shields ?? 0) !== (action.shields ?? 0)
            || !!prior.pending !== !!action.pending) return null;
        const {stats,change} = settleRank(prior, {arenaScore:100, correctCount:0, forfeit:true});
        record.exitRanking = change;
        record.prior = prior;
        stats.forfeits = (prior.forfeits || 0) + 1;
        updates.duelSeasons = { ...data.duelSeasons, [seasonKey]:stats };
    } else updates.duelCasualForfeits = (data.duelCasualForfeits || 0) + 1;
    return { updates, record };
}

export function completeMatch(match, data, receipt, now) {
    if (!match.reserved && !receipt) return scoreMatch(match,data,now); // Older queued results
    if (!receipt?.forfeit || data.duelStartId !== match.id || match.seasonKey !== receipt.seasonKey) return null;
    const key = receipt.seasonKey;
    if (key && (key !== semester(now).key || key !== semester(match.at).key)) return null;
    // Another tab may have earned the held promotion during the reservation.
    // Keep its payout and protection, replacing only the provisional loss.
    const current = data.duelSeasons?.[key];
    const reserved = current?.beforeLearning && !receipt.prior?.beforeLearning
        ? checkLegacyRank(receipt.prior,studyProgress(data.duelStudy)) : receipt.prior;
    const prior = key && reserved.pending && current && !current.pending
        ? {...reserved,pending:false,shields:current.shields} : reserved;
    const base = key ? { ...data, duelSeasons:{...data.duelSeasons, [key]:prior} } : data;
    const outcome = scoreMatch(match,base,now);
    if (outcome) {
        outcome.updates.duelStartId = null;
        if (!key) outcome.updates.duelCasualForfeits = data.duelCasualForfeits - 1;
    }
    return outcome;
}

export async function loadPersonalPool(db, uid, data, cache, levels) {
    const keys = [...(data.correctWordIds || []), ...Object.keys(data.duelPractice || {})];
    const ids = [...new Set(keys.map(key => /^(?:main:|advanced:\d+:)([^/]+)$/.exec(key)?.[1])
        .filter(id => id && !cache.has(id)))];
    for (let index = 0; index < ids.length; index += 30) {
        const result = await getDocs(query(collection(db, 'vocabulary'), where(documentId(), 'in', ids.slice(index, index + 30))));
        result.forEach(snapshot => {
            const row = snapshot.data();
            const unit = Object.keys(levels).find(k => levels[k].book === Number(row.book) && levels[k].unit === row.unit);
            const chinese = row.chinese || row.details || row.definitions?.map(d => '[' + d.pos + '] ' + d.mean).join(' / ');
            if (typeof chinese === 'string' && typeof row.word === 'string') {
                cache.set(snapshot.id, { ...row, id: snapshot.id, chinese, gameUnitId: Number(unit) || null });
            }
        });
    }
    const result = personalPool(data, cache.values());
    if ((result.unlocked && !data.duelUnlocked) || !data.duelStudy?.recovered) {
        const ref = doc(db, 'users', uid);
        await runTransaction(db, async tx => {
            const current = (await tx.get(ref)).data();
            const verified = personalPool(current,cache.values());
            const updates = {};
            if (!current.duelUnlocked && verified.unlocked) updates.duelUnlocked = true;
            if (!current.duelStudy?.recovered) {
                const now = arenaNow();
                updates.duelStudy = recoverStudy(current,verified.pool,now);
                const {key} = semester(now);
                const prior = key && current.duelSeasons?.[key];
                const stats = checkLegacyRank(prior,studyProgress(updates.duelStudy));
                if (stats !== prior) {
                    updates.duelSeasons = {...current.duelSeasons,[key]:stats};
                    publishRank(tx,db,uid,current,key,stats);
                }
            }
            if (Object.keys(updates).length) tx.update(ref,updates);
        });
    }
    return result;
}

export function scoreMatch(match, data, now) {
    const { id, rows, opponent, rematch, at } = match;
    if (!id || !Number.isFinite(at) || !Number.isInteger(opponent) || opponent < 0 || opponent >= firstSecret
        || !Array.isArray(rows) || (!match.live && (rows.length !== 10 || new Set(rows.map(r => normaliseEnglish(r.target.word))).size !== 10))
        || rows.some(r => r.options.length !== 4 || !r.options.some(o => o.id === r.target.id)
            || (!match.live && !r.options.some(o => o.id === r.rival)) || (r.answer !== null && !r.options.some(o => o.id === r.answer)))) {
        throw new Error('對戰紀錄不完整，無法結算。');
    }
    if (!isDuelWeek(at) || !Number.isFinite(now) || at > now) return null;
    const correctCount = rows.filter(row => row.answer === row.target.id).length;
    const combat = match.live ? replayLive(rows, match.bot) : null;
    const rivalCorrect = combat?.rivalCorrect ?? rows.filter(row => row.rival === row.target.id).length;
    // Old pending submissions have no recorded player times. Preserve their original scoring.
    const timed = match.timed || rows.some(row => row.elapsed !== undefined);
    const scored = combat ? rows : timed ? rows.map(scoredRow) : rows;
    const old = playerWallet(data);
    const {heroMastery, mastery, idleReason} = settleMastery(data.heroMastery, old.owned, match.hero ?? old.hero,
        combat ? scored.map(r=>({target:r.target,id:r.answer})) : scored, combat?'combat':'classic');
    const attempt = { id, timestamp: new Date(at).toISOString(), mode: 'duel', scoringVersion: 2,
        ...(idleReason ? {arenaEligible:false, idleReason} : {}),
        completed: true, plannedQuestions: rows.length, totalQuestions: rows.length,
        ...(combat ? {live:true,...combat} : timed ? { ...totals(scored), bonusOnly: true } : { score: correctCount }),
        correctCount, rivalCorrect, opponent, rematch };
    // An active 0/10 is still a draw or loss for ranks and career history.
    // 300 / 200 / 100 remain the compatible outcome codes for rewards and rank.
    attempt.arenaScore = getArenaRoundScore(attempt);
    const zeroCorrect = !idleReason && correctCount === 0;
    const historyAttempt = zeroCorrect
        ? {...attempt, zeroCorrect:true, resultScore:attempt.arenaScore, arenaEligible:false, arenaScore:0}
        : attempt;
    const history = data.arenaHistory || {};
    if (history[id]) throw new Error('本場已結算。');
    const season = semester(at);
    const ranked = season.key && match.seasonKey === season.key && semester(now).key === season.key;
    const arenaHistory = { ...history, [id]: {...historyAttempt, ranked:Boolean(ranked)} };
    const answers = idleReason ? [] : scored.filter(row=>row.answer===row.target.id && row.target.source!=='phrases')
        .map(row=>({word:row.target.word,answeredAt:row.answeredAt}));
    arenaHistory[id].learnedWords = answers.map(a=>normaliseEnglish(a.word));
    const duelWallet = advanceSeason(rewardDuel(old, attempt, at),answers,true,at,now);
    const dailyCoins = duelWallet.coins - old.coins;
    const learning = {duelWallet,...(idleReason ? {} : studyUpdate(data.duelStudy,answers,at))};
    const ranking = ranked ? settleRank(seasonStats(data, season), attempt,
        studyProgress(learning.duelStudy || data.duelStudy)) : null;
    const promotion = !ranked && !match.seasonKey ? applyStudyPromotion(data,learning,at,now) : null;
    if (ranking && !idleReason) {
        rankRewards(duelWallet, rankAt(ranking.stats.score,ranking.stats.pending).index, ranking.change.newTier, !zeroCorrect);
        if (zeroCorrect) ranking.change.zeroCorrect = true;
        ranking.change.poolComplete = drawPools(duelWallet).covered;
    }
    const mistakeStats = { ...data.mistakeStats };
    const duelPractice = { ...data.duelPractice };
    for (const { target, answer } of rows) {
        const key = target.key || (target.source === 'advanced' ? target.id : 'main:' + target.id);
        duelPractice[key] = { ...duelPractice[key], duelAt: at, duelSelected: answer !== null,
            ...(answer === target.id ? { duelCorrect: at } : {}) };
        if (answer === target.id) continue;
        const previous = mistakeStats[target.id];
        const { key: practiceKey, ...word } = target;
        mistakeStats[target.id] = { ...previous, ...word, count: (previous?.count || 0) + 1,
            lastWrongAt: attempt.timestamp, reviewStatus: 'pending', familiarAt: null, lastPracticeCorrect: false };
    }
    return {
        updates: { arenaHistory,
            duelRecentGames: [{words: scored.map(row=>normaliseEnglish(row.target.word))},
                ...(data.duelRecentGames || []).slice(0,4)],
            mistakeStats, duelPractice, heroMastery, ...learning, lastDuelId: id, duelUnlocked: true,
            ...(ranked ? {duelSeasons: { ...data.duelSeasons, [season.key]: ranking.stats }} : {}),
            duelTrial: trialAnswers(data.duelTrial, at, rows.map(r => ({ word: r.target.word, correct: r.answer === r.target.id })), true) },
        recap: { ...match, ...arenaHistory[id], idleReason, mastery, rows: scored, corrected: [],
            ranking: ranking?.change ?? null, promotion,
            coinDetail: idleReason || zeroCorrect ? null : {
                ...coinPlan(old, 'duel', at, {points:attempt.arenaScore, perfect:correctCount === rows.length}),
                rank:duelWallet.coins - old.coins - dailyCoins
            },
            coins: duelWallet.coins - old.coins, tickets: duelWallet.tickets - old.tickets,
            unlocked: duelWallet.owned.filter(h => !old.owned.includes(h)) }
    };
}

// The full immutable question set lives outside the player document. Corrections have
// separate receipts, so even an old retry cannot overwrite a newer answer or purchase.
export async function commitDuel(db, uid, action) {
    if (!uid || !action.eventId) throw new Error('請重新登入。');
    const user = doc(db, 'users', uid);
    const receipt = doc(db, 'users', uid, 'duelEvents', action.eventId);
    const roll = Math.random();
    return runTransaction(db, async tx => {
        const data = (await tx.get(user)).data();
        const existing = (await tx.get(receipt)).data();
        if (existing && action.kind === 'correct') {
            const saved = await tx.get(doc(db, 'users', uid, 'duelEvents', action.matchId));
            return { data, recap: saved.data().recap };
        }
        if (existing && !(existing.forfeit && action.kind === 'finish')) return { data, ...existing };
        const now = arenaNow();
        let updates, record;
        if (action.kind === 'claimSeason') {
            const wallet = playerWallet(data);
            updates = claimSeason(wallet,action,now);
            if (!updates) return {data,stale:true};
            record = {kind:action.kind, id:action.id, seasonKey:action.seasonKey,
                at:now, spent:wallet.coins-updates.duelWallet.coins};
        } else if (action.kind === 'claimStudy') {
            const wallet = playerWallet(data);
            updates = claimStudy(data.duelStudy,wallet,action,now);
            if (!updates) return {data,stale:true};
            record = {kind:action.kind, id:action.id, at:now, earned:updates.duelWallet.coins-wallet.coins};
        } else if (action.kind === 'heroStyle' || action.kind === 'frogStyle') {
            const hero = action.kind === 'frogStyle' ? 0 : action.hero;
            if (!playerWallet(data).owned.includes(hero)) throw Error('請先取得這個角色。');
            updates = {heroMastery:styleHero(data.heroMastery, hero, action.option, action.value)};
            record = {kind:action.kind, at:now};
        } else if (action.kind === 'combatMastery') {
            const owned = action.borrowed ? [] : playerWallet(data).owned;
            const {heroMastery, mastery} = settleMastery(data.heroMastery, owned, action.hero, action.rows, 'combat');
            updates = {heroMastery};
            record = {kind:action.kind, at:now, mastery};
        } else if (action.kind === 'begin') {
            const reservation = reserveMatch(data,action,now);
            if (!reservation) return { data, closed:true };
            ({updates,record} = reservation);
        } else if (action.kind === 'finish') {
            if (action.match.id !== action.eventId) throw new Error('場次不符。');
            const outcome = completeMatch(action.match, data, existing, now);
            if (!outcome) return { data, closed: true };
            const { recap } = outcome;
            updates = outcome.updates;
            const day = duelQualifies(recap) ? stamp(data,recap.at) : {changed:false};
            if (day.changed) {
                updates.engagement = day.engagement;
                recap.studyReward = stampNotice(day.engagement,recap.at,now);
                updates.duelWallet = stampWallet({...data,...updates},recap.at,day.engagement);
            }
            record = { recap, stamped:day.changed };
        } else if (action.kind === 'correct') {
            const original = doc(db, 'users', uid, 'duelEvents', action.matchId);
            const recap = (await tx.get(original)).data()?.recap;
            if (!recap) throw new Error('請先完成並儲存這場對戰。');
            const row = recap.rows.findLast(q => q.target.id === action.id && q.answer !== action.id);
            if (!row || row.answer === action.id || !row.options.some(o => o.id === action.answer)) throw new Error('無效的訂正紀錄。');
            const isCorrect = action.answer === action.id;
            if (recap.corrected.includes(action.id)) return { data, recap };
            const result = { sessionId: action.eventId, completedAt: new Date(now).toISOString(),
                answers: [{ id: action.id, isCorrect }] };
            updates = { mistakeStats: applyMistakePractice(data.mistakeStats, result),
                duelTrial: trialAnswers(data.duelTrial, now, [{ word: row.target.word, correct: isCorrect }]) };
            if (isCorrect) {
                recap.corrected.push(action.id);
                if (!recap.idleReason) {
                    const before = playerWallet(data);
                    const finished = recap.rows.every(q => q.target.id === q.answer || recap.corrected.includes(q.target.id));
                    const fresh = !data.mistakeStats?.[action.id]?.lastPracticeCorrect;
                    const next = rewardReview(before, now, fresh, finished && !recap.zeroCorrect);
                    updates.engagement = recordCorrection(data,now,action.id);
                    if (finished && recap.correctCount < 5 && duelQualifies(recap)) {
                        const day = stamp({...data,...updates},now);
                        updates.engagement = day.engagement;
                        recap.correctedCheckIn = true;
                        if (day.changed) {
                            recap.studyReward = stampNotice(day.engagement,now);
                            Object.assign(next,stampWallet({...data,duelWallet:next},now,day.engagement));
                        }
                    }
                    updates.duelWallet = next;
                    if (finished && !recap.zeroCorrect) recap.reviewCoins = next.coins - before.coins;
                    const key = semester(now).key;
                    const bonus = finished && reviewRank(recap,key,data.duelSeasons?.[key],studyProgress(data.duelStudy));
                    if (bonus) {
                        // Another tab may be playing. Its settlement restores the
                        // reserved balance, so carry the correction into that copy too.
                        if (data.duelStartId) {
                            const ref = doc(db,'users',uid,'duelEvents',data.duelStartId);
                            const held = (await tx.get(ref)).data();
                            if (held?.forfeit && held.seasonKey === key) {
                                const restored = reviewRank(recap,key,held.prior,studyProgress(data.duelStudy));
                                if (restored) tx.update(ref,{prior:restored.stats});
                            }
                        }
                        recap.reviewRank = bonus.change;
                        updates.duelSeasons = {...data.duelSeasons,[key]:bonus.stats};
                        rankRewards(next,bonus.tier,bonus.newTier,!recap.zeroCorrect);
                        publishRank(tx,db,uid,data,key,bonus.stats);
                    }
                    recap.tickets = (recap.tickets || 0) + next.tickets - before.tickets;
                    recap.unlocked = [...recap.unlocked, ...next.owned.filter(id => !before.owned.includes(id))];
                }
                tx.update(original, { recap });
            }
            record = { ...result, matchId: action.matchId, answer: action.answer };
            tx.update(user, updates);
            tx.set(receipt, record);
            return { data: { ...data, ...updates }, recap };
        } else {
            const result = purchase(playerWallet(data), action, now, () => roll);
            if (!result) return { data, stale: true };
            const { duelWallet, ...receiptDetails } = result;
            updates = { duelWallet };
            record = { ...action, at: now, ...receiptDetails };
        }
        if (updates.duelSeasons) {
            const key = semester(now).key;
            const stats = updates.duelSeasons[key];
            publishRank(tx,db,uid,data,key,stats);
        }
        tx.update(user, updates);
        tx.set(receipt, record);
        return { data: { ...data, ...updates }, ...record };
    });
}
