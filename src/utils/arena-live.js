import { advance, createDeck, createFight, planBot, ROUND, GUARD, GOOD } from './duel-combat.js';

// Start with the same review-aware deck as the classroom quiz. Refill from
// the rest of the pool first, then allow a new cycle on small accounts.
export function liveGame({hero,opponent,scene,heroStyle,questions,pool,difficulty}) {
    const first = new Set(questions.map(q=>q.target.id));
    const draw = createDeck(pool);
    const queue = [...questions];
    let question = queue.shift();
    const passed = new Set();
    const card = next => {
        if (!next) return question;
        if (!queue.length) {
            let candidate = draw();
            while (first.has(candidate.target.id) && !passed.has(candidate.target.id)) {
                passed.add(candidate.target.id);
                candidate = draw();
            }
            if (candidate.target.id===question.target.id) candidate=draw();
            queue.push(candidate);
        }
        question = queue.shift();
        return question;
    };
    let nextBot=0;
    const bot = planBot(()=>questions[nextBot++ % questions.length],{accuracy:difficulty.chance,ms:2450*difficulty.pace})
        .map(({at,correct})=>({at,correct}));
    return {ids:[hero,opponent],scene,heroStyle,card,state:createFight(bot)};
}

export function liveReceipt(game,state,at) {
    const {questions,pool,difficulty,...match}=game;
    const rows=state.log.map(({target,options,id,elapsed,at:t})=>({
        target,options,answer:id,elapsed,t,answeredAt:at-(state.ended-t)
    }));
    return {...match,at,rows,bot:state.bot};
}

// Recompute damage from timed actions, including blocks and the final strike.
// Neither client-submitted scores nor the animation frame rate decide a win.
export function replayLive(rows,bot) {
    const invalid=()=>{throw Error('即時對戰紀錄不完整。');};
    if (!Array.isArray(bot) || bot.length>60 || !rows.length || rows.length>Math.ceil(ROUND/GOOD)) invalid();
    if (bot.some(({at,correct},i)=>!Number.isInteger(at)||at<=0||at>=ROUND||
        typeof correct!=='boolean'||(i && at<=bot[i-1].at+GUARD))) invalid();
    const state=createFight(bot);
    let index=0;
    const card=next=>rows[next?++index:index] ?? rows.at(-1);
    for (const [i,r] of rows.entries()) {
        if (!Number.isInteger(r.t) || r.t<state.now || r.t>=ROUND) invalid();
        advance(state,r.t,card,r.answer===null?undefined:r.answer);
        const entry=state.log[i];
        if (!entry || entry.id!==r.answer || entry.at!==r.t || entry.elapsed!==r.elapsed) invalid();
    }
    advance(state,ROUND+GUARD+1,card);
    if (state.ended==null || state.log.length!==rows.length) invalid();
    return {score:state.hp[0],rivalScore:state.hp[1],rivalCorrect:state.hits[1],
        blocks:state.blocks,knockout:state.hp.includes(0)};
}
