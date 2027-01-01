import React, {useState} from 'react';
import {ChevronLeft, ChevronRight, Check, BookOpen} from 'lucide-react';
import {arenaWeekRange} from '../utils/arena-scoring.js';
import {arenaNow} from '../utils/arena-session-service.js';
import {createSessionId} from '../utils/session-id.js';
import {masteryView} from '../utils/hero-mastery.js';
import {DAILY_COINS, heroes} from '../utils/duel-rewards.js';
import {palettes, scenery, heroPalette, equippedScene} from '../utils/duel-shop.js';
import {studyStatus} from '../utils/duel-study.js';
import HeroPortrait from './HeroPortrait.jsx';
import './duel-shop.css';

export function StudyLink({study,w,open}) {
    const {goals,count} = studyStatus(study,w,arenaNow());
    const next = goals.find(g=>!g.claimed);
    return <button className="duel-between study-link" onClick={()=>open('tasks')}>
        <span className="mint"><BookOpen size={17}/> 跨日學習</span>
        <span>{!next?'全部領完':next.canClaim?'可領 '+next.coins+' 金幣':
            next.ready?'明天再領':count+' / '+next.words+' 字'} ›</span>
    </button>;
}

function StudyPanel({status,study,w,submit,busy}) {
    const {date,goals,count,room} = status;
    const [notice,setNotice] = useState('');
    const claim = async goal => {
        setNotice('');
        const result = await submit({kind:'claimStudy',id:goal.words,date,revision:w.revision,eventId:createSessionId()});
        if (result && !result.stale) setNotice('已領取 '+result.earned+' 枚金幣');
    };
    const waiting = Object.entries(study?.waiting || {});
    const review = waiting.filter(([key])=>key<date).flatMap(([,words])=>words);
    const later = study?.waiting?.[date] || [];
    const total = goals.at(-1).words;
    return <>
        <div className="shop-notes">
            <h3 className="duel-between"><span>跨日學習</span><span className="mint">{count>=total?'累積 '+count:count+' / '+total} 字</span></h3>
            <div className="duel-meter"><div style={{width:Math.min(100,count/total*100)+'%'}}/></div>
            {count>=total && <small className="mint">金幣目標全達成，跨日答對仍會累積到排位晉級進度。</small>}
            <p>同一單字在台北時間不同的兩天答對，就累計 1 字。每種拼法只算一次。</p>
            <small>完成單人挑戰、排位賽或休閒賽都能累計。掛機、訂正和片語不計，與出戰場次分開。</small>
        </div>
        {(count<total || waiting.length>0) && <div className="shop-review">
            {review.length>0 && <p>今天可複習 {review.length} 字<small lang="en">{review.slice(0,5).join(' · ')}{review.length>5?' …':''}</small></p>}
            {later.length>0 && <p>明天起可複習 {later.length} 字<small lang="en">{later.slice(0,5).join(' · ')}{later.length>5?' …':''}</small></p>}
            {!waiting.length && <small>今天先答對單字，明天再來複習。</small>}
        </div>}
        {goals.map(g=><div className="shop-goal duel-between" key={g.words}>
            <div>{g.words} 字 <span className="gold">＋{g.coins} 金幣</span></div>
            <button className={g.canClaim?'primary':''} disabled={busy || !g.canClaim} onClick={()=>claim(g)}>
                {g.claimed?'已領取':g.canClaim?'領取':g.ready?'明天再領':'還差 '+(g.words-count)+' 字'}
            </button>
        </div>)}
        {notice && <p role="status" className="mint">{notice}</p>}
        <small>每個目標限領一次。今天還能獲得 {room} 枚金幣，額度不足時會保留領取資格。</small>
    </>;
}

