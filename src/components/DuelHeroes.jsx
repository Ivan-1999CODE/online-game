import React, { useLayoutEffect, useRef, useState } from 'react';
import { BookOpen, Store, Ticket, Coins, ChevronLeft, ChevronRight, MapPin, Check, Gem, Crown, Volume2 } from 'lucide-react';
import { masteryView } from '../utils/hero-mastery.js';
import { playVictory, stopVictory } from '../utils/audio.js';
import { achievements, drawPools, heroes, prices, shop, drawTable, firstRank, firstSecret, legend, rarities, shardCost, pityLimit } from '../utils/duel-rewards.js';
import { ranks, semester, trainingKey } from '../utils/duel-ranks.js';
import { RankArt } from './DuelRanks.jsx';
import { ARENA_DAY_MS, arenaDateKey, arenaWeekRange } from '../utils/arena-scoring.js';
import { arenaNow } from '../utils/arena-session-service.js';
import { createSessionId } from '../utils/session-id.js';
import DrawDialog from './DrawDialog.jsx';
import SecretHero from './SecretHero.jsx';
import SeasonHero from './SeasonHero.jsx';
import { firstSeasonHero, rosterIds, rosterSize, seasonHeroes, starHero } from '../utils/duel-season.js';
import { SeasonLink } from './SeasonMissions.jsx';
import { studyProgress } from '../utils/adventure.js';
import { HeroBadge } from './MasteryArt.jsx';
import HeroPortrait from './HeroPortrait.jsx';
import { heroPalette } from '../utils/duel-shop.js';
import DuelShop from './DuelShop.jsx';

// Transparent meme atlas, indexed by the existing collection IDs. Each box
// excludes the card background and leaves space before the adjacent sprite.
const frames = [
    [10,10,69,123], [410,10,102,238], [810,10,380,222],
    [1210,10,228,380], [1610,10,335,380], [2010,10,260,285],
    [10,410,380,353], [410,410,304,380], [810,410,195,380],
    [1210,410,131,198], [1610,410,335,343], [2010,410,209,380],
    [10,810,326,380], [410,810,380,373], [810,810,169,294],
    [1210,810,163,245], [1610,810,95,124], [2010,810,189,378]
];

export function Hero({ id, size = 60, width = size, gray = false, palette }) {
    if (id >= firstSeasonHero) return <SeasonHero index={id-firstSeasonHero} size={Math.min(size,width)} gray={gray} palette={palette}/>;
    if (id >= firstRank) return <RankArt index={id - firstRank} size={Math.min(size, width)} gray={gray} palette={palette}/>;
    if (id >= firstSecret) return <SecretHero index={id - firstSecret} size={Math.min(size, width)} palette={palette}/>;
    const [x,y,w,h] = frames[id];
    const scale = Math.min(size / h, width / w);
    return <span aria-hidden="true" data-palette={palette} className={'duel-art' + (gray ? ' gray' : '')} style={{
        width: Math.round(w * scale), height: Math.round(h * scale),
        backgroundSize: 2400 * scale + 'px ' + 1200 * scale + 'px',
        backgroundPosition: -x * scale + 'px ' + -y * scale + 'px'
    }} />;
}

export function Sparkles() {
    return <div className="duel-sparks" aria-hidden="true">
        {Array.from({ length: 24 }, (_, i) => <i key={i} style={{
            '--x': (i * 37 % 100) + '%', '--lag': (i % 6) * 80 + 'ms',
            '--hue': ['#ffde79', '#ff8bac', '#86ffee', '#fff5d2'][i % 4]
        }}/>)}
    </div>;
}

export function DuelBanner({ onOpen, data }) {
    const {stars}=studyProgress(data?.engagement?.adventure,arenaNow());
    return <button onClick={onOpen} className="duel-banner rank-border" style={{'--accent':'#fbbf24'}}>
        <span className={stars>=20?'star-frame star-orbit':stars>=8?'star-frame':''}>
            <Hero id={data?.duelWallet?.hero ?? 0} size={stars>=8?44:54}/>
            {stars>=4 && <i className="star-medal" aria-label="晨星徽章">★</i>}
        </span>
        <span>英雄競技場<small>{semester(arenaNow()).key === trainingKey ? '練兵季排位' : '排位賽'} · 休閒賽</small></span>
        <b>進入 ›</b>
    </button>;
}

