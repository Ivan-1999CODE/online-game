// Mock private storage for the loopback trial. The browser only receives
// corrections for existing cards or the outcome of a single redemption.
import {existsSync,mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs';
import {randomInt} from 'node:crypto';
import {profiles} from '../src/utils/friend-profiles.js';
import {createGoldDeck,drawFromDeck,ownedColorChanges,validateDeck} from '../src/utils/trivia-deck.js';

const trialDeckFile='.trivia-local/.env.students';
export const testDeckFile='.trivia-local/.env.decks';
export function trialDeckStore(file=trialDeckFile) {
    const rows=existsSync(file) ? JSON.parse(readFileSync(file,'utf8')) : {};
    return ({uid,owned,draw})=>{
        if (!uid?.startsWith('student-') || !Object.hasOwn(profiles,uid.slice(8)) ||
            !Array.isArray(owned) || owned.length>200) throw Error('無法確認試玩帳號。');
        const album=Object.fromEntries(owned.map(([id,isSpecial,unlockedAt])=>[id,{isSpecial,unlockedAt}]));
        if (!rows[uid]) {
            if (draw) throw Error('請重新登入後抽取卡片。');
            const deck=createGoldDeck(album,()=>randomInt(2**32)/2**32);
            deck.legacyChanges=ownedColorChanges(deck,album);
            writeFileSync(file+'.tmp',JSON.stringify({...rows,[uid]:deck}));
            renameSync(file+'.tmp',file);
            rows[uid]=deck;
        }
        const deck=rows[uid];
        if (draw) return drawFromDeck(deck,album,draw);
        validateDeck(deck);
        // Never use a later list supplied by a browser to report unknown colors.
        return Object.fromEntries(Object.entries(deck.legacyChanges || {}).filter(([id])=>album[id]));
    };
}

export function triviaServer() {
    return {name:'local-trivia-decks',configureServer(server) {
        mkdirSync('.trivia-local',{recursive:true});
        const resolve=trialDeckStore();
        const resolveTest=trialDeckStore(testDeckFile);
        server.middlewares.use('/__trivia',async (req,res)=>{
            res.setHeader('Content-Type','application/json; charset=utf-8');
            res.setHeader('Cache-Control','no-store');
            const host=req.headers.host;
            if (req.method!=='POST' || !/^127\.0\.0\.1:\d+$/.test(host) ||
                req.headers.origin!=='http://'+host || req.headers['content-type']!=='application/json') {
                res.statusCode=403;
                return res.end(JSON.stringify({error:'請從本機試玩頁面進入。'}));
            }
            try {
                let raw='';
                for await(const chunk of req) {
                    raw+=chunk;
                    if (raw.length>32768) throw Error('請求過長');
                }
                const handle=req.headers['x-trivia-fixture']==='1' ? resolveTest : resolve;
                res.end(JSON.stringify(handle(JSON.parse(raw))));
            } catch(error) {
                res.statusCode=error.code ? 500 : 400;
                res.end(JSON.stringify({error:error.code?'無法儲存卡片，請重試。':error.message}));
            }
        });
    }};
}
