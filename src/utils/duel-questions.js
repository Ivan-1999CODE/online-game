import { rivalDelay } from './duel-scoring.js';
import { rankDifficulty } from './duel-ranks.js';
import { normaliseEnglish, normaliseChineseMeaning, selectQuizOptions } from '../constants/quizOptionRules.js';
import { shuffleWith } from './phrase-library.js';

export function wordKey(item) {
    if (!item?.id || !normaliseEnglish(item.word) || !normaliseChineseMeaning(item.chinese)) return null;
    if (item.series === 'advanced' && Number(item.lesson) > 0) return 'advanced:' + Number(item.lesson) + ':' + item.id;
    if (item.series === 'phrases' || !/^(1|4)|單字|一字多義/.test(item.category || '')) return null;
    return 'main:' + item.id;
}

export const logItem = log => ({
    id: log.targetId, word: log.targetWord, chinese: log.targetChinese, series: log.targetSeries,
    lesson: log.targetLesson, category: log.targetCategory
});

// A timeout may update a known word, but never establishes that the player has used it.
export function soloPractice(data, result) {
    const practice = { ...data.duelPractice };
    const samples = [];
    for (const log of result.battleLog || []) {
        const key = wordKey(logItem(log));
        if (!key) continue;
        const previous = practice[key];
        const selected = !log.isTimeout && Boolean(log.selectedAnswer);
        const time = Math.floor(log.answeredAt ?? result.completedAtMs);
        practice[key] = {
            ...previous, at: time, selected, tried: selected || Boolean(previous?.tried),
            correct: log.isCorrect ? time : previous?.correct || 0,
            wrong: log.isCorrect ? previous?.wrong || 0 : time
        };
        if (result.completed && result.quizMode !== 'listening' && log.mode === 'en-ch') samples.push(log.isCorrect);
    }
    return { duelPractice: practice, soloSamples: [...samples.reverse(), ...(data.soloSamples || [])].slice(0, 20) };
}

export function personalPool(data, catalog) {
    const verified = new Set(data.correctWordIds || []);
    const credited = new Set([...(data.duelStudy?.learned || []), ...Object.values(data.duelStudy?.waiting || {}).flat()]);
    const words = new Map();
    for (const item of catalog) {
        const key = wordKey(item);
        if (!key) continue;
        const entry = data.duelPractice?.[key];
        const name = normaliseEnglish(item.word);
        const correct = verified.has(key) || Boolean(entry?.correct || (entry?.duelCorrect && credited.has(name)));
        if (!correct && !entry?.tried) continue;
        const prior = words.get(name);
        const mistakeId = item.series === 'advanced' ? key : item.id;
        const mistake = data.mistakeStats?.[mistakeId];
        const lastCorrect = Math.max(prior?.lastCorrect || 0, entry?.correct || 0, entry?.duelCorrect || 0);
        const lastWrong = Math.max(prior?.lastWrong || 0, entry?.wrong || 0, Date.parse(mistake?.lastWrongAt) || 0);
        const reviewed = Math.max(prior?.reviewed || 0, Date.parse(mistake?.familiarAt) || 0);
        const latest = Math.max(entry?.at || 0, entry?.duelAt || 0);
        const at = Math.max(prior?.at || 0, latest);
        const pending = Boolean(prior?.pending || (mistake?.count && mistake.reviewStatus !== 'familiar'));
        const target = prior && prior.at > latest ? prior.target : {
            id: mistakeId, key, word: item.word.trim(), chinese: item.chinese.trim(),
            ...(item.series === 'advanced' ? { source: 'advanced', lesson: item.lesson }
                : { source: 'main', gameUnitId: item.gameUnitId ?? null })
        };
        words.set(name, { target, at, lastCorrect, lastWrong, reviewed, pending, item:target===prior?.target?prior.item:item,
            correct: correct || Boolean(prior?.correct),
            priority: (pending || lastWrong > 0) && lastWrong >= lastCorrect && (!reviewed || reviewed < lastWrong) });
    }
    const pool = [...words.values()];
    const count = pool.filter(w => w.correct).length;
    return { pool, count, unlocked: count >= 10 || Boolean(data.duelUnlocked) };
}