export function DuelHeader({ back, w, label = '競技場' }) {
    return <header><button onClick={back}><ChevronLeft size={20}/>{label}</button>
        <span className="gold"><Coins size={18}/>{w.coins}</span>
        <span className="rose"><Ticket size={19}/>{w.tickets}</span></header>;
}

function CombatPrompt({ onCancel, onUnlock }) {
    const modal = useRef(null);
    const [pin, setPin] = useState('');
    const [wrong, setWrong] = useState(false);
    useLayoutEffect(() => {
        const dialog = modal.current;
        dialog.showModal();
        return () => dialog.close();
    }, []);
    const submit = event => {
        event.preventDefault();
        if (pin === '1999') return onUnlock();
        setWrong(true);
        setPin('');
        event.currentTarget.elements.pin.focus();
    };
    return <dialog ref={modal} className="draw-dialog quit-dialog combat-prompt"
        aria-labelledby="combat-prompt-label" onCancel={onCancel}>
        <form className="duel-stack" onSubmit={submit} autoComplete="off">
            <h2><label id="combat-prompt-label" htmlFor="combat-pin">請輸入密碼</label></h2>
            <input id="combat-pin" name="pin" type="password" inputMode="numeric" autoComplete="off"
                maxLength={4} value={pin} aria-invalid={wrong}
                onChange={e => { setWrong(false); setPin(e.target.value.replace(/\D/g, '')); }}/>
            {wrong && <span className="rose" role="alert">密碼錯誤，請再試一次</span>}
            <div className="duel-two">
                <button type="button" onClick={onCancel}>取消</button>
                <button className="primary" type="submit" disabled={pin.length !== 4}>確認</button>
            </div>
        </form>
    </dialog>;
}

function CombatTitle({ onUnlock }) {
    const taps = useRef([]);
    const [prompt, setPrompt] = useState(false);
    const tap = () => {
        const now = performance.now();
        taps.current = taps.current.filter(time => now - time < 2000);
        taps.current.push(now);
        if (taps.current.length === 3) {
            taps.current = [];
            setPrompt(true);
        }
    };
    return <>
        <h1><button type="button" className="duel-title" onClick={tap}>英雄競技場</button></h1>
        {prompt && <CombatPrompt onCancel={() => setPrompt(false)} onUnlock={onUnlock}/>}
    </>;
}

export function Lobby({ w, open, children, division, scene, view }) {
    const framed = view.frame!=='off';
    return <>
        <div className={'duel-stage rank-border' + (w.owned.includes(firstRank + 5) ? ' rank-frame' : '')}
            style={{'--accent':division.color}} data-scene={scene.id}>
            <small>✦　{w.owned.includes(firstRank + 7) ? '單字大師' : 'HERO ARENA'}　✦</small>
            {import.meta.env.DEV && __DUEL_TRIAL__
                ? <CombatTitle onUnlock={() => open('combat')}/>
                : <h1>英雄競技場</h1>}
            <HeroPortrait style={framed && view} size={146}>
                <Hero id={w.hero} palette={heroPalette(w,w.hero)} size={framed?97:146} width={framed?97:220}/>
            </HeroPortrait>
            <div className="duel-steps"/>
        </div>
        <div className="duel-equipped">
            <button onClick={() => open('album')} aria-label={'更換角色，目前是' + heroes[w.hero]}>{heroes[w.hero]} · 換角 ›</button>
            <button onClick={()=>open('mastery')}>精通 · {view.count} 場 ›</button>
            <span><MapPin size={15} aria-hidden="true"/>{scene.name}</span>
        </div>
        <div className="duel-stack">
            {children}
            <div className="duel-three">
                <button onClick={() => open('album')}><BookOpen/>角色圖鑑<small>擁有 {w.owned.length} / {rosterSize(arenaNow(),w.owned,true)}</small></button>
                <button onClick={() => open('shop')}><Store/>金幣商店<small>{w.coins} 金幣</small></button>
                <button onClick={() => open('draw')}><Ticket/>抽角色<small>{w.tickets} 張券</small></button>
            </div>
        </div>
    </>;
}

