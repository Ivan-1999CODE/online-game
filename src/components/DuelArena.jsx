import React, { useEffect, useRef, useState } from 'react';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../config/firebase';
import { arenaNow } from '../utils/arena-session-service.js';
import { playMusic, stopMusic } from '../utils/audio.js';
import { createSessionId } from '../utils/session-id.js';
import { buildDuelQuestions, rivalProbability, practicePool } from '../utils/duel-questions.js';
import { normaliseEnglish } from '../constants/quizOptionRules.js';
import { playerWallet, findOpponent } from '../utils/duel-rewards.js';
import { commitDuel, loadPersonalPool } from '../utils/duel-service.js';
import { Collection, DuelHeader, Hero } from './DuelHeroes.jsx';
import SeasonMissions, { SeasonLink } from './SeasonMissions.jsx';
import { Finale, Match, Pairing, Recap, Corrections } from './DuelMatch.jsx';
import { pickDuelScene } from '../utils/duel-scenes.js';
import { equippedScene, heroPalette } from '../utils/duel-shop.js';
import { StudyLink } from './DuelShop.jsx';
import { rankAt, rankDifficulty, semester, seasonStats, rankChallenge, trainingKey, hasFounderMedal, reviewRank } from '../utils/duel-ranks.js';
import { studyProgress, reviewWords } from '../utils/duel-study.js';
import { RankSummary, RankBook, RankTransition, RankBoard, FounderMedal } from './DuelRanks.jsx';
import { friendRoomKey, trialPlayer } from '../utils/friend-profiles.js';
import { masteryView, battleStyle } from '../utils/hero-mastery.js';
import ArenaLobby, { ArenaNav, isArenaTab } from './ArenaLobby.jsx';
import HeroMastery from './HeroMastery.jsx';

const Combat = import.meta.env.DEV && __DUEL_TRIAL__ ? React.lazy(() => import('./DuelCombat.jsx')) : null;

function initialPage(combatKey) {
    if (Combat) {
        try { if (sessionStorage.getItem(combatKey)) return 'combat'; } catch { /* storage disabled */ }
    }
    // Only an already joined room can resume on reload. An invitation alone stays locked.
    if (Combat && new URLSearchParams(location.search).has('friends')
        && performance.getEntriesByType('navigation')[0]?.type === 'reload'
        && sessionStorage.getItem(friendRoomKey(trialPlayer(location.search)))) return 'combat';
    if (Combat && new URLSearchParams(location.search).has('mastery')) return 'mastery';
    if (Combat && new URLSearchParams(location.search).has('album')) return 'album';
    if (Combat && new URLSearchParams(location.search).has('shop')) return 'shop';
    if (Combat && new URLSearchParams(location.search).has('tasks')) return 'tasks';
    if (Combat && new URLSearchParams(location.search).has('season')) return 'season';
    return 'lobby';
}

function openingScene(key) {
    try {
        return pickDuelScene(localStorage.getItem(key), localStorage.getItem(key + ':played'));
    } catch {
        return pickDuelScene();
    }
}

export function useDuelPool(enabled, uid, data, levels) {
    const cache = React.useMemo(() => new Map(), [uid]);
    const [pool, setPool] = useState(null);
    const [tick, setTick] = useState(0);
    useEffect(() => {
        if (!enabled || !uid || !data) return;
        let active = true;
        setPool(null);
        loadPersonalPool(db, uid, data, cache, levels).then(result => {
            if (active) setPool(result);
        }).catch(() => {
            if (active) setPool({ error: true, retry: () => setTick(n => n + 1) });
        });
        return () => { active = false; };
    }, [enabled, uid, data?.correctWordIds, data?.duelPractice, data?.mistakeStats, tick, cache, levels]);
    return enabled ? (pool || { loading: true }) : null;
}

function promotionHint({missing,due,target}) {
    const tasks = [missing && '答對 '+missing+' 個新單字', due && '跨日答對 '+due+' 個單字'].filter(Boolean);
    return tasks.length ? '再'+tasks.join('、')+'，就能晉升'+target.name+'！' : '補強單字';
}

