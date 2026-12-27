import React, {useState, useRef, useLayoutEffect} from 'react';
import {Flag,Check} from 'lucide-react';
import {seasonStatus} from '../utils/duel-season.js';
import {arenaDateKey} from '../utils/arena-scoring.js';
import {arenaNow} from '../utils/arena-session-service.js';
import {createSessionId} from '../utils/session-id.js';
import './season-missions.css';

export function SeasonLink({w,open}) {
    const {goals,key} = seasonStatus(w,arenaNow());
    const ready = goals.filter(g=>g.ready).length;
    const owned = goals.filter(g=>g.owned).length;
    return <button className="duel-between season-link" onClick={()=>open('season')}>
        <span className="gold"><Flag size={17}/> 賽季任務</span>
        <span>{!key?'休賽中':!goals.length?'敬請期待':ready?ready+' 隻可領取':owned+' / '+goals.length+' 隻'} ›</span>
    </button>;
}

const date = ms=>arenaDateKey(ms).slice(5).replace('-','/');
export default function SeasonMissions({w,submit,busy,open,Hero}) {
    const {goals,key,title,days,end,deadline} = seasonStatus(w,arenaNow());
    const [pending,setPending] = useState(null);
    const [notice,setNotice] = useState('');
    const box = useRef(null);
    useLayoutEffect(()=>{
        if (pending) box.current?.scrollIntoView({block:'nearest'});
    },[pending,w.revision]);
    const claim = async action=>{
        setNotice('');
        const result = await submit(action);
        setPending(null);
        if (result && !result.stale) setNotice('已取得'+goals.find(g=>g.id===action.id).name+'，可到圖鑑換角。');
    };
    const request = goal=>{
        const action = {kind:'claimSeason',id:goal.id,seasonKey:key,revision:w.revision,eventId:createSessionId()};
        if (goal.field==='coins') {setNotice('');setPending(action);}
        else claim(action);
    };
    return <div className="duel-stack season-missions">
        <div className="duel-between"><h2>賽季任務</h2><span className="gold">{title}</span></div>
        {!goals.length ? <p>{key?'本季角色尚未公布。':'休賽中，'+date(end)+' 開季。'}已取得的角色與精通永久保留。</p> : <>
            <div className="duel-between season-deadline">
                <span>台北時間 {deadline.replaceAll('-','/')} 23:59 截止</span>
                <b>剩 {days} 天</b>
            </div>
            {goals.map(g=>{
                const pay = g.field==='coins';
                const confirm = pending?.id===g.id;
                const stale = pending && (pending.revision!==w.revision || !g.ready);
                return <section className="season-goal" key={g.id} data-kind={g.field} aria-label={g.name}>
                    <div className="season-portrait"><Hero id={g.id} size={84}/></div>
                    <div className="season-detail">
                        <h3 className="duel-between">{g.name}<small>{g.week===1?'開季':'第 '+g.week+' 週'} · {date(g.opens)}</small></h3>
                        <div className="duel-between"><span>{g.label}</span>
                            <b>{g.count} / {g.target} {g.unit}</b>
                        </div>
                        <div className="duel-meter"><div style={{width:g.count/g.target*100+'%'}}/></div>
                        {!confirm && <button disabled={busy || !!pending || !g.ready} className={g.ready?'primary':''}
                            onClick={()=>request(g)}>
                            {g.owned?<><Check size={16}/> 已取得</>:!g.open?date(g.opens)+' 開放':
                                !g.ready?'還差 '+(g.target-g.count)+' '+g.unit:pay?'兌換 · '+g.target+' 金幣':'領取'+g.name}
                        </button>}
                    </div>
                    {confirm && <div className="shop-notes" role="group" aria-label="確認兌換角色" ref={box}>
                        <p>花 {g.target} 枚金幣兌換「{g.name}」？</p>
                        <small>{stale?'餘額或收藏已更新，請重新確認。':'兌換後剩 '+(w.coins-g.target)+' 枚金幣'}</small>
                        <div className="duel-two">
                            <button autoFocus disabled={busy} onClick={()=>setPending(null)}>取消</button>
                            <button disabled={busy || stale} className="primary" onClick={()=>claim(pending)}>確認兌換</button>
                        </div>
                    </div>}
                </section>;
            })}
            {notice && <p className="mint" role="status">{notice}</p>}
            <div className="season-rules">
                <small>單字題在單人挑戰、排位賽或休閒賽完賽後累計，每次答對都算。金幣可用原有餘額。</small>
                <small>第 10 週起，排位賽或休閒賽每場答對至少 5 題算 1 場，勝負皆可。掛機、中離與訂正不計。</small>
                <small>請在季末前領取。換季時任務和排位重新開始，已取得的角色、外觀與精通永久保留。</small>
            </div>
        </>}
        <button onClick={()=>open('album')} disabled={busy}>前往角色圖鑑 ›</button>
    </div>;
}
