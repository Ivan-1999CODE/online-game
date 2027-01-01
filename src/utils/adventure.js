import { arenaDateKey, arenaWeekRange, ARENA_DAY_MS } from './arena-scoring.js';
import { TRIVIA_CARDS } from '../constants/triviaData.js';
import { collectionCounts, GOLD_TOTAL } from './trivia-deck.js';
import { recordStudentOnlineDay } from './student-online-days.js';

export const weeklyGoals = [3, 5, 7];
export const starGoals = [[4,'晨星徽章'],[8,'星輝頭框'],[12,'星羽企鵝'],[20,'流星光環']];
export const ADVENTURE_MILESTONES = [3, 7, 14, 30, 60, 100, 150, 200, 365];
export const choiceMilestones = [30,100,200];
export const repeatDays = 5;

// Count real Taipei study dates, never a legacy login counter. Calendar weeks
// are independent of the repeating ticket, including across semesters.
export function studyProgress(tracker, now) {
    const weeks = new Map();
    let days=0, stars=0;
    for (const key of new Set(tracker?.dates || [])) {
        const ms=dateMs(key);
        if (!Number.isFinite(ms) || ms>now || arenaDateKey(ms)!==key) continue;
        const week=arenaWeekRange(ms).startMs;
        const count=(weeks.get(week)||0)+1;
        weeks.set(week,count);
        if (count===7) stars++;
        days++;
    }
    return {days,stars,weeks,remainder:days%repeatDays,weekDays:weeks.get(arenaWeekRange(now).startMs)||0};
}

export function stampNotice(engagement, at, now=at) {
    const tracker=engagement.adventure;
    const {days,stars,weeks,remainder}=studyProgress(tracker,now);
    const weekDays=weeks.get(arenaWeekRange(at).startMs);
    const milestone=ADVENTURE_MILESTONES.includes(tracker.totalDays);
    const choice=choiceMilestones.includes(tracker.totalDays);
    const normal=Number(weekDays===3)+Number(days>0 && remainder===0)+Number(milestone);
    const special=Number(weekDays===5 || weekDays===7)+Number(choice);
    const earnedStar=weekDays===7;
    const unlock=earnedStar && starGoals.find(([goal])=>stars===goal)?.[1];
    const awards=[normal && '隨機券 ×'+normal+((choice || tracker.totalDays===365)?'（含金卡獎勵）':''),
        special && '自選券 ×'+special,earnedStar && '全勤星星 ×1',
        unlock && '解鎖'+unlock].filter(Boolean);
    return {at,totalDays:tracker.totalDays,weekDays,stars,awards,remainder,milestone};
}
export const streakGoals = [[3,'初燃之火'],[7,'持續冒險者'],[14,'自律勇者'],[30,'連續學習夥伴'],[60,'毅力大師'],[100,'百日傳說']];
const dateMs = key => Date.parse(key + 'T00:00:00+08:00');
const byDay = ms => Math.floor((ms + 28800000) / ARENA_DAY_MS);
export const todayCard = at => TRIVIA_CARDS[byDay(at) % TRIVIA_CARDS.length];
export function weeklyHint(count,checked,at,remainder) {
    const next=weeklyGoals.find(goal=>goal>count);
    if (!next) return '本週全勤！下週一開啟新任務';
    const today=Math.floor((at-arenaWeekRange(at).startMs)/ARENA_DAY_MS);
    const remaining=7-today-Number(!!checked);
    const gap=repeatDays-remainder;
    if (gap>0 && (next-count>remaining || gap<next-count)) return '再 '+gap+' 天得隨機券（可跨週）';
    if (next-count>remaining) return checked ? '已打卡，週一開啟新任務' : '今天仍可打卡，累積學習天數';
    const prize = next===7 ? '自選券＋星星' : next===5 ? '自選券' : '隨機券';
    return '再學習 '+(next-count)+' 天，獲得'+prize;
}
export function onlineUpdate(data, at) {
    const old = data.onlineActivity || data.arenaTierProgress?.activity || {};
    return { anchorAt: Math.max(old.anchorAt || 0, at), onlineDays: recordStudentOnlineDay(old, at) };
}

