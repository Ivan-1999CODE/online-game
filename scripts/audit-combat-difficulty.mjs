// Run with node scripts/audit-combat-difficulty.mjs. No student records or network.
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {createSeededRandom} from '../src/utils/phrase-library.js';
import {personalPool} from '../src/utils/duel-questions.js';
import {advance, createDeck, createFight, difficulty, GUARD, LIMIT, planBot, ROUND} from '../src/utils/duel-combat.js';
import {settleMastery} from '../src/utils/hero-mastery.js';

const games = 5000, seed = 10602;
const profiles = [
    ['快速亂猜',.25,250], ['慢答',.8,5000], ['慢答含逾時',.8,8000],
    ['初學',.6,5000], ['熟悉中',.7,4000], ['穩定',.8,3500],
    ['熟練',.9,2500], ['快速熟練',.97,1700]
];
// Same 30 words as the local trial. Cache independent player and bot decks.
const catalog = JSON.parse(readFileSync(new URL('../data.json',import.meta.url),'utf8'))
    .map((row,i)=>({...row,id:'local-'+i})).filter(w=>/^1/.test(w.category)).slice(0,30);
const {pool} = personalPool({correctWordIds:catalog.map(w=>'main:'+w.id)},catalog);
assert.equal(pool.length,30);
const random = createSeededRandom(seed);
function deck() {
    const draw = createDeck(pool,random);
    return Array.from({length:80},()=>draw());
}
const decks = Array.from({length:100},()=>[deck(),deck()]);
// Each side uses at most 80 cards and two rolls per card. Reserve a full
// block before taking the next seed from this same generator.
function nextSeed() {
    const value = Math.floor(random()*2**32);
    for (let i=0;i<160;i++) random();
    return value;
}
const trials = Array.from({length:games},(_,i)=>({
    decks:decks[i%decks.length], playerSeed:nextSeed(), botSeed:nextSeed()
}));

function run([name,accuracy,ms],level,{decks:[player,bot],playerSeed,botSeed}) {
    // Restart both random streams for every difficulty. Only the opponent changes.
    let i = 0, j = 0;
    const rng = createSeededRandom(playerSeed);
    const state = createFight(planBot(()=>bot[j++],level,createSeededRandom(botSeed)));
    const card = next=>player[next ? ++i : i];
    while (state.ended === null) {
        const start = state.lock?.until ?? state.start;
        const delay = Math.round(ms*(.5+rng()));
        const at = start+Math.min(delay,LIMIT);
        if (at>=ROUND) {
            advance(state,ROUND+GUARD+1,card);
            break;
        }
        const {target,options} = player[i+Number(!!state.lock)];
        const roll = rng();
        const choice = name==='快速亂猜' ? options[Math.floor(roll*4)]
            : roll<accuracy ? target : options.find(o=>o.id!==target.id);
        advance(state,at,card,delay>=LIMIT ? undefined : choice.id);
    }
    assert.ok(state.ended!==null && state.log.length>0);
    return state;
}

const results = [];
const pct = (n,d)=>Number((100*n/d).toFixed(1));
for (const profile of profiles) {
    const [name,accuracy,ms] = profile;
    for (const [level,d] of difficulty.entries()) {
        let wins=0, draws=0, hits=0, questions=0, valid=0;
        for (const trial of trials) {
            const {hp,log,hits:[correct]} = run(profile,level,trial);
            wins += hp[0]>hp[1];
            draws += hp[0]===hp[1];
            hits += correct;
            questions += log.length;
            valid += !settleMastery({},[0],0,log,'combat').mastery.reason;
        }
        results.push({name,accuracy,ms,opponent:d.label,wins,draws,hits,questions,valid,
            winPct:pct(wins,games),drawPct:pct(draws,games),answerPct:pct(hits,questions),
            validPct:pct(valid,games)});
    }
}
console.table(results.map(({name,opponent,winPct,drawPct,answerPct,validPct})=>
    ({name,opponent,winPct,drawPct,answerPct,validPct})));
writeFileSync(new URL('../reports/combat-difficulty.json',import.meta.url),
    JSON.stringify({seed,games,words:pool.length,difficulty,results},null,2)+'\n');
