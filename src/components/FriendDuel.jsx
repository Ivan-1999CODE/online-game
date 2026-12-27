import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, ExternalLink } from 'lucide-react';
import { friendRoomKey, profiles, trialPlayer } from '../utils/friend-profiles.js';
import { arenaWeekRange, getArenaWeeklyStats } from '../utils/arena-scoring.js';
import { moves } from '../utils/duel-moves.js';
import { ROUND } from '../utils/duel-combat.js';
import { playMusic, playSound } from '../utils/audio.js';
import { syncFriends } from '../../scripts/duel-local.js';
import { Hero } from './DuelHeroes.jsx';
import HeroPortrait from './HeroPortrait.jsx';
import FriendBadge from './FriendBadge.jsx';
import { friendStyle } from '../utils/friend-style.js';
import { rosterSize } from '../utils/duel-season.js';
import { arenaNow } from '../utils/arena-session-service.js';
import './friend-duel.css';

const user=trialPlayer(location.search);
const key=friendRoomKey(user);
const params=new URLSearchParams(location.search);
const invite=params.get('room')||'';
const accounts=['duoA','duoB'].includes(user)?['duoA','duoB','green','gold']:['ready','blue','green','gold'];
const others=accounts.filter(p=>p!==user);
const home='/?combat&friends&student=';
const roomLink=(code,student)=>location.origin+home+student+'&room='+code;

async function request(data) {
    const response=await fetch('/__friends',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...data,user}),signal:AbortSignal.timeout(3500)});
    const result=await response.json();
    if (!response.ok) throw Object.assign(Error(result.error),{invalid:response.status===400});
    return result;
}

function FriendHero({style,size}) {
    const inner=style.frame==='off'?size:Math.round(size*.66);
    return <div className="friend-portrait">
        <HeroPortrait style={style} size={size}>
            <Hero id={style.hero} size={inner} palette={style.palette}/>
        </HeroPortrait>
    </div>;
}

function FriendPlay({room,send,leave,CombatView,reduced,playEvents,waiting,styles}) {
    const {state,side,players,t,question}=room;
    const [quit,setQuit]=useState(false);
    const [now,setNow]=useState(t);
    // Entrance is decoration during the host's countdown, never a delay
    // before the first question. Late reconnects and rematches skip it.
    const [playEntry]=useState(()=>!room.rematch && t<=-1500);
    const previous=useRef(null);
    const anchor=useRef(null);
    useLayoutEffect(()=>{
        const last=previous.current;
        if(t<0 && (!last || Math.ceil(-last.t/1000)!==Math.ceil(-t/1000))) playSound('countdown');
        playEvents(state,last?.t??t-1,t,last?.state.lock?.at===state.lock?.at?state.lock:null,
            [players[side].hero,players[1-side].hero]);
        previous.current=room;
        anchor.current={t,at:performance.now()};
        setNow(t);
    },[room,playEvents]);
    useEffect(()=>{
        let frame;
        const tick=()=>{
            const a=anchor.current;
            const display=a.t+Math.min(210,performance.now()-a.at);
            setNow(a.t<0?Math.min(-1,display):Math.floor(display));
            frame=requestAnimationFrame(tick);
        };
        frame=requestAnimationFrame(tick);
        return ()=>cancelAnimationFrame(frame);
    },[]);
    return <>
        <CombatView {...{state,now,question,reduced,waiting,styles,playEntry}} ids={[players[side].hero,players[1-side].hero]}
            scene={room.scene} onChoose={id=>send('answer',{id,since:state.start})}
            controls={<button disabled={state.ended!=null} onClick={()=>setQuit(!quit)}>{quit?'取消':'離開'}</button>}/>
        {quit && <button className="friend-quit" onClick={leave}>確定退出 · 雙方不計分</button>}
        <small className="friend-live">{room.lag?'等待對手重新連線…':
            profiles[user]+' ↔ '+profiles[players[1-side].user]+'　·　主動作答 '+state.active+' 題　·　答對 '+state.hits[0]+' 題'}</small>
    </>;
}

function Invite({code}) {
    const [guest,setGuest]=useState(others[0]);
    const [notice,setNotice]=useState('');
    const link=roomLink(code,guest);
    const copy=async()=>{
        try {await navigator.clipboard.writeText(link);setNotice('已複製邀請連結');}
        catch {setNotice(link);}
    };
    return <>
        <div className="friend-accounts">{others.map(name=>
            <button key={name} aria-pressed={guest===name} onClick={()=>{setGuest(name);setNotice('');}}>{profiles[name]}</button>)}</div>
        <button className="primary" onClick={()=>window.open(link,'_blank','popup,noopener,width=465,height=840')}>
            <ExternalLink size={18}/>開第二個視窗 · {profiles[guest]}</button>
        <button onClick={copy}><Copy size={16}/>複製邀請連結</button>
        {notice&&<small>{notice}</small>}
        <small>若瀏覽器擋住新視窗，請在另一個視窗貼上邀請連結。</small>
    </>;
}

