import { shuffleWith } from './phrase-library.js';
import { selectQuizOptions } from '../constants/quizOptionRules.js';

export const ROUND = 60000, LIMIT = 10000, GUARD = 300, GOOD = 850, MISS = 2000;
export const damage = [7, 7, 10, 7, 7, 15];
export const difficulty = [
    { id:'warm', label:'暖身', accuracy:.5, ms:3400 },
    { id:'practice', label:'練習', accuracy:.65, ms:3000 },
    { id:'standard', label:'標準', accuracy:.75, ms:2450 },
    { id:'expert', label:'高手', accuracy:.9, ms:1650 }
];

// Independent shuffled decks, never repeat the last card at a cycle boundary.
export function createDeck(pool, random = Math.random) {
    const targets = pool.map(row => row.target);
    const playable = targets.filter(t => selectQuizOptions(t, targets).length === 4);
    if (playable.length < 2) throw new Error('可用單字不足，請先練習更多單字。');
    let cards = [], last;
    return () => {
        if (!cards.length) {
            cards = shuffleWith(playable, random);
            if (cards.at(-1) === last) cards.unshift(cards.pop());
        }
        last = cards.pop();
        const options = selectQuizOptions(last, shuffleWith(targets, random));
        return { target:last, options:shuffleWith(options, random) };
    };
}

export function planBot(draw, level, random = Math.random) {
    const { accuracy, ms } = typeof level === 'number' ? difficulty[level] : level;
    const actions = [];
    let at = 0;
    while (at < ROUND) {
        const q = draw();
        at += Math.round(ms * (.5 + random()));
        if (at >= ROUND) break;
        const correct = random() < accuracy;
        actions.push({ at, correct, word:q.target.word });
        at += correct ? GOOD : MISS;
    }
    return actions;
}

export function createFight(bot) {
    return { bot, cursor:0, hp:[100,100], streak:[0,0], best:[0,0], hits:[0,0], blocks:0,
        log:[], start:0, lock:null, pending:null, effects:[], now:0, ended:null };
}

export function move(side, streak, at) {
    const index = (streak - 1) % damage.length;
    return { side, at, streak, tier:index === 5 ? 2 : index === 2 ? 1 : 0, power:damage[index] };
}

// The engine owns one mutable match. Resolve attacks in timestamp order even
// after a late animation frame. Feedback locks out another strike for > GUARD.
export function answer(state, side, at, correct) {
    if (!correct) {
        state.streak[side] = 0;
        return;
    }
    state.hits[side]++;
    const streak = ++state.streak[side];
    state.best[side] = Math.max(streak, state.best[side]);
    const attack = move(side, streak, at);
    state.effects.push(attack);
    if (state.pending) {
        state.blocks++;
        attack.blocked = state.pending.blocked = at;
        state.pending = null;
    } else state.pending = attack;
}

export function land(state, at) {
    const target = 1 - state.pending.side;
    state.hp[target] = Math.max(0, state.hp[target] - state.pending.power);
    state.pending.landed = at;
    state.pending = null;
    if (!state.hp[target]) state.ended = at;
}

function submit(state, at, card, id) {
    const correct = card.target.id === id;
    answer(state, 0, at, correct);
    state.lock = { ...card, id, at, correct, elapsed:at-state.start,
        until:at + (correct ? GOOD : MISS), attack:correct ? state.effects.at(-1) : null };
    state.log.push(state.lock);
}

// The 300 ms boundary belongs to the defender. An attack submitted just
// before the bell can still land, but no new attacks start after the bell.
export function advance(state, now, card, id) {
    if (state.ended !== null) return;
    state.now = now;
    while (true) {
        const nextBot = state.bot[state.cursor]?.at;
        const ai = nextBot < ROUND ? nextBot : Infinity;
        const change = state.lock ? state.lock.until : state.start + LIMIT;
        const player = change < ROUND ? change : Infinity;
        const strike = state.pending ? state.pending.at + GUARD : Infinity;
        const at = Math.min(ai, player, strike);
        if (at > now) break;
        if (ai === at) {
            answer(state, 1, at, state.bot[state.cursor++].correct);
        } else if (player === at) {
            if (!state.lock) submit(state, at, card(), null);
            else {
                state.lock = null;
                state.start = at;
                card(true);
            }
        } else if (strike === at) {
            if (now === at && at < ROUND) break;
            land(state, at);
            if (state.ended !== null) return;
        } else break;
    }
    if (id !== undefined && !state.lock && now < ROUND && card().options.some(o => o.id === id))
        submit(state, now, card(), id);
    if (now >= ROUND && !state.pending) state.ended = ROUND;
    state.effects = state.effects.filter(a => now - a.at < 1200);
}
