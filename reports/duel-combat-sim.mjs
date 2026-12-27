// 離線試算。無真人資料、網路請求或正式遊戲相依性。
import assert from 'node:assert/strict';

const damage = [5, 5, 8, 5, 5, 12];
function attacks([accuracy, meanMs], duration, wrongMs, random) {
    const queue = [];
    let streak = 0;
    let time = 0;
    while (true) {
        time += meanMs * (0.5 + random());
        if (time > duration) return queue;
        if (random() < accuracy) {
            queue.push({ time, hit: damage[streak++ % damage.length] });
            time += 300;
        } else {
            streak = 0;
            time += wrongMs;
        }
    }
}

function fight(left, right, windowMs) {
    let a = 100, b = 100, i = 0, j = 0, blocks = 0;
    while ((i < left.length || j < right.length) && a > 0 && b > 0) {
        const t1 = left[i]?.time ?? Infinity;
        const t2 = right[j]?.time ?? Infinity;
        if (Math.abs(t1 - t2) <= windowMs) {
            blocks++;
            i++;
            j++;
        } else if (t1 < t2) {
            b -= left[i++].hit;
        } else {
            a -= right[j++].hit;
        }
    }
    return { a: Math.max(0, a), b: Math.max(0, b), blocks };
}

const punch = time => ({ time, hit: 5 });
assert.deepEqual(fight([punch(0)], [punch(300)], 300), { a:100, b:100, blocks:1 });
assert.deepEqual(fight([punch(0)], [punch(301)], 300), { a:95, b:95, blocks:0 });
assert.deepEqual(fight([punch(0), punch(400)], [punch(150)], 300), { a:100, b:95, blocks:1 });
assert.deepEqual(fight([{time:20, hit:100}], [punch(500)], 300), { a:100, b:0, blocks:0 });
assert.deepEqual(attacks([1,1000], 7500, 2000, () => 0.5).map(e => e.hit), damage);

function simulate(left, right, seconds, windowMs, wrongMs) {
    let seed = 48911;
    const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    const games = 10000;
    let wins = 0, losses = 0, kos = 0, blocks = 0;
    for (let k = 0; k < games; k++) {
        const run = side => attacks(side, seconds * 1000, wrongMs, random);
        const result = fight(run(left), run(right), windowMs);
        wins += result.a > result.b;
        losses += result.a < result.b;
        kos += result.a === 0 || result.b === 0;
        blocks += result.blocks;
    }
    const pct = count => (100 * count / games).toFixed(1) + '%';
    return { seconds, windowMs, wrongMs, blocks: (blocks/games).toFixed(2), ko: pct(kos),
        leftWin: pct(wins), rightWin: pct(losses), draw: pct(games-wins-losses) };
}

const standard = [0.8, 2500];
const learner = [0.6, 3000];
const guesses = [0.25, 250];
console.table([200,300,500].map(ms => simulate(standard, standard, 75, ms, 2000)));
console.table([1300,2000].map(ms => simulate(learner, guesses, 75, 300, ms)));
