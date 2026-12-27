import React, { useState } from 'react';
import { Check, LockKeyhole, RotateCcw, ChevronLeft, ChevronRight } from 'lucide-react';
import { masteryThemes } from '../utils/mastery-themes.js';
import { HeroBadge } from './MasteryArt.jsx';
import { createSessionId } from '../utils/session-id.js';
import { Hero } from './DuelHeroes.jsx';
import HeroPortrait from './HeroPortrait.jsx';

export default function HeroMastery({view,submit,busy,browse,select,palette}) {
    const ids = browse?.slice().sort((a,b)=>a-b);
    const step = delta => select(ids[(ids.indexOf(view.hero)+delta+ids.length)%ids.length]);
    return <div className="duel-stack tea-page">
        {ids?.length>1 && <div className="mastery-browse">
            <button aria-label="上一隻精通" disabled={busy} onClick={()=>step(-1)}><ChevronLeft size={18}/></button>
            <span>已擁有角色　{ids.indexOf(view.hero)+1} / {ids.length}</span>
            <button aria-label="下一隻精通" disabled={busy} onClick={()=>step(1)}><ChevronRight size={18}/></button>
        </div>}
        <MasteryDetails key={view.hero} {...{view,submit,busy,palette}}/>
    </div>;
}

function MasteryDetails({view,submit,busy,palette}) {
    const [cycle,replay] = useState(0);
    const [preview,setPreview] = useState(null);
    const {hero,count,tier,level,next,frame,entrance,remaining,progress} = view;
    const {name,title,rewards,frames,entrance:move} = masteryThemes[hero];
    const shown = preview ?? frame;
    const frameName = value => rewards[value==='still'?2:4].name;
    const save = async (option,value) => {
        setPreview(null);
        const result = await submit({kind:'heroStyle',hero,eventId:createSessionId(),option,value});
        if (result && option==='entrance') replay(0);
    };
    const player = import.meta.env.DEV && __DUEL_TRIAL__ && new URLSearchParams(location.search).get('student');
    const demo = hero===0 && player && /^frog(29|59|199)?$/.test(player);
    return <>
        <div className="tea-heading" aria-live="polite"><h2>{name}精通</h2><span>{count} 場</span></div>
        <div className={'tea-show'+(shown==='orbit'?' tea-night':'')}>
            <HeroPortrait key={cycle} style={{hero,frame:shown,entrance:entrance || cycle>0}} size={138} play>
                <Hero id={hero} palette={palette} size={shown==='off'?108:93}/>
            </HeroPortrait>
            <div className="tea-info">
                <div className="tea-title">{tier>0 && <HeroBadge hero={hero}/>}{tier>=2?title:name}</div>
                <strong>{level}</strong>
                <small>{tier} / {rewards.length} 項獎勵已解鎖</small>
                <button className="tea-play" disabled={busy} onClick={()=>replay(n=>n+1)}><RotateCcw size={15}/>{tier>=4?'重播出場':'預覽出場動畫'}</button>
                <small className="tea-reduced">已減少動態效果</small>
            </div>
            {tier<5 && <>
            <div className="tea-actions">
                {['still','orbit'].filter(value=>value==='orbit'||tier<3).map(value=>
                    <button key={value} disabled={busy} aria-pressed={preview===value}
                        onClick={()=>setPreview(preview===value?null:value)}>
                        {preview===value?'結束試戴':'試戴'+frames[value]}
                    </button>)}
            </div>
            {preview && <small role="status">試戴中 · {frameName(preview)}，尚未裝備</small>}
            </>}
        </div>
        <div className="tea-progress">
            {next ? <><div className="duel-between"><b>下一級 · {next.level}</b><span>還差 {remaining} 場</span></div>
                <div className="tea-meter" role="progressbar" aria-label={'距離'+next.name}
                    aria-valuenow={count} aria-valuemin={rewards[tier-1]?.at || 0} aria-valuemax={next.at}
                    aria-valuetext={'還差 '+remaining+' 場'}><i style={{width:progress*100+'%'}}/></div>
                <small>{next.at} 場解鎖{next.name}</small></> : <b>已解鎖所有{name}獎勵</b>}
        </div>
        {tier>=3 && <div className="tea-controls">
            <div role="group" aria-label={'選擇'+name+'頭框'}>頭框
                {Object.entries(frames).map(([value,label])=><button key={value} data-frame={value}
                    disabled={busy || (value==='orbit' && tier<5)} aria-pressed={frame===value}
                    onClick={()=>{setPreview(null);if(frame!==value)save('frame',value);}}>{label}</button>)}
            </div>
            {tier>=4 && <div>{move}<button role="switch" aria-checked={entrance} disabled={busy}
                onClick={()=>save('entrance',!entrance)}>出場動畫{entrance?'開啟':'關閉'}</button></div>}
        </div>}
        <div className="duel-between"><b>精通獎勵</b><small>{tier<3?'頭框於 30 場開放裝備'
            : frame==='off'?'未裝備頭框':'已裝備 · '+frameName(frame)}</small></div>
        <ol className="tea-milestones">{rewards.map(({at,level,name},i)=>
            <li key={at} className={i<tier?'earned':i===tier?'next':''}>
                <b>{at} 場</b><span>{level}<small>{i===1?'稱號 · ':''}{name}</small></span>
                {i<tier?<Check size={18} aria-label="已解鎖"/>:<LockKeyhole size={16} aria-label="未解鎖"/>}
                <small>{i<tier?'已解鎖':'差 '+(at-count)+' 場'}</small>
            </li>)}</ol>
        <div className="tea-notes">
            <b className="gold">精通怎麼算？</b>
            <p>用已擁有的角色完賽，自己答對至少 5 題，贏、輸、平手都算 1 場。連續 3 題逾時，整場不算。</p>
            <p>排位賽和休閒賽共用進度。每隻角色分開累積，跨季保留。中離、單人練習和訂正不計。</p>
            {import.meta.env.DEV && __DUEL_TRIAL__ && <p>即時人機戰另需正確率達 50%，逾時算錯。試用角色、好友對戰不計。</p>}
        </div>
        {demo && <div className="tea-demo">本機試玩 · 切換獨立存檔
            <div>{['frog29','frog59','frog199','frog'].map((name,i)=>
                <a key={name} aria-current={name===player?'page':undefined} href={'/?combat&student='+name+'&mastery'}>
                    {['29 場','59 場','199 場','全解鎖'][i]}</a>)}</div>
            <small>數字為起始場數。回競技場打休閒賽即可測試解鎖。</small>
        </div>}
    </>;
}