export default function Friends({hero,scene,back,onSaved,CombatView,Results,reduced,playEvents,records,wallet}) {
    const [id,setId]=useState(hero);
    const total=rosterSize(arenaNow(),wallet.owned);
    const preview=friendStyle(id,records,wallet);
    const [code,setCode]=useState(invite);
    const [room,setRoom]=useState(null);
    const [error,setError]=useState('');
    const [busy,setBusy]=useState(false);
    const [summary,setSummary]=useState(null);
    const [syncError,setSyncError]=useState(false);
    const [retry,setRetry]=useState(0);
    const box=useRef(null);
    const saved=useRef(onSaved);
    saved.current=onSaved;
    const equipment=useRef(null);
    equipment.current={records,wallet};
    const session=useRef(null);
    const current=useRef(null);
    const mounted=useRef(false);
    const pending=useRef(false);
    const phase=room?.phase;
    const resultId=room?.entry?.attempt.id;

    const reset=message=>{
        sessionStorage.removeItem(key);
        session.current=null;
        current.current=null;
        setRoom(null);
        setCode('');
        setError(message||'');
    };
    const send=async(op,extra={})=>{
        const poll=op==='poll';
        if(!poll && pending.current) return;
        if(!poll) {pending.current=true;setBusy(true);}
        const s=session.current;
        const prior=current.current;
        try {
            const me=prior?.players[prior.side];
            const selected=me?.hero??id;
            const style=op==='create'||op==='join'||(prior?.phase==='lobby'&&!me.ready)
                ?friendStyle(selected,equipment.current.records,equipment.current.wallet):undefined;
            const next=await request({...s,op,hero:selected,style,scene,match:prior?.match,...extra});
            if(!mounted.current||session.current!==s) return;
            if(next.seq<=(current.current?.seq??0)) return;
            if(next.phase==='closed') {
                if(prior?.phase==='result' && prior.match===next.match && op!=='leave') {
                    session.current=null;
                    sessionStorage.removeItem(key);
                    setRoom({...prior,departed:true});
                    return;
                }
                reset(op==='leave'?'':next.reason);
                return;
            }
            if(!s.code) {
                s.code=next.code;
                sessionStorage.setItem(key,JSON.stringify(s));
            }
            if(next.departed) {
                sessionStorage.removeItem(key);
                session.current=null;
            }
            current.current=next;
            setId(next.players[next.side].hero);
            setRoom(next);
            setError('');
        } catch(e) {
            if(!mounted.current||session.current!==s) return;
            if(e.invalid) reset(e.message);
            else setError('連線不穩，請確認本機服務。'+(s?.code?'正在重連…':'請再試一次。'));
        } finally {
            if(!poll){pending.current=false;setBusy(false);}
        }
    };
    const enter=op=>{
        if(pending.current) return;
        session.current={token:crypto.randomUUID()};
        send(op,op==='join'?{code}:{});
    };
    const leave=()=>session.current?send('leave'):reset();
    useEffect(()=>{
        mounted.current=true;
        history.replaceState(null,'',home+user);
        const raw=sessionStorage.getItem(key);
        let timer;
        if(raw) {
            const restoring=JSON.parse(raw);
            session.current=restoring;
            // Normal polling needs a room snapshot. Retry the first read too
            // if the original tab reloads while the connection is down.
            const resume=async()=>{
                await send('poll');
                if(mounted.current && session.current===restoring && !current.current)
                    timer=setTimeout(resume,500);
            };
            resume();
        }
        return ()=>{mounted.current=false;clearTimeout(timer);};
    },[]);
    useEffect(()=>{
        if(!room || room.departed) return;
        let cancelled=false,timer;
        const loop=async()=>{
            await send('poll');
            if(!cancelled) timer=setTimeout(loop,phase==='play'?80:400);
        };
        timer=setTimeout(loop,phase==='play'?80:300);
        return ()=>{cancelled=true;clearTimeout(timer);};
    },[phase,room?.departed]);
    useEffect(()=>{
        if(phase==='play') return;
        let ignore=false;
        setSyncError(false);
        request({op:'history'}).then(async({entries,quota})=>{
            if(ignore)return;
            const data=await syncFriends(entries);
            if(ignore)return;
            saved.current(data);
            const rows=Object.values(data.arenaHistory||{});
            const range=arenaWeekRange(Date.now());
            const total=list=>getArenaWeeklyStats(list,range).duel?.score??0;
            const week=total(rows);
            setSummary({week,used:quota.used,added:week-total(rows.filter(a=>a.id!==resultId)),id:resultId});
        }).catch(()=>{if(!ignore)setSyncError(true);});
        return ()=>{ignore=true;};
    },[phase,resultId,retry]);
    useLayoutEffect(()=>{box.current.closest('.duel').scrollTop=0;},[phase]);
    useEffect(()=>{playMusic(phase==='play'?'duel':'arena');},[phase]);
    const self=room?.players[room.side];
    const rival=room?.players[1-room.side];
    const styles=[self?.style,rival?.style];
    const ready=()=>{playMusic('arena');send('ready',{ready:!self.ready});};
    const rules=<div className="friend-rules">
        <b>週聯賽半分　勝 150 · 平 100 · 負 50</b>
        <small>雙方各主動作答至少 5 題、答對至少 1 題。任一方連續 3 題逾時、退出或斷線未恢復，雙方不計分。</small>
        <small>每對好友每天首場有效對戰計分，每人每天最多 2 場。超額仍可練習，不影響段位或獎勵。</small>
        <small>精通與外觀僅供展示。好友戰不累積精通、賽季任務或金幣。</small>
    </div>;
    const tally=summary && <small>今日好友計分 {summary.used} / 2 場　·　本週對戰 {summary.week} 分</small>;
    return <div ref={box} className="friends">
        {error&&<p role="alert">{error}</p>}
        {syncError&&<button onClick={()=>setRetry(retry+1)}>重新同步聯賽分數與錯題</button>}
        {!room?<><header><button disabled={busy} onClick={()=>{history.replaceState(null,'','/?combat&student='+user);back();}}><ChevronLeft size={17}/>選角</button><h2>好友對戰</h2><span>{profiles[user]}</span></header>
            <div className="duel-stack">
                <div className="friend-pick">
                    <button aria-label="上一隻" disabled={busy} onClick={()=>setId((id+total-1)%total)}><ChevronLeft/></button>
                    <div><FriendHero style={preview} size={85}/><p className="gold">{moves[id].name}</p>
                        <FriendBadge style={preview} showEntry/></div>
                    <button aria-label="下一隻" disabled={busy} onClick={()=>setId((id+1)%total)}><ChevronRight/></button>
                </div>
                {tally}
                <button className={invite?'':'primary'} disabled={busy} onClick={()=>enter('create')}>建立房間</button>
                <form onSubmit={e=>{e.preventDefault();enter('join');}}>
                    <input aria-label="房號" placeholder="6 位數房號" inputMode="numeric" autoComplete="off"
                        value={code} maxLength={6} onChange={e=>setCode(e.target.value.replace(/\D/g,''))}/>
                    <button className={invite?'primary':''} disabled={busy||code.length!==6}>加入房間</button>
                </form>
                {rules}
                <small>本機測試身分 · 兩個視窗請選不同玩家</small>
                <div className="friend-accounts">{accounts.map(name=>
                    <a key={name} aria-current={name===user?'page':undefined} href={home+name+(code?'&room='+code:'')}>{profiles[name]}</a>)}</div>
            </div></>:
        phase==='lobby'?<>
            <header><button onClick={leave}><ChevronLeft size={17}/>離房</button><h2>房號 {room.code}</h2><span>{profiles[user]}</span></header>
            <div className="duel-stack">
                <div className="duel-two">{[self,rival].map((p,i)=><div className="friend-seat" key={i}>
                    {p?<><b className={i?'rose':'mint'}>{profiles[p.user]}{i?'':'（你）'}</b>
                        <FriendHero style={p.style} size={78}/>
                        <p>{moves[p.hero].name}{p.ready?' ✓':''}</p>
                        <FriendBadge style={p.style} showEntry/>
                        <small>{p.reason||'本場可計分 · 剩 '+(2-p.used)+' 場'}</small></>:<b>等待好友加入…</b>}
                </div>)}</div>
                {!rival?<Invite code={room.code}/>:<>
                    <p>{ROUND/1000} 秒 · 各自作答 · 時間到比血量</p>
                    <button className="primary" disabled={busy} onClick={ready}>{self.ready?'已準備 · 取消':rival.ready?'準備開戰':'我準備好了'}</button>
                    <small>按下準備後鎖定外觀。雙方共用倒數，切換視窗不會暫停。</small>
                </>}
                {rules}
            </div></>:
        phase==='play'?<FriendPlay key={room.match} {...{room,send,leave,CombatView,reduced,playEvents,styles}} waiting={busy}/>:
        <Results game={{ids:[self.hero,rival.hero],state:room.state,styles}} friend={<>
            <div className="friend-rules">
                <b>好友賽 +{room.entry.points} 分 · 格擋 {room.state.blocks} 次</b>
                <small>精通僅供展示，本場不增加場次、金幣或賽季任務進度。</small>
                {room.entry.reason&&<p>{room.entry.reason}</p>}
                {summary?.id===room.match&&<><small>本週對戰實增 {summary.added} 分 · 每日取最高 5 場，每週 25 場</small>{tally}</>}
            </div>
            <small>{room.departed?'對手已離房':rival.ready?'對手邀你再戰':self.reason||'再戰沿用同一房號'}</small>
            <div className="duel-two"><button className="primary" disabled={busy||room.departed} onClick={ready}>
                {self.ready?'取消再戰':'再戰一場'}</button><button onClick={leave}>離開房間</button></div>
        </>}/>}
    </div>;
}