export function buildDuelQuestions(pool, random = Math.random, {review = new Set(), recentGames = [], last = recentGames[0]?.words ?? []} = {}) {
    const shuffled = shuffleWith(pool, random);
    const frequency = new Map();
    for (const game of recentGames) {
        for (const word of game.words) frequency.set(word, (frequency.get(word) || 0) + 1);
    }
    const seen = row => frequency.get(normaliseEnglish(row.target.word)) || 0;
    const rareFirst = (a,b) => seen(a) - seen(b);
    shuffled.sort(rareFirst);
    const dated = shuffled.filter(w => w.at).sort((a, b) => b.at - a.at);
    const targets = shuffled.map(w => w.target);
    const questions = [];
    const tried = new Set();
    const recent = new Set(last.map(normaliseEnglish));
    let repeats = 0;
    const take = (rows, quota, fallback = false) => {
        for (const row of rows) {
            if (!quota || questions.length === 10) break;
            if (tried.has(row)) continue;
            const repeated = recent.has(normaliseEnglish(row.target.word));
            if (repeated && !fallback && repeats>=3) continue;
            tried.add(row);
            const options = selectQuizOptions(row.target, shuffleWith(targets, random));
            if (options.length < 4) continue;
            questions.push({ target: row.target, options: shuffleWith(options, random) });
            if (repeated) repeats++;
            quota--;
        }
    };
    take(shuffled.filter(w => w.priority), 2);
    take(shuffled.filter(w=>review.has(normaliseEnglish(w.target.word))), 3);
    if (!recentGames.length) take(shuffleWith(dated.slice(0, 20), random), 3);
    take(shuffled.filter(w => w.correct).sort((a, b) => rareFirst(a,b) || a.lastCorrect - b.lastCorrect), 2);
    take(shuffled, 10);
    take(shuffled.filter(w => w.priority), 10, true);
    take(shuffled, 10, true);
    return shuffleWith(questions, random);
}

// Keep quiz IDs in the format used by the regular solo battle log, including
// the original advanced lesson and the word's part of speech.
export function practicePool(pool, levels) {
    return pool.map(({target,item}) => {
        const {id,category} = item;
        const {word,chinese,lesson,source,gameUnitId} = target;
        const part = item.pos || item.part || '';
        return source === 'advanced' ? {id,word,chinese,part,lesson,series:'advanced',category:'advanced'}
            : {id,word,chinese,part,...levels[gameUnitId],category};
    });
}

export async function rankPractice(kind, pool, known, review, units, load, random = Math.random) {
    const items = new Map();
    const add = (item,desired) => {
        const key = normaliseEnglish(item.word);
        if (desired && wordKey(item) && !items.has(key) && items.size<10) items.set(key,item);
    };
    const mixed = shuffleWith(pool,random);
    if (kind === 'review') {
        for (const item of pool) add(item,review.has(normaliseEnglish(item.word)));
    } else {
        for (const unit of units) {
            const data = await load(unit);
            if (!data) throw Error('暫時無法載入課本，請再試一次。');
            for (const item of [...data.vocab,...data.polysemy]) add(item,!known.has(normaliseEnglish(item.word)));
            if (items.size===10) break;
        }
    }
    if (!items.size) throw Error(kind==='review' ? '今天的跨日複習已完成。' : '課本單字已全部答對，可以前往地圖挑戰進階單字。');
    for (const item of mixed) add(item,known.has(normaliseEnglish(item.word)));
    return [...items.values()];
}

export function rivalProbability(recent = [], solo = []) {
    const games = recent.slice(0, 5);
    const played = games.reduce((n,g)=>n+(g.totalQuestions ?? 10),0);
    const extra = solo.slice(0, Math.max(0, 20 - played));
    const count = played + extra.length;
    const hits = games.reduce((sum, a) => sum + a.correctCount, 0) + extra.filter(Boolean).length;
    const rate = count < 10 ? 0.6 : hits / count;
    const easy = !games.length || (games.length >= 2 && games.slice(0, 2).every(a => a.arenaScore != null ? a.arenaScore === 100 : a.correctCount < a.rivalCorrect));
    return Math.min(0.9, Math.max(0.1, rate - (easy ? 0.1 : 0.05)));
}

export function planOpponent(questions, tier, hero, recent, solo, random = Math.random) {
    if (tier == null) return prepareRival(questions, rivalProbability(recent, solo), hero, random);
    const { chance, pace } = rankDifficulty(tier);
    return prepareRival(questions, chance, null, random, pace);
}

export function prepareRival(questions, probability, hero, random = Math.random, pace = 1) {
    return questions.map(q => {
        const wrong = q.options.filter(o => o.id !== q.target.id);
        const answer = random() < probability ? q.target : wrong[Math.floor(random() * wrong.length)];
        return { ...q, rival: answer.id, delay: Math.min(9999, Math.round(rivalDelay(hero, random) * pace)) };
    });
}
