// Vite's isolated "duel" dev mode only. No Firebase app, credentials or network backend.
import main from '../data.json';
import advanced from '../data_advanced.json';
import { openDB } from 'idb';
import { semester, seasonStats } from '../src/utils/duel-ranks.js';
import { TRIVIA_CARDS } from '../src/constants/triviaData.js';
import { trialPlayer } from '../src/utils/friend-profiles.js';
import { heroes } from '../src/utils/duel-rewards.js';
import { seasonStatus } from '../src/utils/duel-season.js';
import { ARENA_DAY_MS, arenaDateKey, arenaWeekRange } from '../src/utils/arena-scoring.js';
import { normaliseEnglish } from '../src/constants/quizOptionRules.js';

const books = import.meta.glob('../data_book*.json', { eager: true, import: 'default' });
const vocabulary = [
    ...main.map(row => ({ book: 1, unit: '1-3', ...row })),
    ...Object.values(books).flat(),
    ...advanced.flatMap(({ words, lesson }) => words.map(row => ({ ...row, lesson, series: 'advanced', category: 'advanced' })))
].map((row, i) => ({ ...row, id: 'local-' + i }));

const student = trialPlayer(location.search);
const demoWords = [...new Set(vocabulary.filter(v=>/^1/.test(v.category)).slice(0,30).map(v=>normaliseEnglish(v.word)))];
const allHeroes = heroes.map((_,i)=>i);
const featured = {mastery:1,banana:1,shield:2}[student];
const frogStart = { frog:200, frog29:29, frog59:59, frog199:199 }[student];
const season = semester(Date.now());
const trialRanks = {rank:[1999,100,40],climb:[1990,85,28],gate:[2000,85,28],promote:[2000,100,39]};
const [rankScore,wordCount,reviewCount] = trialRanks[student] || [];
const rankWords = [...new Map(vocabulary.filter(v=>/^1/.test(v.category) && v.chinese)
    .map(v=>[normaliseEnglish(v.word),v])).entries()].slice(0,wordCount);
const spellings = rankWords.map(([word])=>word);
const goals = seasonStatus({owned:[],coins:0},Date.now()).goals;
const storage = 'english-quest-duel-v1-' + student;
const uid = 'student-' + student;
const demo = { uid, displayName: /^album[AB]$/.test(student) ? '本機試玩 '+student.at(-1) : '本機試玩', email: 'trial@example.invalid' };
const observers = new Set();
export const auth = { currentUser: new URLSearchParams(location.search).has('signedout') ? null : demo };
export const db = {}, googleProvider = {}, browserPopupRedirectResolver = {};
function setTrialUser(user) {
    auth.currentUser = user;
    for (const notify of observers) notify(user);
}
export const signInWithPopup = async () => {
    setTrialUser(demo);
    return {user:demo};
};
export const signOut = async () => setTrialUser(null);
export function onAuthStateChanged(_, fn) {
    observers.add(fn);
    const timer = setTimeout(() => fn(auth.currentUser), 0);
    return () => { clearTimeout(timer); observers.delete(fn); };
}
document.title = '本機試玩｜英雄競技場';
const weekStart = arenaWeekRange(Date.now()).startMs;
const studyDates = Array.from({length:5}, (_,i)=>arenaDateKey(weekStart + i*ARENA_DAY_MS))
    .filter(date=>date<=arenaDateKey(Date.now()));