function condition(w, id) {
    if (prices[id]) return prices[id] + ' 金幣或抽券';
    if (!achievements[id]) return '抽券限定';
    const [key, total, label, unit = '場'] = achievements[id];
    const count = key === 'studyDays' && w.studyDate < arenaDateKey(arenaNow() - ARENA_DAY_MS) ? 0 : w[key];
    return label + ' ' + count + ' / ' + total + ' ' + unit;
}

function ShardMeter({ count }) {
    return <div className="shard-meter">
        <span>英雄碎片</span>
        <span aria-hidden="true">{Array.from({ length: shardCost }, (_, i) =>
            <Gem size={18} key={i} className={i < count ? 'filled' : ''}/>)}</span>
        <b>{count} 個</b>
    </div>;
}

function TicketGoals({ w, week }) {
    return <details className="duel-list draw-goals">
        <summary>怎麼拿抽獎券？</summary>
        <p>對戰每滿 15 場送 1 張，第 5 場加送 1 張。已完成 {w.games} 場。</p>
        <p>對戰答對 {w.correct % 150} / 150 題 · 每滿 150 題送 1 張</p>
        <p>訂正錯題 {w.corrections % 30} / 30 題 · 每滿 30 題送 1 張</p>
        <p>本週連續全對 {w.perfectWeek === week ? '已領券' : (w.runWeek === week ? w.perfectRun : 0) + ' / 3 場'} · 每週限 1 張</p>
        <p>每季首次升到銅牌、金牌、鑽石，分別送 1、2、3 張券。</p>
        <p>商店每週可用 300 金幣換 1 張。抽獎角色收齊後暫停發券與兌換。</p>
    </details>;
}

function DrawProgress({ w, covered, guaranteed, onlyLegend, exchange, busy }) {
    const target = achievements[legend][1];
    return <div className="draw-progress">
        <ShardMeter count={w.shards}/>
        <button disabled={busy || covered || w.shards < shardCost} onClick={exchange}>
            {shardCost} 個碎片換 1 張券</button>
        {!covered && <div className="draw-pity">
            {onlyLegend ? <p>只剩傳說角色，保底已結束</p> : guaranteed ? <p>下一抽保底 · 必得非傳說新角色</p> : <>
                <p className="duel-between">連續重複 <span>{w.duplicates} / {pityLimit}</span></p>
                <div className="draw-dots" aria-hidden="true">{Array.from({ length: pityLimit }, (_, i) =>
                    <i key={i} className={i < w.duplicates ? 'filled' : ''}/>)}</div>
                <small>連續重複 {pityLimit} 次，下一抽必得非傳說新角色</small>
            </>}
        </div>}
        <div className="draw-legend">
            <p><Crown size={17}/> 傳說 · {heroes[legend]} {w.owned.includes(legend) && ' ✓ 已擁有'}</p>
            {!w.owned.includes(legend) && <>
                <small>對戰答對 {w.correct.toLocaleString()} / {target.toLocaleString()} 題即可解鎖</small>
                <div className="duel-meter"><div style={{ width: Math.min(100, w.correct / target * 100) + '%' }}/></div>
            </>}
            <small>一般抽 1% · 不列入保底</small>
        </div>
    </div>;
}