const tabs = {palette:'配色',scene:'場景',heroes:'角色',tasks:'任務'};
function Showroom({w,tab,rotation,mastery,submit,busy,Hero}) {
    const paint = tab==='palette';
    const options = paint ? [{id:null,name:'原色'},...palettes] : [{id:null,name:'免費輪替'},...scenery];
    const [preview,setPreview] = useState(w.hero);
    const hero = w.owned.includes(preview)?preview:w.hero;
    const current = paint?heroPalette(w,hero):equippedScene(w)?.id ?? null;
    const [id,select] = useState(current ?? options[1].id);
    const [pending,setPending] = useState(null);
    const confirmBox = React.useRef(null);
    React.useLayoutEffect(()=>{
        if (pending) confirmBox.current.scrollIntoView({block:'nearest'});
    },[pending]);
    const [notice,setNotice] = useState('');
    const item = options.find(p=>p.id===id);
    const owned = id===null || w.cosmetics?.includes(id);
    const scene = paint ? equippedScene(w) ?? rotation : id ? item : rotation;
    const style = masteryView(mastery?.[hero],hero);
    const change = step => {
        const next = (w.owned.indexOf(hero)+step+w.owned.length)%w.owned.length;
        setPreview(w.owned[next]);
        setNotice('');
    };
    const request = kind => ({kind,id,slot:tab,revision:w.revision,week:arenaWeekRange(arenaNow()).startMs,
        eventId:createSessionId(),...(paint && kind==='wearCosmetic'?{hero}:{})});
    const save = async action => {
        setNotice('');
        const result = await submit(action);
        setPending(null);
        if (result && !result.stale) setNotice(action.kind==='buyCosmetic'?'已購買，可立即套用':'已套用'+item.name);
    };
    return <>
        <div className="shop-stage" data-scene={scene.id}>
            {paint && w.owned.length>1 && <button aria-label="上一位角色" disabled={!!pending || busy} onClick={()=>change(-1)}><ChevronLeft/></button>}
            <HeroPortrait style={style} size={112}>
                <Hero id={hero} palette={paint?id:heroPalette(w,hero)} size={style.frame==='off'?110:76} width={style.frame==='off'?146:76}/>
            </HeroPortrait>
            {paint && w.owned.length>1 && <button aria-label="下一位角色" disabled={!!pending || busy} onClick={()=>change(1)}><ChevronRight/></button>}
            <span>{paint?heroes[hero]:scene.name} · 預覽</span>
        </div>
        <div className="shop-options">
            {options.map(p=><button key={p.id || 'free'} aria-pressed={id===p.id} disabled={!!pending || busy}
                onClick={()=>{select(p.id);setNotice('');}}>
                {paint?<i style={{'--paint':p.color}}/>:<i data-scene={p.id || rotation.id}/>}
                {p.name}
                <small>{current===p.id?<><Check size={13}/>套用中</>:!p.id?'免費':w.cosmetics?.includes(p.id)?'已擁有':p.price+' 枚'}</small>
            </button>)}
        </div>
        {pending?<div ref={confirmBox} role="group" aria-label="確認購買外觀" className="shop-notes">
            <p>花 {item.price} 枚金幣購買「{item.name}」？</p>
            <small>購買後剩 {pending.revision===w.revision?w.coins-item.price:'—'} 枚金幣</small>
            <div className="duel-two">
                <button autoFocus disabled={busy} onClick={()=>setPending(null)}>取消</button>
                <button className="primary" disabled={busy || pending.revision!==w.revision}
                    onClick={()=>save(pending)}>確認購買</button>
            </div>
            {pending.revision!==w.revision && <small>餘額或收藏已更新，請取消後重新確認。</small>}
        </div>:owned?
            <button className={current!==id?'primary':''} disabled={current===id || busy} onClick={()=>save(request('wearCosmetic'))}>
                {current===id?'已套用':id?'套用'+tabs[tab]:'恢復'+item.name}
            </button>:
            <button className={w.coins>=item.price?'primary':''} disabled={busy || w.coins<item.price} onClick={()=>setPending(request('buyCosmetic'))}>
                {w.coins<item.price?'還差 '+(item.price-w.coins)+' 枚金幣':'購買 · '+item.price+' 金幣'}
            </button>}
        {notice && <p role="status" className="mint">{notice}</p>}
        <small>{paint?'配色永久保留，所有已擁有的角色都能分別套用。試看不會更換出戰角色。':'場景永久保留，套用後會出現在大廳和人機對戰。可隨時恢復免費輪替。'}</small>
        <small>精通獎勵只能靠出戰解鎖。</small>
    </>;
}

export default function DuelShop({w,study,children,tab,setTab,seasonLink,...props}) {
    const status = studyStatus(study,w,arenaNow());
    return <div className="duel-stack duel-shop">
        <div className="duel-between"><h2>金幣商店</h2><small>今日金幣 <b className="gold">{status.earned} / {DAILY_COINS}</b></small></div>
        <div className="shop-tabs">
            {Object.entries(tabs).map(([id,title])=><button key={id} disabled={props.busy} aria-pressed={tab===id}
                onClick={()=>setTab(id)}>{title}{id==='tasks' && status.goals.some(g=>g.canClaim) && <i/>}</button>)}
        </div>
        {tab==='tasks' && seasonLink}
        {tab==='heroes'?children:tab==='tasks'?<StudyPanel {...{status,w,study}} submit={props.submit} busy={props.busy}/>:
            <Showroom key={tab} {...{tab,w}} {...props}/>}
        <details className="shop-rules"><summary>如何獲得金幣？</summary>
            <small>單人挑戰完賽得 10 枚。排位及休閒賽勝利得 15 枚，平手得 10 枚，落敗得 5 枚。</small>
            <small>對戰未答對任何題目或連續 3 題逾時，本場與訂正不發金幣，也不消耗首場加成。</small>
            <small>每日首場與每次全對各加 10 枚。每天首次完成錯題訂正另得 10 枚。</small>
            <small>含跨日任務每天最多 {DAILY_COINS} 枚，台北時間午夜重設。升階獎勵另計。</small>
        </details>
    </div>;
}