const bonusDates = [12,11,5,4].map(n=>arenaDateKey(weekStart-n*ARENA_DAY_MS));
const starDates = Array.from({length:140},(_,i)=>arenaDateKey(weekStart-(140-i)*ARENA_DAY_MS));
const initial = {
    ...(rankScore && season.key ? Object.fromEntries([3150,2080,2080,1820,1480].map((score,i) =>
        ['duelLeaderboard/demo-' + i, {userId:'demo-' + i, seasonKey:season.key, score, maskedName:['星○熊','抹○兔','海○鯨','小○虎','奶○貓'][i]}])) : {}),
    ['users/' + uid]: {
        ...(student==='duoA' ? {
            heroMastery:{0:{count:200,frame:'orbit',entrance:true}},
            duelWallet:{hero:0,owned:[0],seen:[0],cosmetics:['mint'],palettes:{0:'mint'}}
        } : student==='duoB' ? {
            heroMastery:{1:{count:75,frame:'still',entrance:false}},
            duelWallet:{hero:1,owned:[0,1],seen:[0,1],cosmetics:['berry'],palettes:{1:'berry'}}
        } : {}),
        ...(featured ? {
            heroMastery:Object.fromEntries(allHeroes.map(id=>[id,{count:
                student==='banana' && id===1 ? 29 : student==='shield' && id===2 ? 59 : 200}])),
            duelWallet:{hero:featured,owned:allHeroes,seen:allHeroes}
        } : {}),
        ...(frogStart ? {heroMastery:{0:{count:frogStart}}} : {}),
        ...(['packs','shine','daily','albumA','albumB'].includes(student) ? {
            // Local previews only. Each ticket still goes through the normal claim transaction.
            adventureBook:{version:2,firstWeek:weekStart,credits:Array.from({length:['daily','albumA','albumB'].includes(student)?16:12},(_,i)=>({
                key:'demo-pack-'+i,choice:i>=8,sourceLabel:'本機卡包試玩'
            }))},
            triviaReading:{week:weekStart,ids:student==='packs'?[0,26,62,116,145,176].map(i=>TRIVIA_CARDS[i].id):[]}
        } : {}),
        ...(student === 'vista' ? {
            duelWallet:{hero:23,owned:[0,1,23],seen:[0,1,6,8,23],coins:500,tickets:2}
        } : {}),
        ...(student === 'album' ? {
            heroMastery:{0:{count:29},1:{count:12},2:{count:7},6:{count:3}},
            duelWallet:{hero:0,owned:[0,1,2,4,6,8,23],seen:[0,1,2,4,6,8,13,15,23],games:51,wins:19,coins:180,tickets:2}
        } : {}),
        studentName: demo.displayName, levelRecords: {}, avgAccuracy: 0, totalSessions: 0, trialHistory: [],
        grades: { S: 0, A: 0, B: 0, C: 0, D: 0 }, arenaTierProgress: { currentTier: 'wood', highestTier: 'wood' },
        correctWordIds: vocabulary.filter(v => /^1/.test(v.category)).slice(0, student === 'new' ? 0 : student === 'nine' ? 9 : 30)
            .map(row => 'main:' + row.id),
        ...(['weekly','bonus'].includes(student) ? {
            mistakeStats:Object.fromEntries(vocabulary.slice(0,5).map(({id,word,chinese})=>
                [id,{word,chinese,source:'main',gameUnitId:1,count:1,reviewStatus:'pending'}])),
        } : {}),
        ...(student === 'weekly' ? {
            arenaTierProgress:{currentTier:'platinum',highestTier:'diamond'},
            engagement:{version:3, adventure:{dates:studyDates, totalDays:studyDates.length,
                lastDate:studyDates.at(-1), currentStreak:studyDates.length, bestStreak:studyDates.length}},
            weeklyArenaResults:{previous:{weekStart:weekStart-7*ARENA_DAY_MS,participated:true,rewardCount:1,rank:1}},
            arenaHistory:Object.fromEntries(studyDates.map((date,i)=>['demo'+i,{id:'demo'+i,completed:true,
                timestamp:date+'T00:00:00+08:00',mode:i%2?'duel':'solo',rank:i%2?'':i?'B':'S',
                totalQuestions:10,correctCount:i?8:10,learnedWords:demoWords.slice(i*4,i*4+(i?8:10))}]))
        } : {}),
        ...(['bonus','stars'].includes(student) ? {
            engagement:{version:3,adventure:student==='bonus'
                ? {dates:bonusDates,totalDays:4,lastDate:bonusDates.at(-1),bestStreak:2,currentStreak:2}
                : {dates:starDates,totalDays:140,lastDate:starDates.at(-1),bestStreak:140,currentStreak:140}},
            adventureBook:{version:2,firstWeek:weekStart,credits:[]}
        } : {}),
        ...(student === 'season' && goals.length ? {
            duelWallet:{coins:800,correct:0,missions:{key:season.key,correct:goals[0].target,
                games:goals[2].open?goals[2].target-1:0}},
            heroMastery:{0:{count:30,frame:'still'}}
        } : {}),
        ...(student === 'market' ? {
            duelWallet:{hero:0,owned:[0,1,2,18,23],seen:[0,1,2,6,8,13,15,17,18,23],coins:4000,tickets:2},
            duelStudy:{learned:demoWords.slice(0,5),waiting:{[arenaDateKey(Date.now()-ARENA_DAY_MS)]:demoWords.slice(5)}}
        } : {}),
        ...(student === 'shop' ? { duelWallet: { coins: 1000, tickets: 2, seen: [0, 6, 8, 13, 15, 17] } } : {}),
        ...(rankScore && season.key ? {
            correctWordIds:rankWords.map(([,row])=>'main:'+row.id),
            duelStudy:{learned:spellings.slice(0,reviewCount),
                waiting:{[arenaDateKey(Date.now()-ARENA_DAY_MS)]:spellings.slice(reviewCount)}},
            duelSeasons: { [season.key]: { ...seasonStats({},season), score:rankScore, peak:rankScore, pending:rankScore===2000,
                wins:63, draws:12, losses:42, best:5, correct:920 } },
            duelWallet: { hero:26, tickets:1, coins:300, owned:[0,23,24,25,26], seen:[0,23,24,25,26] }
        } : {}),
        ...(student === 'shards' ? { duelWallet: {
            coins: 600, tickets: 8, shards: 4, duplicates: 4, corrections: 29,
            correct: 3992, studyCorrect: 4992, games: 499, wins: 220, nine: 170, perfect: 99,
            owned: [0,1,2,3,4,5,6,7,8,9,10,11,12,13,15,17,18],
            seen: Array.from({ length: 19 }, (_,i) => i)
        } } : {})
    },
    'meta/advanced': { totalLessons: advanced.length }
};
// A tab can still see stale localStorage after acquiring the Web Lock. Read
// the last committed version from IndexedDB before starting the next write.
// Keep existing local profiles and the localStorage mirror used by trial tools.
const profiles = openDB('english-quest-duel-trial',1,{
    upgrade(database) { database.createObjectStore('profiles'); }
});
const read = () => JSON.parse(localStorage.getItem(storage) || JSON.stringify(initial));
async function latest() {
    const saved = await (await profiles).get('profiles',storage);
    const local = read();
    return saved && saved.version > (local.version || 0) ? saved : local;
}
export const doc = (_, ...path) => path.join('/');
export const collection = (_, name) => ({ name, filters: [] });
export const documentId = () => 'id';
export const where = (field, op, value) => ({ field, op, value });
export const query = (ref, ...filters) => ({ ...ref, filters });
export class FieldPath { constructor(...parts) { this.parts = parts; } }
export const serverTimestamp = () => ({ millis: Date.now() });
function snapshot(path, row) {
    return { id: path.split('/').at(-1), exists: () => Boolean(row), data() {
        if (!row) return undefined;
        const value = structuredClone(row);
        if (value.arenaClock) value.arenaClock.toMillis = () => value.arenaClock.millis;
        return value;
    } };
}
export const getDoc = async path => snapshot(path, (await latest())[path]);
export const getDocFromServer = getDoc;
export function onSnapshot(path, options, next) {
    let active = true;
    const notify = async () => {
        const rows = await latest();
        if (active) next({...snapshot(path,rows[path]),metadata:{fromCache:false,hasPendingWrites:false}});
    };
    const changed = event => { if (event.key === storage) notify(); };
    window.addEventListener('storage',changed);
    window.addEventListener(storage,notify);
    notify();
    return () => {
        active = false;
        window.removeEventListener('storage',changed);
        window.removeEventListener(storage,notify);
    };
}
export async function getDocs({ name, filters }) {
    const rows = name === 'vocabulary' ? vocabulary : Object.entries(await latest())
        .filter(([path]) => path.split('/').length === 2 && path.startsWith(name + '/'))
        .map(([path, data]) => ({ ...data, id: path.split('/')[1] }));
    const docs = rows.filter(row => filters.every(({ field, op, value }) =>
        op === 'in' ? value.includes(row[field]) : row[field] === value)).map(row => snapshot(row.id, row));
    return { docs, forEach: fn => docs.forEach(fn), size: docs.length, empty: !docs.length };
}
export function runTransaction(_, handler, grantTrial=true) {
    return navigator.locks.request(storage, async () => {
        const rows = await latest();
        // One complimentary draw for the existing local playtester, including saved profiles.
        const player = rows['users/' + uid];
        if (grantTrial && student === 'ready' && player?.trialDrawGranted && !player.trialPairGranted) {
            const wallet = player.duelWallet || {};
            player.duelWallet = { ...wallet, tickets: (wallet.tickets || 0) + 2, revision: (wallet.revision || 0) + 1 };
            player.trialPairGranted = true;
        }
        if (grantTrial && student === 'ready' && player && !player.trialDrawGranted) {
            const wallet = player.duelWallet || {};
            player.duelWallet = { ...wallet, tickets: (wallet.tickets || 0) + 1, revision: (wallet.revision || 0) + 1 };
            player.trialDrawGranted = true;
            player.trialPairGranted = true;
        }
        const tx = {
            get: async path => snapshot(path, rows[path]),
            set(path, updates, options) {
                rows[path] = options?.merge ? { ...rows[path], ...updates } : updates;
            },
            update(path, updates, value) {
                if (updates instanceof FieldPath) {
                    const keys = [...updates.parts];
                    const leaf = keys.pop();
                    const target = keys.reduce((obj, k) => obj[k] ??= {}, rows[path]);
                    target[leaf] = value;
                } else tx.set(path, updates, { merge: true });
            }
        };
        const result = await handler(tx);
        rows.version = (rows.version || 0) + 1;
        const serialized = JSON.stringify(rows);
        await (await profiles).put('profiles',JSON.parse(serialized),storage);
        localStorage.setItem(storage,serialized);
        window.dispatchEvent(new Event(storage));
        return result;
    });
}
export const setDoc = (...args) => runTransaction(db, tx => tx.set(...args));
export const updateDoc = (...args) => runTransaction(db, tx => tx.update(...args));

// Import authoritative friend receipts once per trial profile. No reward,
// rank, streak, pairing or character-unlock transactions for these games.
export async function syncFriends(entries) {
    const key='users/'+uid;
    return runTransaction(db,async tx=>{
        const data=(await tx.get(key)).data();
        const arenaHistory={...data.arenaHistory}, mistakeStats={...data.mistakeStats};
        for(const {attempt,misses} of entries) {
            if(arenaHistory[attempt.id]) continue;
            arenaHistory[attempt.id]=attempt;
            for(const target of misses) {
                const prev=mistakeStats[target.id];
                mistakeStats[target.id]={...prev,...target,count:(prev?.count||0)+1,lastWrongAt:attempt.timestamp,
                    reviewStatus:'pending',familiarAt:null,lastPracticeCorrect:false};
            }
        }
        tx.update(key,{arenaHistory,mistakeStats});
        return {...data,arenaHistory,mistakeStats};
    },false);
}