function Album({w, mastery, open, request, name, ownedOnly, setOwnedOnly}) {
    const now = arenaNow();
    const ids = rosterIds(now,w.owned,true);
    const total = ids.length;
    const season = semester(now);
    const view = masteryView(mastery?.[w.hero],w.hero);
    const details = () => open('mastery');
    return <div className="duel-stack hero-album">
        <div className="duel-between">
            <h2>角色圖鑑</h2>
            <small>發現 {w.seen.length} / {total}　擁有 {w.owned.length} 隻</small>
        </div>
        <button className="album-feature" onClick={details}>
            <HeroPortrait style={view} size={78}><Hero id={w.hero} palette={heroPalette(w,w.hero)} size={view.frame==='off'?68:51}/></HeroPortrait>
            <span>
                <b>{heroes[w.hero]}精通</b>
                <small>{view.level} · {view.count} 場</small>
                <span className="tea-meter"><i style={{width:view.progress*100+'%'}}/></span>
                <small className="gold">{view.next ? <>再 {view.remaining} 場解鎖<br/>{view.next.name}</> : '查看獎勵與外觀'}</small>
            </span>
            <ChevronRight size={18}/>
        </button>
        <div className="album-tools">
            <div role="group" aria-label="篩選角色">
                <button aria-pressed={!ownedOnly} onClick={()=>setOwnedOnly(false)}>全部 {total}</button>
                <button aria-pressed={ownedOnly} onClick={()=>setOwnedOnly(true)}>已擁有 {w.owned.length}</button>
            </div>
            <button className="duel-listen gold" aria-label={'試聽'+heroes[w.hero]+'的勝利音效'}
                onClick={()=>playVictory(w.hero)}><Volume2 size={17}/>試聽</button>
        </div>
        <div className="duel-three album-grid">{ids.map(id=>{
            const title = heroes[id];
            const mission = seasonHeroes[id-firstSeasonHero];
            const owned = w.owned.includes(id);
            if (ownedOnly && !owned) return null;
            const active = w.hero === id;
            const seen = w.seen.includes(id);
            const activeMission = mission && mission.key===(season.lineupKey ?? season.key);
            const Tag = owned || activeMission ? 'button' : 'div';
            return <React.Fragment key={id}>
                {!ownedOnly && id === firstSecret && <div className="secret-title">隱藏角色 · 只能靠學習解鎖
                    <small>累積答對與連續學習包含單人和對戰，全對場數只算對戰。</small></div>}
                {!ownedOnly && id === firstRank && <div className="secret-title">排位夥伴 · 每個大段位 1 隻
                    <small>首場排位解鎖木牌夥伴，升階後永久保留。</small></div>}
                {!ownedOnly && id===starHero && <div className="secret-title">全勤限定 · 累積 12 顆星星</div>}
                {!ownedOnly && mission?.week===1 && <div className="secret-title">{activeMission ? season.title : semester(mission.start,true).title} · 賽季角色
                    <small>{activeMission?'點選未取得的角色查看賽季任務。':'已取得的角色永久保留。'}</small></div>}
                <Tag className={'duel-cell'+(owned?' owned':'')+(active?' deployed':'')}
                    onClick={owned ? active ? details : ()=>request('equip',id) : activeMission ? ()=>open('season') : undefined}>
                    <div>{seen || id>=firstRank ? <Hero id={id} palette={heroPalette(w,id)} size={60} width={69} gray={!owned}/> : '？'}</div>
                    <b>{id>=firstRank ? title : name(id)}</b>
                    {owned ? <>
                        <small className="album-count">{masteryView(mastery?.[id],id).tier>=1 && <HeroBadge hero={id}/>}
                            精通 {mastery?.[id]?.count || 0} 場</small>
                        <small className="album-action">{active ? <><Crown size={13}/>出戰中</> : '換角 / 精通 ›'}</small>
                    </> : <small>{mission ? activeMission ? now<mission.opens?'第 '+mission.week+' 週開放':mission.label+' ›':'已結束'
                        : id>=firstRank ? ranks[id-firstRank].name+'解鎖'
                        : seen || achievements[id] ? condition(w,id) : '未發現'}</small>}
                </Tag>
            </React.Fragment>;
        })}</div>
        <button onClick={()=>open('shop')}>金幣商店 ›</button>
    </div>;
}

