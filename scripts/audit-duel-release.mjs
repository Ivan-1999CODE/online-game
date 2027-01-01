// Offline consistency check. Run after building. No Firebase credentials or requests.
import {readFileSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {heroes,firstRank,drawTable} from '../src/utils/duel-rewards.js';
import {moves} from '../src/utils/duel-moves.js';
import {masteryThemes} from '../src/utils/mastery-themes.js';
import {seasonHeroes,firstSeasonHero,starHero,starName} from '../src/utils/duel-season.js';
import {ranks} from '../src/utils/duel-ranks.js';
const read=path=>readFileSync(path,'utf8');
assert.equal(firstRank+ranks.length,firstSeasonHero);
assert.equal(heroes[starHero],starName);
assert.deepEqual(heroes.slice(firstSeasonHero).filter((_,i)=>i+firstSeasonHero!==starHero),seasonHeroes.map(h=>h.name));
for(const hero of seasonHeroes) assert.equal(heroes[hero.id],hero.name);
assert.deepEqual(moves.map(x=>x.name),heroes);
assert.deepEqual(masteryThemes.map(x=>x.name),heroes);
assert.equal(new Set(heroes).size,heroes.length);
assert.equal(drawTable.reduce((sum,d)=>sum+d.weight,0),100);
const table=(path)=>read(path).split('\n').filter(s=>s.startsWith('| ')).slice(1,1+heroes.length)
    .map(s=>s.split('|').slice(1,-1).map(cell=>cell.trim()));
const mastery=table('reports/hero-mastery.md');
const audio=table('reports/duel-victory-sounds.md');
const list=read('src/utils/audio.js').match(/export const victoryClips = \[([^\]]+)\]/)[1];
const files=Array.from(list.matchAll(/'([a-z0-9]+)'/g),m=>m[1]+'.mp3');
assert.equal(new Set(files).size,heroes.length);
for (const [i,hero] of heroes.entries()) {
    assert.deepEqual(mastery[i],[hero,...masteryThemes[i].rewards.map(r=>r.name)]);
    assert.equal(audio[i][0],hero);
    assert.ok(audio[i][1].includes('/'+files[i]+')'),hero+' '+files[i]);
    const file='public/audio/victory/'+files[i];
    assert.deepEqual(readFileSync('dist/'+file.slice(7)),readFileSync(file));
}
const bundle=readdirSync('dist/assets').filter(s=>s.endsWith('.js')).map(s=>read('dist/assets/'+s)).join('\n');
for(const flag of ['/__friends','english-quest-duel-v1-','combat-prompt-label','duoA','duoB'])
    assert.ok(!bundle.includes(flag),flag+' must stay in local trial');
assert.ok(bundle.includes('賽季任務'));
console.log({heroes:heroes.length,mastery:mastery.flat().length-heroes.length,audio:files.length,
    externalSources:audio.filter(row=>row[2].includes('https://')).length,
    seasonal:seasonHeroes.length,trialMarkersInBuild:0,drawWeights:100});
