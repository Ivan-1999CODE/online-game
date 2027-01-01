// Simulate 20 weeks of five ranked games on each of five school days.
import { createSeededRandom } from '../src/utils/phrase-library.js';
import { duelPoints, rivalDelay } from '../src/utils/duel-scoring.js';
import { ranks, rankAt, rankDifficulty, seasonStats, settleRank } from '../src/utils/duel-ranks.js';
const random = createSeededRandom(1337);
for (const [accuracy,seconds] of [[.6,5],[.8,3.5],[.9,2.5],[.97,1.7]]) {
    const scores = [];
    for (let i=0; i<250; i++) {
        let stats = seasonStats({},{title:'Trial'});
        for (let j=0; j<500; j++) {
            const {chance,pace} = rankDifficulty(rankAt(stats.score).index);
            let mine = 0, rival = 0, correctCount = 0;
            for (let q=0; q<10; q++) {
                if (random()<accuracy) {
                    correctCount++;
                    mine += duelPoints(true,seconds * 1000 * (.6 + random() * .8));
                }
                if (random()<chance) rival += duelPoints(true,Math.min(9999,Math.round(rivalDelay(null,random)*pace)));
            }
            const attempt = { correctCount, arenaScore:200 + 100 * Math.sign(mine-rival) };
            stats = settleRank(stats,attempt,ranks.at(-1)).stats; // Score-only simulation with all learning goals met.
        }
        scores.push(stats.score);
    }
    scores.sort((a,b)=>a-b);
    console.log({accuracy, seconds, median:scores[124], rank:rankAt(scores[124]).label,
        legends:scores.filter(s=>rankAt(s).next===null).length});
}