// Derive streaks from sorted dates so delayed receipts never reset a later day.
export function stamp(data, at) {
    const prev = data.engagement || {};
    const tracker = prev.adventure || {};
    const date = arenaDateKey(at);
    const days = new Set(tracker.dates || []);
    if (days.has(date)) return { changed:false, engagement:prev };
    const totalDays = Math.max(days.size, tracker.totalDays || 0) + 1;
    days.add(date);
    const dates = [...days].sort();
    let best = tracker.bestStreak || 0, current = 0, last = 0;
    for (const day of dates) {
        const ms = dateMs(day);
        current = ms-last === ARENA_DAY_MS ? current+1 : 1;
        best = Math.max(best,current);
        last = ms;
    }
    const adventure = { ...tracker, dates, totalDays, lastDate:dates.at(-1), currentStreak:current, bestStreak:best };
    return { changed:true, engagement:{ ...prev, version:3, adventure } };
}
export function activeStreak(tracker, at) {
    return tracker?.lastDate >= arenaDateKey(at - ARENA_DAY_MS) ? tracker.currentStreak || 0 : 0;
}

export const soloQualifies = result => result.completed === true && ['S','A','B'].includes(result.rank);
export const duelQualifies = recap => !recap.idleReason && !recap.forfeit && !recap.friend && recap.completed === true &&
    (recap.live ? recap.rows?.length>0 && recap.rows.length===recap.totalQuestions : recap.rows?.length === 10) &&
    (recap.correctCount >= 5 || (recap.correctCount > 0 &&
        recap.rows.every(row => row.target.id === row.answer || recap.corrected?.includes(row.target.id))));

// Only distinct, correctly answered notebook entries count. A repeated practice
// on the same date must not advance the five-question goal.
export function recordCorrection(data, at, id, notebook = false) {
    const date = arenaDateKey(at);
    const previous = data.engagement || {};
    const recent = Object.fromEntries(Object.entries(previous.reviews || {}).filter(([day]) =>
        day >= arenaDateKey(arenaWeekRange(at).startMs - 7 * ARENA_DAY_MS)));
    const day = recent[date] || {};
    const all = [...new Set([...(day.all || []), String(id)])];
    const notes = [...new Set([...(day.notes || []), ...(notebook ? [String(id)] : [])])];
    const engagement = { ...previous, reviews:{ ...recent,[date]:{ all, notes } } };
    return notes.length >= 5 ? stamp({engagement},at).engagement : engagement;
}

export function weeklyLearning(data, range) {
    const dates = new Set(data.engagement?.adventure?.dates || []);
    const days = Array.from({length:7},(_,i)=>{
        const date = arenaDateKey(range.startMs + i*ARENA_DAY_MS);
        return { date, stamped:dates.has(date), sessions:0, correct:0, total:0,
            corrections:data.engagement?.reviews?.[date]?.all?.length || 0 };
    });
    const seen = new Set(), words = new Set();
    let solo=0, duels=0, sCount=0;
    for (const attempt of Object.values(data.arenaHistory || {})) {
        const at = Date.parse(attempt?.timestamp);
        const day = days[Math.floor((at-range.startMs)/ARENA_DAY_MS)];
        if (!day || !attempt?.id || seen.has(attempt.id) || !attempt.completed || attempt.idleReason || attempt.friend || attempt.forfeit ||
            (attempt.plannedQuestions != null && attempt.plannedQuestions !== attempt.totalQuestions) ||
            !Number.isInteger(attempt.totalQuestions) || attempt.totalQuestions <= 0 ||
            !Number.isInteger(attempt.correctCount) || attempt.correctCount < 0 || attempt.correctCount > attempt.totalQuestions) continue;
        seen.add(attempt.id);
        day.sessions++;
        day.correct += attempt.correctCount;
        day.total += attempt.totalQuestions;
        if (attempt.mode === 'duel') duels++;
        else solo++;
        if (attempt.rank === 'S') sCount++;
        for (const word of attempt.learnedWords || []) words.add(word);
    }
    const sum = key => days.reduce((n,d)=>n+Number(d[key]),0);
    return {days, solo, duels, sCount, words:words.size, count:sum('stamped'), sessions:sum('sessions'),
        correct:sum('correct'), total:sum('total'), corrections:sum('corrections')};
}

