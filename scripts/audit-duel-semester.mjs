// A repeatable play pattern, not a forecast of student behaviour.
import assert from 'node:assert/strict';
import { ARENA_DAY_MS, DUEL_START, arenaWeekRange } from '../src/utils/arena-scoring.js';
import { wallet, reward, rewardDuel, rewardReview, purchase, drawPools, firstSecret, firstRank, legend, shardCost } from '../src/utils/duel-rewards.js';
import { createSeededRandom } from '../src/utils/phrase-library.js';

const random = createSeededRandom(10602);
const weeks = [];
let viaStudy = 0;
for (let student = 0; student < 1000; student++) {
    let w = wallet();
    let collected = false;
    for (let day = 0; day < 140; day++) {
        const at = DUEL_START + day * ARENA_DAY_MS;
        const week = arenaWeekRange(at).startMs;
        // One solo run per day for the secret collection, including weekends.
        w = reward(w, 'solo', at, { hits: 8 });
        if (day % 7 >= 5) continue;
        for (const [correctCount, corrected] of [[10,0],[8,1],[8,1],[7,1],[7,2]]) {
            const hadLegend = w.owned.includes(legend);
            w = rewardDuel(w, { correctCount, rivalCorrect: 8, opponent: 1,
                arenaScore: 200 + 100 * Math.sign(correctCount - 8) }, at);
            if (!hadLegend && w.owned.includes(legend)) viaStudy++;
            // Correct half of the ten missed questions per school day.
            for (let i = 0; i < corrected; i++) {
                w = rewardReview(w, at, true, false);
            }
            while ((w.tickets || w.shards >= shardCost) && !drawPools(w).covered) {
                const kind = w.tickets ? 'draw' : 'shards';
                w = purchase(w, { kind, week, revision: w.revision }, at, random).duelWallet;
            }
            if (!collected && w.owned.filter(id => id < firstSecret).length === firstSecret) {
                collected = true;
                weeks.push(Math.floor(day / 7) + 1);
            }
        }
    }
    assert.equal(w.correct, 4000);
    assert.equal(w.owned.length, firstRank);
}
weeks.sort((a,b) => a-b);
console.log({ students: weeks.length, medianBaseWeek: weeks[499], viaStudy, allHeroesByWeek20: weeks.length });