export default function DuelArena({ uid, data, info, onSaved, back, practice, levels }) {
    const combatKey = 'english-quest:unsaved-combat:' + uid;
    const [page, setPage] = useState(() => initialPage(combatKey));
    const [ranked,setRanked] = useState(true);
    const [ownedOnly,setOwnedOnly] = useState(false);
    const [masteryFrom,setMasteryFrom] = useState('lobby');
    const [game, setGame] = useState(null);
    const pendingKey = 'english-quest:unsaved-duel:' + uid;
    const [pending, setPending] = useState(() => {
        try { return JSON.parse(sessionStorage.getItem(pendingKey)); } catch { return null; }
    });
    const [recap, setRecap] = useState(null);
    const [exitRanking, setExitRanking] = useState(null);
    const [cycle, setCycle] = useState(0);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const lock = useRef(false);
    const scroller = useRef(null);
    const w = React.useMemo(() => playerWallet(data,arenaNow()), [data]);
    const [masteryHero,setMasteryHero] = useState(null);
    const viewed = w.owned.includes(masteryHero) ? masteryHero : w.hero;
    const view = id=>masteryView(data.heroMastery?.[id],id);
    const [, refreshSeason] = useState(0);
    const season = semester(arenaNow());
    const record = seasonStats(data, season);
    const division = rankAt(record.score,record.pending);
    const goal = season.key && info?.unlocked ? rankChallenge(record,studyProgress(data.duelStudy)) : null;
    const review = reviewWords(data.duelStudy,arenaNow());
    const available = info?.pool?.filter(row=>review.has(normaliseEnglish(row.target.word))) || [];
    // Keep an open album in sync without replacing local quiz or profile state.
    const save = useRef(onSaved);
    save.current = onSaved;
    useEffect(() => onSnapshot(doc(db,'users',uid), {includeMetadataChanges:true}, snapshot => {
        if (!snapshot.exists() || snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
        const {heroMastery,duelWallet,duelStudy,duelSeasons} = snapshot.data();
        save.current(previous => {
            if (!previous || (JSON.stringify(previous.heroMastery) === JSON.stringify(heroMastery)
                && JSON.stringify(previous.duelWallet) === JSON.stringify(duelWallet)
                && JSON.stringify(previous.duelStudy) === JSON.stringify(duelStudy)
                && JSON.stringify(previous.duelSeasons) === JSON.stringify(duelSeasons))) return previous;
            return {...previous,heroMastery,duelWallet,duelStudy,duelSeasons};
        });
    }, () => setError('角色進度同步中斷，請重新進入競技場。')), [uid]);
    // Casual pairing owns the transition from silent search to the entrance theme.
    const music = page === 'match' ? 'duel' : page === 'pairing' && !game.seasonKey ? null : 'arena';
    useEffect(() => {
        if (page === 'combat') return;
        if (music) playMusic(music);
        else stopMusic();
    }, [music, page === 'combat']);
    useEffect(() => {
        if (!['lobby','missions','standings','ranks','board','shop','tasks','season','album','practice'].includes(page)) return;
        const tick = setInterval(() => refreshSeason(n => n + 1), 60000);
        return () => clearInterval(tick);
    }, [page]);
    const sceneKey = 'english-quest:duel-scene:' + uid;
    const [rotation, setScene] = useState(() => openingScene(sceneKey));
    const scene = equippedScene(w) ?? rotation;
    useEffect(() => {
        if (page !== 'lobby' && page !== 'match') return;
        try {
            // Record only visible scenes. A rematch can skip the lobby entirely.
            localStorage.setItem(sceneKey, page === 'match' ? game.scene : scene.id);
            if (page === 'match') localStorage.setItem(sceneKey + ':played', game.scene);
        } catch { /* Private browsing can restrict storage. Keep playing in memory. */ }
    }, [page, game, scene, sceneKey]);
    const open = (next,hero=w.hero) => {
        if (next === 'mastery') {
            setMasteryFrom(page);
            setMasteryHero(hero);
        }
        setError('');
        setPage(next);
    };
    useEffect(() => { scroller.current.scrollTop = 0; }, [page, cycle, error]);
    const submit = async action => {
        if (lock.current) return;
        lock.current = true;
        setBusy(true);
        setError('');
        try {
            const result = await commitDuel(db, uid, action);
            onSaved(result.data);
            if (result.stale) setError(action.kind==='claimSeason'?'賽季、收藏或餘額已更新，請重新確認。':
                action.kind==='claimStudy'?'日期、任務進度或金幣額度已更新，請重新確認。':'餘額、機率或名單有變動，請重新確認。');
            if (result.recap) setRecap(result.recap);
            return result;
        } catch (e) {
            console.error('對戰儲存失敗', e);
            setError('儲存失敗，請確認連線後重試。重送不會重複計算。');
        } finally {
            lock.current = false;
            setBusy(false);
        }
    };
    const start = (opponent, ranked = false) => {
        if (info.loading || info.error) { open('lobby'); return; }
        const questions = buildDuelQuestions(info.pool,Math.random,{
            review, recentGames:data.duelRecentGames,
            last:data.duelRecentGames?.[0]?.words ?? data.arenaHistory?.[data.lastDuelId]?.learnedWords
        });
        if (!info.unlocked || questions.length < 10) {
            open('lobby');
            setError('目前可出 ' + questions.length + ' 題，請再練幾個新字。');
            return;
        }
        const rival = opponent ?? findOpponent(w);
        const seasonKey = ranked ? semester(arenaNow()).key : null;
        if (ranked && !seasonKey) { open('lobby'); setError('目前休賽中，請選擇休閒賽。'); return; }
        setGame({ id: createSessionId(), scene: scene.id, seasonKey, loss:record.pending ? 0 : division.loss, reserved:true, live:true, opponent: rival, rematch: opponent != null, hero: w.hero,
            pending:!!record.pending,
            shields:ranked ? record.shields ?? 0 : 0,
            heroStyle:{...battleStyle(data.heroMastery,w.hero,page==='recap'),palette:heroPalette(w,w.hero)},
            questions, pool:info.pool,
            difficulty:ranked ? rankDifficulty(division.index) : {chance:rivalProbability(w.recent,data.soloSamples),pace:1} });
        // Retry autoplay during the user's gesture before the timed countdown.
        if (ranked) playMusic('arena');
        open('pairing');
    };
    const begin = async () => {
        const result = await submit({ kind:'begin', eventId:game.id, seasonKey:game.seasonKey,
            previousId:data.duelStartId, score:record.score, shields:game.shields, pending:game.pending });
        if (!result) { setPage('lobby'); return; }
        if (result.closed) {
            setPage('lobby');
            setError('場次或段位有變動，已更新資料，請重新配對。');
            return;
        }
        setExitRanking(result.exitRanking ?? null);
        setScene(pickDuelScene(scene.id));
        open('match');
    };
    const finish = async match => {
        // A disconnected client may reload and resubmit the same receipt ID.
        try { sessionStorage.setItem(pendingKey, JSON.stringify(match)); } catch { /* keep the in-memory retry */ }
        setPending(match);
        open('saving');
        const result = await submit({ kind: 'finish', match, eventId: match.id });
        if (!result) return;
        try { sessionStorage.removeItem(pendingKey); } catch { /* replay is idempotent */ }
        setPending(null);
        if (result.closed) {
            open('lobby');
            setError('已跨賽季或有新場次，無法補登這場成績。');
        } else open(result.recap.idleReason || result.recap.rivalScore == null ? 'recap' : 'finale');
    };
    const previous = async () => {
        try {
            const snapshot = await getDoc(doc(db, 'users', uid, 'duelEvents', data.lastDuelId));
            setRecap(snapshot.data().recap);
            open('recap');
        } catch { setError('無法載入上次回顧，請重試。'); }
    };
    const retry = () => { setCycle(n => n + 1); open('retry'); };
    const learn = async kind => {
        if (busy || !info.pool) return;
        setBusy(true);
        setError('');
        try {
            await practice(kind,practicePool(info.pool,levels),review);
        } catch (e) {
            setError(e.message || '無法載入單字，請再試一次。');
        } finally { setBusy(false); }
    };
    const collection = ['shop', 'tasks', 'album', 'draw'].includes(page);
    const parent = page === 'retry' ? 'recap' : page === 'mastery' ? masteryFrom :
        ({board:'standings',season:'missions',tasks:'missions',shop:'more',draw:'more',rules:'more'})[page] || 'lobby';
    const showTabs = isArenaTab(page);
    const reviewPoints = (page === 'recap' || page === 'retry') &&
        reviewRank(recap,season.key,record,studyProgress(data.duelStudy))?.change.delta;
    return <section className={showTabs ? 'duel arena-tab' : 'duel'} ref={scroller} aria-label="英雄競技場">
        {page === 'combat' && Combat && <React.Suspense fallback={<p>準備戰場中…</p>}>
            <Combat hero={w.hero} wallet={w} info={info} scene={rotation.id} onSaved={onSaved} back={() => open('lobby')}
                owned={w.owned} records={data.heroMastery} {...{submit,busy,combatKey}}/>
        </React.Suspense>}
        {!['lobby','combat','match','pairing','finale','transition','exit','saving'].includes(page) && <DuelHeader w={w}
            label={parent === 'recap' ? '回顧' : parent === 'album' ? '角色圖鑑' : ({standings:'排位榜',missions:'任務',more:'更多'})[parent] || '競技場'}
            back={() => { if (!busy) open(parent); }}/>}
        {error && page!=='lobby' && <p role="alert">{error}</p>}
        {page === 'mastery' && <HeroMastery view={view(viewed)} palette={heroPalette(w,viewed)} {...{submit,busy}}
            browse={masteryFrom==='album' ? w.owned : undefined} select={setMasteryHero}/>}
        {page === 'lobby' && <ArenaLobby {...{w,division,season,data,info,open,back,start,pending,finish,busy,error,ranked,setRanked}}/>}
        {page==='standings' && <div className="duel-stack lobby-menu">
            <h2>排位榜</h2>
            <RankSummary {...{season,goal,open}} stats={record}/>
            {season.key && <button className="primary" onClick={()=>open('board')}>學期排位榜 · 對戰統計 ›</button>}
            <button onClick={()=>open('ranks')}>升階進度與段位獎勵 ›</button>
            {goal && <button onClick={()=>open('practice')}>{promotionHint(goal)} · 前往學習 ›</button>}
        </div>}
        {page==='missions' && <div className="duel-stack lobby-menu">
            <h2>任務</h2>
            <FounderMedal training={season.key===trainingKey} earned={hasFounderMedal(data.duelSeasons)}/>
            <SeasonLink w={w} open={open}/>
            <StudyLink study={data.duelStudy} w={w} open={open}/>
            {goal && <button onClick={()=>open('practice')}>{promotionHint(goal)} · 前往學習 ›</button>}
        </div>}
        {page==='more' && <div className="duel-stack lobby-menu">
            <h2>更多</h2>
            <button onClick={()=>open('shop')}>金幣商店 · {w.coins} 金幣 ›</button>
            <button onClick={()=>open('draw')}>抽角色 · {w.tickets} 張券 ›</button>
            <button onClick={()=>open('mastery')}>角色精通 · {view(w.hero).count} 場 ›</button>
            <button disabled={!!pending || !data.lastDuelId} onClick={previous}>上次對戰回顧 · 接續訂正 ›</button>
            <button onClick={()=>open('rules')}>對戰說明 · {scene.name} ›</button>
            {Combat && <button onClick={()=>open('combat')}>本機試玩 · 自選難度與好友切磋 ›</button>}
        </div>}
        {page==='rules' && <div className="duel-stack lobby-menu">
            <h2>即時對戰</h2>
            <p>每場 60 秒，每題最多 10 秒。答對就攻擊，雙方在 0.3 秒內出招會互相格擋。連答第 3 題發動技能，第 6 題發動必殺。</p>
            <p>先擊倒對手就獲勝，時間到比剩餘血量。排位賽依段位配對，休閒賽依近期答對率配對，對手皆為 AI。休閒賽不計排位分。</p>
            <p>答對至少 1 題才有金幣，答對 5 題可打卡，答對 1～4 題可訂正全部錯題補打卡。精通需答對至少 5 題且正確率達 50%。</p>
            <p>連續 3 題逾時不計場次及獎勵，排位比照中離。開戰後倒數不會暫停。</p>
            <button onClick={()=>open('ranks')}>段位規則 ›</button>
        </div>}
        {page === 'season' && <SeasonMissions key={season.key} {...{w,open,submit,busy,Hero}}/>}
        {page === 'board' && <RankBoard key={season.key} uid={uid} season={season} stats={record} data={data} open={open}/>}
        {page === 'ranks' && <RankBook season={season} stats={record} seasons={data.duelSeasons} open={open} goal={goal}/>}
        {page === 'practice' && <div className="duel-stack rank-practice">
            <h2>{goal ? goal.target.name+'晉級挑戰' : '晉級練習'}</h2>
            {goal?.pending && <small className="gold">{promotionHint(goal)}</small>}
            {info.error ? <button onClick={info.retry}>題庫讀取失敗 · 重試</button> : info.loading ? <p>正在核對題庫…</p> : <>
                <button className={goal?.missing?'primary':''} disabled={busy} onClick={()=>learn('new')}>
                    <span>學新單字 <strong>{goal?.missing?'還差 '+goal.missing+' 個':'繼續學習'} ›</strong></span>
                    <small>從課本挑選還沒答對的單字，先看單字卡再挑戰。</small>
                </button>
                <button className={!goal?.missing && available.length?'primary':''} disabled={busy || !available.length} onClick={()=>learn('review')}>
                    <span>跨日複習 <strong>{goal?.due?'還差 '+goal.due+' 個':'複習舊字'}{available.length?' ›':''}</strong></span>
                    <small>{available.length ? '今天可複習 '+available.length+' 個，答對就會累計。' : '今天沒有待複習的單字。今天先答對，明天就能複習。'}</small>
                </button>
                {available.length>0 && <small lang="en">{available.slice(0,4).map(row=>row.target.word).join(' · ')}{available.length>4?' …':''}</small>}
                <p><small>每次挑戰 10 題，目標單字不足時會加進已學過的字。同一拼法在不同日期答對才算跨日，最多計 1 次。</small></p>
                {busy && <small role="status">正在準備單字卡…</small>}
            </>}
            <button disabled={busy} onClick={()=>open('lobby')}>回競技場</button>
        </div>}
        {page === 'pairing' && <Pairing game={game} ready={begin} busy={busy} cancel={() => open('lobby')}/>}
        {page === 'match' && <Match game={game} finish={finish} leave={() => {
            if (exitRanking?.demoted || exitRanking?.shieldBefore) { open('exit'); return; }
            open('lobby');
            setError('中途退出，這場算落敗。' + (game.seasonKey ? '排位 ' + game.loss + ' 分。' : '休閒賽不影響段位。'));
        }}/>}
        {page === 'saving' && <div className="duel-stack">{busy ? '正在結算…' :
            <><button onClick={() => finish(pending)}>重試儲存</button><button onClick={() => open('lobby')}>稍後再試</button></>}</div>}
        {page === 'finale' && <Finale recap={recap} done={() =>
            open(recap.promotion || recap.ranking?.promoted || recap.ranking?.demoted || recap.ranking?.blocked ? 'transition' : 'recap')}/>}
        {page === 'transition' && <RankTransition ranking={recap.ranking || recap.promotion} done={() => open('recap')}/>}
        {page === 'exit' && <RankTransition ranking={exitRanking} done={() => open('lobby')}/>}
        {page === 'recap' && <Recap {...{ recap, retry, open, goal, reviewPoints }} score={record.score} records={data.heroMastery} start={opponent => start(opponent, !!recap.ranking)}/>}
        {page === 'retry' && <Corrections key={cycle} {...{ recap, submit, busy, reviewPoints }} back={() => open('recap')} again={retry}/>}
        {collection && <Collection key={page} mastery={data.heroMastery} study={data.duelStudy} rotation={rotation}
            {...{ w, page, open, submit, busy, ownedOnly, setOwnedOnly }}/>}
        {showTabs && <ArenaNav current={page} open={open}/>}
    </section>;
}
