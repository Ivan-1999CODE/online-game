import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Swords, Shuffle, Grid3x3, Volume2 } from 'lucide-react';
import { createFight, createDeck, planBot, difficulty, move, ROUND, GUARD, LIMIT } from '../utils/duel-combat.js';
import { moves, phase, technique } from '../utils/duel-moves.js';
import { rosterIds } from '../utils/duel-season.js';
import { arenaNow } from '../utils/arena-session-service.js';
import { playMusic, playCombatSound, playSound, playVictory, stopVictory } from '../utils/audio.js';
import { pickDuelScene } from '../utils/duel-scenes.js';
import { equippedScene, heroPalette } from '../utils/duel-shop.js';
import { Hero } from './DuelHeroes.jsx';
import { Live, CombatView, Options, playEvents } from './LiveCombat.jsx';
import CombatStage from './CombatStage.jsx';
import { createSessionId } from '../utils/session-id.js';
import { battleStyle, masteryView } from '../utils/hero-mastery.js';
import HeroMastery from './HeroMastery.jsx';
import DuelReport from './DuelReport.jsx';
import HeroPortrait from './HeroPortrait.jsx';
import Friends from './FriendDuel.jsx';
import FriendBadge from './FriendBadge.jsx';

function Preview({ ids, scene, reduced, demo, speed, palette }) {
    const [now, setNow] = useState(0);
    const [state] = useState(() => createFight([]));
    useEffect(() => {
        if (!demo) return;
        const a = move(0,demo,0);
        state.effects = [a];
        state.streak[0] = demo;
        const start = performance.now();
        let frame;
        const tick = () => {
            const t = (performance.now()-start)*speed;
            if (!a.landed && t>=GUARD) {
                a.landed = GUARD;
                state.hp[1] -= a.power;
                playCombatSound(a.tier?'special':'hit',moves[ids[0]].sound,phase(a.streak));
            }
            setNow(t);
            if (t<1200) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
    }, [demo, state]);
    return <CombatStage {...{ids, scene, reduced, now, state, palette}}/>;
}

function TrialSummary({ trials }) {
    const rows = Object.values(trials);
    const pct = (n,total) => total ? Math.round(100*n/total)+'%' : '—';
    return <section className="combat-trial">
        <table>
            <caption>本次試玩紀錄</caption>
            <thead><tr><th>難度</th><th>場次</th><th>勝率</th><th>答對率</th><th>有效率</th><th>想再玩</th></tr></thead>
            <tbody>{difficulty.map(d=>{
                const list = rows.filter(r=>r.level===d.id);
                const sum = key=>list.reduce((n,r)=>n+Number(r[key]),0);
                const replies = list.filter(r=>r.willing!=null);
                return <tr key={d.id}><th scope="row">{d.label}</th><td>{list.length}</td>
                    <td>{pct(sum('win'),list.length)}</td><td>{pct(sum('hits'),sum('questions'))}</td>
                    <td>{pct(sum('valid'),list.length)}</td>
                    <td>{replies.length ? replies.filter(r=>r.willing).length+' / '+replies.length : '—'}</td>
                </tr>;
            })}</tbody>
        </table>
        <small>有效率為獲得精通的場次比例。<br/>想再玩顯示願意人次／回覆人次。<br/>回大廳或重整後清除本表。</small>
    </section>;
}

function Results({ game, again, choose, friend, mastery, view, submit, busy, children }) {
    const { hp, hits, best, blocks, log, cursor } = game.state;
    const [a,b] = hp;
    const misses = log.filter(r => !r.correct);
    const [review, setReview] = useState(null);
    const [pick, setPick] = useState(null);
    const [all, setAll] = useState(false);
    const [details, setDetails] = useState(false);
    const report = useRef(null);
    useLayoutEffect(()=>{
        const scroller = report.current?.closest('.duel');
        if (scroller && !friend) scroller.scrollTop=0;
    },[details]);
    const q = review?.[0];
    const winner = a === b ? null : game.ids[a > b ? 0 : 1];
    const opponent = !friend && difficulty.find(d=>d.id===game.difficulty);
    useEffect(() => playVictory(winner), [winner]);
    if (details) return <div ref={report}>
        <header><button disabled={busy} onClick={()=>setDetails(false)}><ChevronLeft size={17}/>戰報</button></header>
        <HeroMastery palette={game.heroStyle?.palette} {...{view,submit,busy}}/>
    </div>;
    if (q) return <div className="duel-stack combat-review">
        <h2>錯題重練 · 還有 {review.length} 題</h2>
        <Options question={q} answer={pick} disabled={!!pick} reveal={!!pick}
            onChoose={id => { setPick(id); playCombatSound(id === q.target.id ? 'good':'miss'); }}/>
        {pick && <>
            <p className={pick===q.target.id?'mint':'rose'}>{pick===q.target.id?'✓ 答對了':'✕ 正解是「'+q.target.chinese+'」'}</p>
            <button className="primary" onClick={()=>{
                setReview(pick===q.target.id?review.slice(1):[...review.slice(1),q]);
                setPick(null);
            }}>{pick!==q.target.id?'再練一次':review.length===1?'完成訂正':'下一題'}</button>
        </>}
        <button onClick={()=>{setReview(null);setPick(null);}}>返回戰報</button>
    </div>;
    return <div ref={report} className="duel-stack combat-result">
        <small>{opponent && opponent.label+' · '}{hp.includes(0)?'擊倒':'時間到'} · 剩餘血量</small>
        <h1>{a===b?'平手':a>b?'勝利！':'落敗'}</h1>
        <div className="duel-result">
            {game.ids.map((id,i)=>{
                const style = game.styles?.[i] ?? (i===0 ? game.heroStyle : null);
                return <React.Fragment key={i}>
                {i===1 && <b>VS</b>}
                <div className={i?'duel-them':'duel-me'}>
                    <HeroPortrait style={style} size={84}>
                        <Hero id={id} palette={style?.palette} size={style && style.frame!=='off'?56:84}/>
                    </HeroPortrait><p>{moves[id].name}</p>
                    {friend && <FriendBadge style={style} showEntry/>}
                    <strong>{hp[i]}</strong><small>答對 {hits[i]} / {i?cursor:log.length} 題</small>
                    <small>最高 {best[i]} 連答</small>
                </div>
            </React.Fragment>})}
        </div>
        {friend || <>
            <p className="gold">雙方格擋 {blocks} 次 · 不計排位分</p>
            <DuelReport log={log} mastery={mastery} style={game.heroStyle}
                current={view?.count} details={view ? ()=>setDetails(true) : undefined}/>
            {children}
            <div className="duel-two"><button className="primary" onClick={again}>再戰一場</button><button onClick={choose}>重新選角</button></div>
        </>}
        {!!misses.length && (review?.length===0?<p className="mint">✓ 已完成訂正</p>:
            <button onClick={()=>{stopVictory();setReview(misses);}}>重練 {misses.length} 道錯題</button>)}
        <button onClick={()=>setAll(!all)}>{all?'只看錯題':'查看全部作答'} · {log.length} 題</button>
        <div className="duel-list">{(all?log:misses).map(r=><div key={r.at}>
            <div className="duel-between"><span>{r.target.word}</span>
                <span className={r.correct?'mint':'rose'}>{r.correct?'✓ 答對':r.id?'✕ 答錯':'逾時'}</span></div>
            <small>{r.target.chinese}{r.attack && ' · '+(r.attack.blocked!=null?'格擋':technique(game.ids[0],r.attack.streak))}</small>
        </div>)}</div>
    </div>;
}

function randomOpponent(roster,id,previous) {
    const choices=roster.filter(i=>i!==id && i!==previous);
    return choices[Math.floor(Math.random()*choices.length)];
}

function pendingFight(key) {
    try {
        const game = JSON.parse(sessionStorage.getItem(key));
        if (game?.eventId && game.state?.ended != null && Array.isArray(game.state.log))
            return {...game,heroStyle:game.heroStyle ?? game.frogStyle ?? null};
    } catch { /* storage unavailable */ }
    return null;
}

export default function DuelCombat({ hero, info, scene, back, onSaved, records, owned, submit, busy, combatKey, wallet }) {
    const [game,setGame] = useState(()=>pendingFight(combatKey));
    const [mastery,setMastery] = useState(null);
    const [id,setId] = useState(game?.ids[0] ?? hero);
    const roster = rosterIds(arenaNow(),owned);
    const [opponent,setOpponent] = useState(()=>game?.ids[1] ?? randomOpponent(roster,hero));
    const [stage,setStage] = useState(scene);
    const [levelId,setLevelId] = useState(()=>difficulty.find(d=>d.id===game?.difficulty)?.id ?? 'standard');
    const levelIndex = difficulty.findIndex(d=>d.id===levelId);
    const level = difficulty[levelIndex];
    // Optional local playtest. Keep only per-round totals in this mounted screen.
    const [trials,setTrials] = useState(()=>new URLSearchParams(location.search).has('study') ? {} : null);
    const trial = trials?.[game?.eventId];
    const [page,setPage] = useState(()=>game?'saving':new URLSearchParams(location.search).has('friends')?'friends':'choose');
    const [demo,setDemo] = useState({key:0});
    const [slow,setSlow] = useState(false);
    const [error,setError] = useState('');
    const [reduced] = useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
    const area = useRef(null);
    const choose = () => {setDemo({key:0});setPage('choose');};
    useEffect(() => {
        if (page === 'choose') return stopVictory;
    }, [page, id]);
    useLayoutEffect(()=>{area.current.closest('.duel').scrollTop=0;},[page]);
    useEffect(()=>{if(page!=='friends') playMusic(page==='play'?'duel':'arena');},[page]);
    const select = i => {
        const next=roster[(i+roster.length)%roster.length];
        if (next===opponent) setOpponent(id);
        setId(next);
        choose();
    };
    const shuffle = () => {
        setOpponent(randomOpponent(roster,id,opponent));
        setStage(pickDuelScene(stage).id);
        setDemo({key:0});
    };
    const start = () => {
        try {
            const draw=createDeck(info.pool);
            let question=draw();
            const card=next=>{ if (next) question=draw(); return question; };
            const state=createFight(planBot(createDeck(info.pool),levelIndex));
            const arena=page==='result'?pickDuelScene(stage).id:stage;
            setStage(arena);
            setGame({state,ids:[id,opponent],card,scene:equippedScene(wallet)?.id ?? arena,difficulty:level.id,eventId:createSessionId(),borrowed:!owned.includes(id),
                heroStyle:owned.includes(id) ? {...battleStyle(records,id,page==='result'),palette:heroPalette(wallet,id)} : null});
            playMusic('duel');
            setPage('play');
            playSound('countdown');
        } catch(e) {setError(e.message);}
    };
    const clearPending = () => {
        try { sessionStorage.removeItem(combatKey); } catch { /* retries use the same receipt */ }
    };
    const finish = async () => {
        // Only finished fights reach this point. Results need the log but not the deck.
        try { sessionStorage.setItem(combatKey,JSON.stringify(game)); } catch { /* retry in memory */ }
        setPage('saving');
        const result = await submit({kind:'combatMastery',eventId:game.eventId,hero:game.ids[0],
            borrowed:game.borrowed,rows:game.state.log});
        if (!result) return;
        clearPending();
        setMastery(result.mastery);
        if (trials && game.difficulty) {
            const {hp,hits,log} = game.state;
            const row = {level:game.difficulty,win:hp[0]>hp[1],hits:hits[0],
                questions:log.length,valid:!result.mastery.reason};
            setTrials(prev=>({...prev,[game.eventId]:row}));
        }
        setPage('result');
    };
    const spec = moves[id];
    return <div className="combat" ref={area}>
        {page==='friends'?<Friends {...{onSaved,CombatView,Results,playEvents,reduced,records,wallet}} hero={id} scene={stage} back={choose}/>:
        page==='play'?<Live game={game} reduced={reduced} choose={choose} done={finish}/>:
        page==='saving'?<div className="duel-stack">{busy?'正在結算精通…':<>
            <p>精通尚未儲存</p><button onClick={finish}>重試儲存</button><button onClick={()=>{clearPending();choose();}}>放棄本場精通</button>
        </>}</div>:
        page==='result'?<Results game={game} choose={choose} again={start} view={game.borrowed || !owned.includes(id) ? null : masteryView(records?.[id],id)} {...{mastery,submit,busy}}>
            {trial && <div className="combat-survey" role="group" aria-label="再戰意願">
                <p>還想再玩一次「{level.label}」嗎？（可略過）</p>
                {[true,false].map(value=><button key={String(value)} aria-pressed={trial.willing===value}
                    onClick={()=>setTrials({...trials,[game.eventId]:{...trial,willing:trial.willing===value?null:value}})}>
                    {value?'想再玩':'先休息'}</button>)}
            </div>}
        </Results>:
        page==='roster'?<>
            <header><button onClick={choose}><ChevronLeft size={17}/>返回</button>選擇出戰角色<span>{roster.length} 隻</span></header>
            <div className="combat-roster">{roster.map((i,position)=>
                <button key={i} aria-pressed={id===i} onClick={()=>select(position)}>
                    <Hero id={i} palette={heroPalette(wallet,i)} size={52} width={62}/><span>{moves[i].name}</span>
                </button>)}</div>
        </>:<>
            <header><button onClick={back}><ChevronLeft size={18}/>競技場</button>
                <h2>即時切磋</h2><button onClick={()=>setPage('roster')}><Grid3x3 size={16}/>選角</button></header>
            <Preview ids={[id,opponent]} scene={equippedScene(wallet)?.id ?? stage} palette={heroPalette(wallet,id)} reduced={reduced} key={demo.key+'-'+id+'-'+slow}
                demo={demo.tier} speed={slow ? .4 : 1}/>
            <div className="duel-stack combat-setup">
                <div className="combat-select">
                    <button aria-label="上一隻" onClick={()=>select(roster.indexOf(id)-1)}><ChevronLeft/></button>
                    <button onClick={()=>setPage('roster')}>{spec.name}<small>{roster.indexOf(id)+1} / {roster.length}　全部角色 ›</small></button>
                    <button aria-label="下一隻" onClick={()=>select(roster.indexOf(id)+1)}><ChevronRight/></button>
                </div>
                <div className="combat-speed">
                    <button className="duel-listen gold" onClick={()=>playVictory(id)}>
                        <Volume2 size={15}/>試聽勝利音效
                    </button>
                    <button aria-pressed={slow} onClick={()=>setSlow(!slow)}>
                        {reduced?'定格加長':'慢動作'} {slow?(reduced?'開':'開 · 0.4×'):'關'}
                    </button>
                    <button className="combat-shuffle" onClick={shuffle}><Shuffle size={14}/>換對手</button>
                </div>
                <div className="combat-demos">{[2,3,6].map(n=>
                    <button key={n} onClick={()=>{stopVictory();playMusic('arena');setDemo({key:demo.key+1,tier:n});}}>
                        <small>▶ {n===2?'2、5':n} 連答</small>{technique(id,n)}
                        <small>{n===2?'快招':n===3?'技能':'必殺'} · {move(0,n,0).power} 傷害</small>
                    </button>)}</div>
                <div className="combat-opponent">
                    <div className="combat-level" role="group" aria-label="對手難度">
                        {difficulty.map(d=><button key={d.id} aria-pressed={d.id===levelId} onClick={()=>setLevelId(d.id)}>{d.label}</button>)}
                    </div>
                    <p className="combat-profile" role="status">對手平均思考 <b>{level.ms/1000} 秒</b>，答對率約 <b>{Math.round(level.accuracy*100)}%</b>。</p>
                </div>
                {error&&<p role="alert">{error}</p>}
                <div className="combat-actions">
                {info.error?<button onClick={info.retry}>重試載入題庫</button>:!info.loading&&!info.unlocked?
                    <button onClick={back}>請先在單人挑戰答對 10 個單字</button>:
                    <button className="primary" disabled={info.loading} onClick={start}><Swords size={22}/>{info.loading?'準備題庫中…':'開始對戰'}</button>}
                <button className="friend-open" onClick={()=>setPage('friends')}>好友對戰<span>　·　開房或加入 ›</span></button>
                </div>
                {trials && <TrialSummary trials={trials}/>}
                <small>每場 {ROUND/1000} 秒 · 每題 {LIMIT/1000} 秒 · 不計排位分<br/>
                    {owned.includes(id)?'人機精通需答對 5 題以上、正確率達 50%，不可連續 3 題逾時。':'試用角色不累積精通。'}<br/>
                    普攻 {move(0,1,0).power} 點 · 技能 {move(0,3,0).power} 點 · 必殺 {move(0,6,0).power} 點<br/>
                    {GUARD/1000} 秒內同時答對互相格擋，時間到比血量。</small>
            </div>
        </>}
    </div>;
}
