import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Play, Pause } from 'lucide-react';
import { advance, ROUND, LIMIT } from '../utils/duel-combat.js';
import { moves, phase, technique } from '../utils/duel-moves.js';
import { playCombatSound, playSound, prepareVictory } from '../utils/audio.js';
import CombatStage from './CombatStage.jsx';
import FriendBadge from './FriendBadge.jsx';
import './duel-combat.css';

export function Options({ question, answer, reveal, onChoose, disabled }) {
    return <>
        <div className="duel-prompt"><small>選出正確的中文</small>{question.target.word}</div>
        <div className="duel-two duel-options">
            {question.options.map((o, i) => <button key={o.id} disabled={disabled} onClick={() => onChoose(o.id)}
                className={reveal && o.id === question.target.id ? 'right' :
                    answer === o.id ? (reveal ? 'miss' : 'chosen') : ''}>
                <span>{reveal && o.id === question.target.id ? '✓' : reveal && answer === o.id ? '✕' : 'ABCD'[i]}</span>{o.chinese}
            </button>)}
        </div>
    </>;
}

export function playEvents(state, previous, now, oldLock, ids) {
    if (state.lock && state.lock !== oldLock && now-state.lock.at < 300)
        playCombatSound(state.lock.correct?'good':'miss');
    for (const a of state.effects) {
        if (a.blocked > previous && !a.side) playCombatSound('block');
        if (a.landed > previous) playCombatSound(a.tier?'special':'hit',moves[ids[a.side]].sound,phase(a.streak));
    }
}

export function Live({ game, reduced, done, choose, controls }) {
    const { state, ids, scene, card } = game;
    const [now, setNow] = useState(controls ? 0 : -3000);
    const [paused, setPaused] = useState(false);
    const clock = useRef(null);
    const frozen = useRef(now);
    const end = useRef(done);
    end.current = done;
    const update = id => {
        if (clock.current===null) return;
        const t = Math.floor(performance.now()-clock.current);
        const previous = frozen.current;
        if (t<0) {
            if (Math.ceil(-previous/1000)!==Math.ceil(-t/1000)) playSound('countdown');
        } else {
            const oldLock=state.lock;
            advance(state,t,card,id);
            playEvents(state,previous,t,oldLock,ids);
            if (state.ended!=null && t>=Math.max(state.ended+850,state.lock?.until??0)) {
                clock.current = null;
                end.current();
                return;
            }
        }
        frozen.current=t;
        setNow(t);
    };
    useLayoutEffect(()=>{
        if (paused) return;
        clock.current=performance.now()-frozen.current;
        let frame;
        const loop = () => {
            if (clock.current===null) return;
            if (performance.now()-clock.current-frozen.current>=24) update();
            frame=requestAnimationFrame(loop);
        };
        const hide = () => { if (document.hidden && !controls) setPaused(true); };
        document.addEventListener('visibilitychange',hide);
        frame=requestAnimationFrame(loop);
        return ()=>{
            clock.current=null;
            document.removeEventListener('visibilitychange',hide);
            cancelAnimationFrame(frame);
        };
    },[paused,game]);
    return <CombatView {...{ids,scene,state,now,reduced,paused,setPaused,choose,controls}} question={card()} heroStyle={game.heroStyle}
        onChoose={id=>{if (!state.lock) update(id);}}/>;
}

export function CombatView({ids,scene,state,now,reduced,paused,setPaused,choose,question,onChoose,controls,waiting,heroStyle,styles,playEntry}) {
    const [first, second] = ids;
    useEffect(() => prepareVictory(first, second), [first, second]);
    const lock=state.lock;
    const over=state.ended!=null || now>=ROUND;
    const left=Math.max(0,Math.min(ROUND,ROUND-now));
    const remaining=Math.max(0,Math.min(LIMIT, left, state.start+LIMIT-(lock?.at??now)));
    const streak=state.streak[0];
    const next=[2,3,5,6].find(n=>n>streak%6);
    return <div className="combat-play">
        <header><b>第 {(state.count??state.log.length)+(lock?0:1)} 題</b>
            <span className={left<=10000?'rose':'gold'}>{Math.ceil(left/1000)} 秒</span>
            {controls ? React.cloneElement(controls,{disabled:over}) : <button disabled={over} onClick={()=>setPaused(!paused)}>{paused?<Play size={15}/>:<Pause size={15}/>}{paused?'繼續':'暫停'}</button>}
        </header>
        <CombatStage {...{ids,scene,state,now,reduced,styles,playEntry}} heroStyle={now<0 && heroStyle} palette={heroStyle?.palette}/>
        {paused?<div className="duel-stack"><h2>對戰暫停</h2>
            <button className="primary" onClick={()=>setPaused(false)}>繼續作答</button>
            <button onClick={choose}>結束試玩，返回選角</button></div>:
        now<0||!question?<div className="duel-stack combat-count">
            {styles && <div className="duel-two">{styles.map((style,i)=><FriendBadge key={i} style={style}/>)}</div>}
            <h2>準備開戰</h2><b key={Math.ceil(-now/1000)}>{Math.ceil(-now/1000)}</b>
            <p>答對就攻擊 · 同時答對互相格擋</p></div>:
        <div className="duel-stack combat-cards">
            <div className={'combat-status '+(lock?(lock.correct?'good':'bad'):'')} role="status">
                {lock ? lock.correct ? '✓ 答對了！　'+streak+' 連答' :
                    (lock.id?'✕ 答錯':'時間到')+' · 正解是「'+question.target.chinese+'」'
                    : over?'對戰結束':`再答對 ${next-streak%6} 題 · ${technique(ids[0],next)}`}
            </div>
            <div className="duel-meter"><div style={{width:100*remaining/LIMIT+'%'}}/></div>
            <Options key={state.start} question={question} answer={lock?.id} disabled={!!lock||over||waiting}
                reveal={!!lock} onChoose={onChoose}/>
            <div className="combat-chain" aria-label="連答進度">{[1,2,3,4,5,6].map(n=>
                <i key={n} className={n<=((streak-1)%6)+1?'on':''}>{n===3?'技':n===6?'必':phase(n)===2?'快':n}</i>)}</div>
        </div>}
    </div>;
}
