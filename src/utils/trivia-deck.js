import { TRIVIA_CARDS } from '../constants/triviaData.js';

export const GOLD_TOTAL = 20;
export const goldBadges = [[1,'初見金光'],[5,'黃金收藏家'],[10,'知識鑑賞家'],[15,'傳奇收藏家'],[GOLD_TOTAL,'黃金大師']];
const ids = TRIVIA_CARDS.map(c=>c.id);
const known = new Set(ids);

export function collectionCounts(album={}) {
    let total=0, gold=0;
    for (const id of ids) {
        if (!album[id]) continue;
        total++;
        if (album[id].isSpecial) gold++;
    }
    return {total,gold,blue:total-gold};
}

// Only run on first allocation. Store stable card IDs, never positions in a
// category, school term, or the current filtered view of the album.
export function createGoldDeck(album={}, random=Math.random) {
    const oldGold=ids.filter(id=>album[id]?.isSpecial)
        .sort((a,b)=>String(album[a].unlockedAt || '').localeCompare(String(album[b].unlockedAt || '')));
    const gold=oldGold.slice(0,GOLD_TOTAL);
    const take=pool=>{
        while(pool.length && gold.length<GOLD_TOTAL) {
            const i=Math.floor(random()*pool.length);
            gold.push(pool[i]);
            pool[i]=pool.at(-1);
            pool.pop();
        }
    };
    take(ids.filter(id=>!album[id]));
    // A legacy account with more than 180 blues has too few empty slots.
    if (gold.length<GOLD_TOTAL) take(ids.filter(id=>album[id] && !album[id].isSpecial));
    return {version:1,goldIds:gold};
}

export function validateDeck(deck) {
    if (deck?.version!==1 || !Array.isArray(deck.goldIds) || deck.goldIds.length!==GOLD_TOTAL ||
        new Set(deck.goldIds).size!==GOLD_TOTAL || !deck.goldIds.every(id=>known.has(id))) {
        throw Error('無法確認卡片配置，請稍後重試。');
    }
}

// Return only changes to cards already owned. Preserve the former foil on
// exceptional legacy albums where the original color counts cannot fit 20/180.
export function ownedColorChanges(deck,album) {
    validateDeck(deck);
    return Object.fromEntries(ids.filter(id=>album[id] && !!album[id].isSpecial!==deck.goldIds.includes(id))
        .map(id=>[id,deck.goldIds.includes(id)]));
}

export function applyColorChanges(album,changes) {
    const updated={...album};
    for (const [id,isSpecial] of Object.entries(changes)) {
        const old=album[id];
        if (old) updated[id]={...old,legacyGold:old.legacyGold ?? !!old.isSpecial,isSpecial};
    }
    return updated;
}

export function drawFromDeck(deck,album,{choice,chosen,guaranteed,roll}) {
    validateDeck(deck);
    const remaining=ids.filter(id=>!album[id]);
    if (!remaining.length) throw Error('尚無可收藏的卡片，券已保留。');
    const guaranteedIds=guaranteed && !choice ? remaining.filter(id=>deck.goldIds.includes(id)) : [];
    const pool=guaranteedIds.length ? guaranteedIds : remaining;
    if (!choice && chosen!=null) throw Error('隨機券只能隨機抽取卡片。');
    const id=choice ? chosen : pool[Math.floor(roll*pool.length)];
    if (!pool.includes(id)) throw Error('請選擇尚未收藏的卡片，券已保留。');
    return {id,isSpecial:deck.goldIds.includes(id)};
}

// Combined legacy rewards were already consumed in one claim. New ones have
// independent receipts so either half may be redeemed first.
export function achievementTickets(reward,claims={}) {
    const {key}=reward;
    if (!reward.choice || !reward.isSpecial) return claims[key] ? [] : [reward];
    const tickets=[];
    if (!claims[key]) tickets.push({...reward,isSpecial:false,splitGold:true});
    const bonusKey=key+':gold';
    if ((!claims[key] || claims[key].splitGold) && !claims[bonusKey]) {
        tickets.push({...reward,key:bonusKey,choice:false,sourceLabel:reward.sourceLabel+' · 加贈金卡獎勵'});
    }
    return tickets;
}
