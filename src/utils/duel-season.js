import { ARENA_WEEK_MS, arenaDateKey } from './arena-scoring.js';
import { semester } from './duel-ranks.js';

// Append semesters in release order. Array positions are permanent save IDs.
export const firstSeasonHero = 32;
export const starHero = 38; // Permanent, outside the semester lineup.
export const starName = '星羽企鵝';
const lineups = [
    ['2026-09','盯書獺','存錢鴨','暴走飯糰'],
    ['2027-02','背書蝸牛','招財蟹','電量兔']
];
export const missionRules = [
    {field:'correct',week:1,target:100,label:'單字答對',unit:'題'},
    {field:'coins',week:5,target:600,label:'金幣兌換',unit:'枚'},
    {field:'games',week:10,target:15,label:'有效對戰',unit:'場'}
];
export const seasonHeroes = lineups.flatMap(([key,...names],batch)=>{
    const start = Date.parse(key+'-01T00:00:00+08:00');
    return names.map((name,i)=>{
        const rule = missionRules[i];
        return {...rule,id:firstSeasonHero+batch*missionRules.length+i+Number(batch>=2),key,name,start,
            opens:start+(rule.week-1)*ARENA_WEEK_MS};
    });
});

// The album previews the current batch. Borrowed fighters wait for release.
export function rosterIds(at,owned=[],preview=false) {
    const ids=Array.from({length:firstSeasonHero},(_,i)=>i);
    for (const h of seasonHeroes) {
        if (at>=(preview?h.start:h.opens) || owned.includes(h.id)) ids.push(h.id);
    }
    if (owned.includes(starHero)) ids.push(starHero);
    return ids;
}
export function rosterSize(at,owned=[],preview=false) {
    return rosterIds(at,owned,preview).length;
}

export function seasonStatus(w,at) {
    const season = semester(at);
    const progress = w.missions?.key===season.key ? w.missions : {};
    const goals = seasonHeroes.filter(h=>h.key===(season.lineupKey ?? season.key)).map(h=>{
        const owned = w.owned.includes(h.id);
        const open = at>=h.opens;
        const value = h.field==='coins' ? w.coins : progress[h.field] || 0;
        const count = owned ? h.target : open ? Math.min(h.target,value) : 0;
        return {...h,owned,open,count,ready:!owned && open && count===h.target};
    });
    return {...season,goals,deadline:arenaDateKey(season.end-1)};
}

// Only called inside a successful solo or classic match transaction. Both
// completion and settlement must be in season. Never carry an old retry forward.
export function advanceSeason(w,answers,duel,at,now) {
    const {key,goals} = seasonStatus(w,at);
    if (!goals.length || key!==semester(now).key || at>now) return w;
    const [study,,battle] = goals;
    const hits = answers.filter(a=>!Number.isFinite(a.answeredAt) ||
        (a.answeredAt>=study.start && a.answeredAt<=at)).length;
    const correct = Math.min(study.target,study.count+hits);
    const games = battle.count + Number(duel && battle.open && battle.count<battle.target && hits>=5);
    if (correct===study.count && games===battle.count) return w;
    return {...w,missions:{key,correct,games}};
}

export function claimSeason(w,action,now) {
    const {key,goals} = seasonStatus(w,now);
    const goal = goals.find(g=>g.id===action.id);
    if (!goal?.ready || key!==action.seasonKey || action.revision!==w.revision) return null;
    const cost = goal.field==='coins' ? goal.target : 0;
    return {duelWallet:{...w,owned:[...w.owned,goal.id],seen:[...new Set([...w.seen,goal.id])],
        coins:w.coins-cost,revision:w.revision+1}};
}
