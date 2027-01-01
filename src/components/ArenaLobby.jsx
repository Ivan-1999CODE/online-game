import React, { useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, Flag, Medal, Menu, Trophy } from 'lucide-react';
import { Hero, CombatTitle } from './DuelHeroes.jsx';
import { heroes } from '../utils/duel-rewards.js';
import { heroPalette } from '../utils/duel-shop.js';
import { ranks, rankAt, trainingKey, hasFounderMedal } from '../utils/duel-ranks.js';
import './arena-lobby.css';

const worlds = [
    ['夕陽古堡','#ffce82'], ['翡翠瀑布遺跡','#acffbb'], ['熔岩工業城','#ff974f'],
    ['月光冰雪王國','#e9f9ff'], ['黃金聖殿','#ffde69'], ['極光浮空島','#61ffde'],
    ['藍晶洞窟','#73ecff'], ['星空魔法塔','#e2acff'], ['日蝕天界之門','#ffdb77']
];
const navigation = [[Trophy,'排位榜','standings'],[Flag,'任務','missions'],[BookOpen,'圖鑑','album'],[Menu,'更多','more']];
export const isArenaTab = page => navigation.some(([, , key]) => key === page);

export function ArenaNav({current, open}) {
    return <nav className="arena-nav" aria-label="競技場功能">
        {navigation.map(([Icon,name,page]) =>
            <button key={page} aria-current={current === page ? 'page' : undefined} onClick={()=>open(page)}>
                <Icon aria-hidden="true"/>{name}
            </button>)}
    </nav>;
}

const scenes = ranks.flatMap(rank=>rank.starts).map(score=>rankAt(score));

function Landscape({rank, w, open, preview}) {
    const {index, label, starts, min, color} = rank;
    const stage = index===8 ? 2 : starts.indexOf(min);
    const [world,light] = worlds[index];
    return <div className="lobby-world" data-rank={index} data-step={stage} style={{
        '--col':index%3*50+'%', '--row':Math.floor(index/3)*50+'%', '--glow':light, '--metal':color}}>
        <div role="img" aria-label={world} className="world-art"/>
        <div className="sky-lights" aria-hidden="true">
            {stage>0 && index===0 && [[79,43],[84,38],[87,39],[90,34],[93,41],[97,36]].map(([x,y])=>
                <i className="window-light" key={x} style={{left:x+'%',top:y+'%'}}/>)}
            {stage>0 && Array.from({length:stage===2?35:10},(_,i)=>
                <i key={'p'+i} className={stage===2 && i%3===0?'star':'mote'}
                    style={{left:(i*37+13)%99+'%',top:(i*23+7)%76+'%',animationDelay:-i*.43+'s'}}/>)}
        </div>
        <button className="lobby-rank" onClick={()=>open('ranks')} aria-label={label+' · 段位與升階進度'}>{label}</button>
        <button className="lobby-hero" aria-label={'更換角色，目前是'+heroes[w.hero]} onClick={()=>open('album')}>
            <Hero id={w.hero} palette={heroPalette(w,w.hero)} size={116} width={132}/>
        </button>
        {preview && <div className="land-preview">
            <button aria-label="上一階" onClick={()=>preview(-1)}>‹</button>
            <span>預覽 · {world}</span>
            <button aria-label="下一階" onClick={()=>preview(1)}>›</button>
        </div>}
    </div>;
}

export default function ArenaLobby({w, division, season, data, info, open, back, start, pending, finish, busy, error, ranked, setRanked}) {
    // Local scenery browser never changes the player's match or stored rank.
    const preview=import.meta.env.DEV && __DUEL_TRIAL__ && new URLSearchParams(location.search).has('scenery');
    const [position,setPosition]=useState(()=>scenes.findIndex(r=>r.min===division.min));
    const limited=season.key===trainingKey && !hasFounderMedal(data.duelSeasons);
    const ready=!pending && !info.loading && !info.error && info.unlocked;
    const mode=ranked && !!season.key;
    const action=pending?()=>finish(pending):info.error?info.retry:!info.unlocked?back:()=>start(null,mode);
    return <div className="arena-home">
        <div className="home-title">
            <button onClick={back} aria-label="世界地圖"><ChevronLeft strokeWidth={3}/></button>
            {import.meta.env.DEV && __DUEL_TRIAL__ ? <CombatTitle onUnlock={()=>open('combat')}/> : <h1>英雄競技場</h1>}
        </div>
        <Landscape w={w} open={open} rank={preview?scenes[position]:division}
            preview={preview?delta=>setPosition(n=>(n+delta+scenes.length)%scenes.length):null}/>
        <div className="home-actions">
            {error && <p role="alert">{error}</p>}
            {ready ? <div className="home-modes" role="group" aria-label="對戰模式">
                <button disabled={!season.key} aria-pressed={mode} onClick={()=>setRanked(true)}>{season.key?'排位賽':'休賽中'}</button>
                <button aria-pressed={!mode} onClick={()=>setRanked(false)}>休閒賽</button>
            </div> : <p>{pending?'上場對戰尚未儲存':info.loading?'正在核對題庫…':info.error?'無法載入題庫':'已答對 '+info.count+' / 10 個單字，達標即可對戰'}</p>}
            <button className="home-start" disabled={busy || (!pending && info.loading)} onClick={action}>
                {pending?'重試上場結算':info.loading?'準備中…':info.error?'重試':ready?'開始對戰':'前往單人挑戰'}
            </button>
            {limited && <button className="home-event" onClick={()=>open('missions')}>
                <b>期間限定</b><Medal/>完成 1 場排位賽，獲得限定勳章<ChevronRight/>
            </button>}
        </div>
        <ArenaNav open={open}/>
    </div>;
}