export function Collection({ w, page, open, submit, busy, mastery, study, rotation, ownedOnly, setOwnedOnly }) {
    const [tab,setTab] = useState(page==='tasks'?'tasks':'palette');
    const [pending, setPending] = useState(null);
    React.useEffect(() => {
        if (page === 'album' && !pending) return stopVictory;
    }, [page, pending]);
    const [receipt, setReceipt] = useState(null);
    const prize = receipt?.prize;
    const tier = drawTable.find(row => row.id === prize)?.tier;
    const reveal = React.useCallback(result => {
        setPending(null);
        setReceipt(result);
    }, []);
    const content = React.useRef(null);
    React.useLayoutEffect(() => {
        const scroller = content.current?.closest('.duel');
        if (scroller) scroller.scrollTop = 0;
    }, [pending, prize]);
    const { odds, covered, guaranteed, onlyLegend } = drawPools(w);
    const week = arenaWeekRange(arenaNow()).startMs;
    const name = id => w.seen.includes(id) || id === legend ? heroes[id] : '？ #' + (id + 1);
    const request = (kind, id = null) => setPending({ kind, id, revision: w.revision, week, eventId: createSessionId() });
    const confirm = async () => {
        const result = await submit(pending);
        if (!result) return;
        setPending(null);
        if (result.stale) return;
        if (pending.kind === 'equip') open('lobby');
        else if (pending.kind === 'buy') setReceipt({ prize: pending.id });
        else {
            setReceipt(null);
            open('draw');
        }
    };
    const price = pending?.kind === 'ticket' ? 300 : prices[pending?.id];
    const chances = <div className="duel-list draw-odds">
        <p className="gold">{guaranteed ? '本次保底機率 · 不含傳說' : '本次機率 · 重複時獲得碎片'}</p>
        {odds.map(({ id, probability, tier, shards }) => <p key={id} data-tier={tier}>
            <span>{rarities[tier]}</span><b>{name(id)}{w.owned.includes(id) && <small>已擁有</small>}</b>
            {!guaranteed && <small><Gem size={13} aria-label="碎片"/> × {shards}</small>}
            <strong>{Number((probability * 100).toFixed(2))}%</strong>
        </p>)}
    </div>;
    const enough = covered && <p className="mint">抽獎角色已全部收齊！剩下的券和碎片會保留。</p>;
    if (pending && pending.kind !== 'draw') return <div ref={content} className="duel-stack">
        <h2>{{ buy: '購買' + name(pending.id), equip: '換上' + name(pending.id), ticket: '兌換 1 張抽獎券', shards: '兌換 1 張抽獎券' }[pending.kind]}</h2>
        {pending.kind === 'shards' && <>
            <ShardMeter count={w.shards}/>
            <p>使用 {shardCost} 個碎片，剩下 {w.shards - shardCost} 個</p>
        </>}
        {pending.id !== null && <div className="duel-stage"><Hero id={pending.id} palette={heroPalette(w,pending.id)} size={146} width={220}/></div>}
        {pending.kind==='equip' && <button className="duel-between" disabled={busy} onClick={()=>open('mastery',pending.id)}>
            <span className="mint">精通 {mastery?.[pending.id]?.count || 0} 場</span>
            <span>查看獎勵與外觀 ›</span>
        </button>}
        {pending.kind === 'ticket' && <p>同價直購　{name(6)} · {w.owned.includes(6) ? '已擁有' : w.seen.includes(6) ? '300 金幣' : '尚未發現'}</p>}
        {pending.kind === 'ticket' && chances}
        {['ticket', 'buy'].includes(pending.kind) && <p>花費 {price} 金幣 · 剩下 {w.coins - price} 金幣</p>}
        <div className="duel-two"><button disabled={busy} onClick={() => setPending(null)}>取消</button>
            <button disabled={busy} className="primary" onClick={confirm}>確認</button></div>
    </div>;
    if (receipt) return <div ref={content} className="duel-stack">
        <div className={'duel-stage duel-prize' + (receipt.shards ? ' duplicate' : '')} data-tier={tier}>
            <Sparkles/><small>✦　{receipt.guaranteed && '保底 · '}{rarities[tier]}　✦</small>
            <h1>{receipt.shards ? '重複角色轉成碎片！' : '獲得新角色！'}</h1>
            <Hero id={prize} size={174} width={240}/>
            {!!receipt.shards && <div className="shard-flight" aria-hidden="true">
                {Array.from({ length: receipt.shards }, (_, i) => <Gem key={i} size={32}
                    style={{ '--x': (i - (receipt.shards - 1) / 2) * 39 + 'px' }}/>)}
            </div>}
        </div>
        <h2>{heroes[prize]}</h2>
        {receipt.shards ? <>
            <p className="mint">英雄碎片 +{receipt.shards}</p>
            <ShardMeter count={w.shards}/>
            {w.shards >= shardCost ? <button className="primary" disabled={busy} onClick={() => request('shards')}>
                {shardCost} 個碎片換 1 張券</button> : <p>再集 {shardCost - w.shards} 個碎片就能換 1 張券</p>}
        </> : <>
            <p>已永久加入圖鑑 · 擁有 {w.owned.length} / {rosterSize(arenaNow(),w.owned,true)}</p>
            <button className="primary" onClick={() => request('equip', prize)}>換上{heroes[prize]}出戰</button>
        </>}
        <button onClick={() => open('album')}>查看圖鑑</button>
        <button onClick={() => setReceipt(null)}>{covered && page === 'draw' ? '返回抽角色' : page === 'draw' ? '繼續抽角色' : '繼續逛商店'}</button>
    </div>;
    if (page === 'album') return <Album {...{w,mastery,open,request,name,ownedOnly,setOwnedOnly}}/>;
    if (page === 'shop' || page === 'tasks') return <DuelShop {...{w,tab,setTab,study,rotation,mastery,submit,busy,Hero}}
        seasonLink={<SeasonLink w={w} open={open}/>}>
        <p>遇見並完賽，就能指定購買。</p>{enough}
        {shop.map(id => <button key={id} className="duel-between"
            disabled={covered || !w.seen.includes(id) || w.owned.includes(id) || w.coins < prices[id]}
            onClick={() => request('buy', id)}>
            {w.seen.includes(id) ? <Hero id={id} size={47} width={65}/> : '？'}
            <span>{name(id)}<small>{w.seen.includes(id) && prices[id] + ' 金幣'}</small></span>
            <span>{w.owned.includes(id) ? <Check/> : !w.seen.includes(id) ? '未發現' : covered ? '停售'
                : w.coins < prices[id] ? '差 ' + (prices[id] - w.coins) + ' 枚' : '購買 ›'}</span>
        </button>)}
        <button disabled={covered || w.coins < 300 || w.ticketWeek === week} onClick={() => request('ticket')}>300 金幣換 1 張券</button>
        <small>{w.ticketWeek === week ? '本週已兌換' : '每週限換 1 次，兌換後可自行決定何時抽取。'}</small>
        <button onClick={() => open('draw')}>查看抽獎機率 ›</button>
    </DuelShop>;
    return <div className="duel-stack"><h2>抽角色</h2>
        {enough}
        <button className="primary" disabled={busy || !w.tickets || covered} onClick={() => request('draw')}>
            {covered ? '已收齊抽獎角色' : '使用 1 張券抽角色'}</button>
        <DrawProgress {...{ w, covered, guaranteed, onlyLegend, busy }} exchange={() => request('shards')}/>
        <TicketGoals w={w} week={week}/>
        {odds.length > 0 && chances}
        <button onClick={() => open('shop')}>金幣商店 ›</button>
        {pending && <DrawDialog tickets={w.tickets} guaranteed={guaranteed} Hero={Hero} draw={() => submit(pending)}
            cancel={() => setPending(null)} reveal={reveal}/>}
    </div>;
}