// Convert only rights already present at the first upgrade. Never calculate new
// league standings. Use receipts independent of the old league and its badges.
export function bookUpgrade(data, at, legacy) {
    const old=data.adventureBook;
    if (old?.version>=2) return old;
    if (old) {
        // Freeze already earned day-one tickets on upgrade, once only.
        const credits=[...(old.credits || [])];
        for (const start of studyProgress(data.engagement?.adventure,at).weeks.keys()) {
            const key=`study-week/${start}/1`;
            if (start>=old.firstWeek && !data.triviaRewardClaims?.[key])
                credits.push({key,choice:false,isSpecial:false,sourceLabel:'先前已取得的獎勵'});
        }
        return {...old,credits,version:2};
    }
    const firstWeek = arenaWeekRange(at).startMs;
    const credits = legacy.filter(r => r.key !== firstWeek + ":basic").map(({isSpecial}, i)=>({key:'carry:'+firstWeek+':'+i, isSpecial:!!isSpecial,
        sourceLabel:'先前已取得的獎勵'}));
    return {firstWeek,credits,version:2};
}
export function weeklyTickets(data, now) {
    const {firstWeek, credits=[]} = data.adventureBook || {};
    if (!Number.isFinite(firstWeek)) return [];
    const {weeks,days}=studyProgress(data.engagement?.adventure,now);
    const tickets = [...credits];
    for (let n=repeatDays;n<=days;n+=repeatDays) {
        tickets.push({key:'study-total/'+n,choice:false,isSpecial:false,sourceLabel:'累積學習 '+n+' 天'});
    }
    for (const [start,count] of weeks) {
        if (start<firstWeek) continue;
        for (const goal of weeklyGoals.filter(n=>n<=count)) {
            if (goal === 3 && data.triviaRewardClaims?.[start + ':basic']) continue;
            tickets.push({key:`study-week/${start}/${goal}`, choice:goal>=5,
                sourceLabel:`${arenaDateKey(start).slice(5)} 起累積學習 ${goal} 天`});
        }
    }
    return tickets.filter(ticket => !data.triviaRewardClaims?.[ticket.key]);
}
// A reading receipt only controls the daily indicator. It never unlocks album cards.
export function hasReadToday(data,at) {
    const reading=data.triviaReading;
    if (!reading) return false;
    const id=todayCard(at).id;
    if (reading.date) return reading.date===arenaDateKey(at) && reading.id===id;
    // Older profiles recorded an array per week. Ignore every other card.
    return reading.week===arenaWeekRange(at).startMs && !!reading.ids?.includes(id);
}
export function markRead(at,id) {
    if (todayCard(at).id !== id) return null;
    return {date:arenaDateKey(at),id};
}
export function toggleTriviaFavorite(data,id) {
    if (!data.triviaCollection?.[id]) throw Error('永久收藏卡片後才能加入最愛。');
    const favorites=new Set(data.triviaFavorites || []);
    if (favorites.has(id)) favorites.delete(id);
    else favorites.add(id);
    return {triviaFavorites:[...favorites]};
}
export async function claimCard(data, pending, key, chosen, at, roll, resolve) {
    const claims = data.triviaRewardClaims || {};
    if (claims[key]) {
        if (chosen && chosen!==claims[key].cardId) throw Error('這張券已收藏其他卡片，請重新開啟收藏冊。');
        return {card:TRIVIA_CARDS.find(c=>c.id===claims[key].cardId), updates:{}};
    }
    const ticket = pending.find(r=>r.key === key);
    if (!ticket) throw Error('獎勵已更新，請重新開啟收藏冊。');
    const album=data.triviaCollection || {};
    if (!ticket.choice && chosen!=null) throw Error('隨機券只能隨機抽取卡片。');
    if (ticket.choice && (!chosen || album[chosen] || !TRIVIA_CARDS.some(c=>c.id===chosen)))
        throw Error('請選擇尚未收藏的卡片，券已保留。');
    // Older self-selection tickets also used isSpecial for the wrapper.
    const guaranteed=!!ticket.isSpecial && !ticket.choice;
    const {id,isSpecial}=await resolve(album,{choice:!!ticket.choice,chosen,roll,guaranteed});
    const card=TRIVIA_CARDS.find(c=>c.id===id);
    const {gold,blue}=collectionCounts(album);
    if (!card || album[id] || (ticket.choice && chosen!==id) || typeof isSpecial!=='boolean' ||
        (isSpecial && gold>=GOLD_TOTAL) || (!isSpecial && blue>=TRIVIA_CARDS.length-GOLD_TOTAL) ||
        (guaranteed && gold<GOLD_TOTAL && !isSpecial))
        throw Error('無法確認卡片，券已保留。');
    const sourceLabel=guaranteed && !isSpecial ? '金卡已集滿 · 改抽未收藏藍卡' : ticket.sourceLabel;
    const time = new Date(at).toISOString();
    return {card,updates:{
        triviaCollection:{...album,[card.id]:{unlockedAt:time, sourceLabel, rewardKey:key, isSpecial}},
        triviaRewardClaims:{...claims,[key]:{cardId:card.id,claimedAt:time,...(ticket.splitGold && {splitGold:true})}}
    }};
}
