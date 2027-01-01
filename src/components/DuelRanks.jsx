import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronRight, Trophy, Medal } from 'lucide-react';
import { ranks, rankAt, peakRank, standings, careerStats, shieldCount, settleRank, seasonStats, hasFounderMedal } from '../utils/duel-ranks.js';
import { db } from '../config/firebase';
import { loadStandings } from '../utils/duel-service.js';

// The transparent atlas has uneven gutters. Clip each companion separately.
const frames = [
    [36,8,346,404],[430,55,352,357],[843,27,402,390],
    [36,429,355,396],[411,429,402,397],[825,440,419,374],
    [4,848,393,388],[398,831,406,411],[806,825,443,418]
];

export function RankArt({ index, size, gray = false, palette }) {
    const [x,y,width,height] = frames[index];
    const scale = size / Math.max(width,height);
    return <span aria-hidden="true" data-palette={palette} className={'duel-art rank-art' + (gray ? ' gray' : '')}
        style={{ width: Math.floor(width * scale), height: Math.floor(height * scale),
            backgroundSize: 1254 * scale + 'px', backgroundPosition: -x * scale + 'px ' + -y * scale + 'px' }}/>;
}

const fmt = n => n.toLocaleString('en-US');
const signed = n => (n > 0 ? '+' : '') + n;
const reward = rank => rank.bonus || (rank.coins ? rank.coins + ' 金幣' : rank.tickets + ' 張抽獎券');

function Progress({ score, before = score, pending }) {
    const rank = rankAt(score,pending);
    const percent = rank.next ? (score - rank.min) / (rank.next - rank.min) * 100 : 100;
    const initial = rank.next ? Math.max(0, Math.min(100, (before - rank.min) / (rank.next - rank.min) * 100)) : 100;
    return <span className="rank-track"><span style={{ width: percent + '%', '--before':initial + '%' }}/></span>;
}

function nextStep(stats, rank) {
    if (stats.pending) return '積分已達標，完成學習就能晉級';
    if (!rank.next) return '已達最高段位';
    const next = rankAt(rank.next);
    return '再 ' + fmt(rank.next-stats.score) + ' 分' + (next.index===rank.index ? '升到 ' : '達到 ') + next.label
        + (next.index===rank.index ? '' : ' 積分門檻');
}

export function FounderMedal({ earned, training = false }) {
    if (!training && !earned) return null;
    return <div className="founder-medal">
        <Medal aria-hidden="true" size={28} strokeWidth={2.25}/>
        <div><b className="gold">創始挑戰者</b> · {earned ? '已獲得永久勳章' : '練兵季限定勳章'}
            {training && <small>{!earned && '排位完賽 1 場就送，勝負不限。'}2 月 1 日正式開季，積分歸零。</small>}
        </div>
    </div>;
}

export function RankSummary({ season, stats, goal, open }) {
    const rank = rankAt(stats.score,stats.pending);
    return <button className="rank-summary" style={{ '--accent':rank.color }} onClick={() => open('ranks')}>
        <RankArt index={rank.index} size={53}/>
        <span>
            <small>{season.title} · {season.key ? '剩 ' : '開季倒數 '}{season.days} 天</small>
            <span className="duel-between"><b>{rank.label}</b>
                <span>{fmt(stats.score)} {rank.next ? '/ ' + fmt(rank.next) : '分'}</span>
            </span>
            <Progress score={stats.score} pending={stats.pending}/>
            {goal && <span className="rank-words">
                <small><span>{goal.target.name} · 累積單字</span><strong className={goal.missing?'':'mint'}>{goal.words} / {goal.target.words}</strong></small>
                <small><span>跨日答對</span><strong className={goal.due?'':'mint'}>{goal.target.review ? goal.review+' / '+goal.target.review : '無門檻'}</strong></small>
            </span>}
            {stats.shields > 0 && <Shields count={stats.shields}/>}
        </span>
        <ChevronRight size={18}/>
    </button>;
}

export function RankChallenge({goal, score, open, play}) {
    if (!goal) return null;
    const {target,words,review,missing,due,pending} = goal;
    const needs = [missing && missing+' 個新單字',due && due+' 個跨日單字'].filter(Boolean);
    return <div className="rank-record rank-challenge" style={{'--accent':target.color}}>
        <h3><RankArt index={ranks.indexOf(target)} size={34}/>{target.name}晉級挑戰</h3>
        {[['排位積分',score,target.starts[0]],['答對不同單字',words,target.words],['跨日答對',review,target.review]]
            .filter(([, ,total])=>total).map(([label,count,total])=>
                <div key={label} className={'rank-metric'+(count>=total?' met':'')}>
                    <small><span>{count>=total?'✓ ':''}{label}</span><strong>{fmt(count)} / {fmt(total)}</strong></small>
                    <span className="rank-track"><span style={{width:Math.min(100,count/total*100)+'%'}}/></span>
                </div>)}
        <span className={needs.length?'gold':'mint'}>{needs.length?'還差 '+needs.join('、'):'學習已達標，繼續累積排位積分！'}</span>
        {pending && <small>晉級前不加分也不扣分，金幣與精通照常累積。完成學習就會自動晉級。</small>}
        {needs.length>0 && <div className={play?'duel-two':'duel-one'}>
            <button className="primary" onClick={()=>open('practice')}>前往學習</button>
            {play && <button onClick={play}>繼續對戰</button>}
        </div>}
    </div>;
}

const gainLabels = { win:'勝利', draw:'平手', correct:'答對獎勵', perfect:'全對獎勵', streak:'連勝獎勵', limit:'本場計入（已達門檻）' };
const revealStep = 420;
export function rankRevealDelay(ranking) {
    const count = ranking?.gains?.length;
    return count ? count * revealStep + 180 : 0;
}

export function RankResult({ ranking, animate = false, reviewed = false }) {
    if (!ranking) return null;
    const rank = rankAt(ranking.score,ranking.pending);
    const gains = ranking.gains ?? []; // Older receipts have only the final delta.
    const reveal = animate && gains.length > 0;
    return <div className={'rank-result' + (reveal ? ' revealing' : '')}
        style={{ '--accent':rank.color, '--total-delay':rankRevealDelay(ranking) + 'ms' }}>
        {gains.length > 0 && <div className="rank-gains">
            {ranking.streak >= 2 && <div className="rank-streak">🔥 {ranking.streak} 連勝！</div>}
            {gains.map(({kind, points}, i) =>
                <div className="duel-between rank-gain" key={kind} style={{'--delay':(i + 0.5) * revealStep + 'ms'}}>
                    <span>{gainLabels[kind]}</span><strong className="mint">{signed(points)}</strong>
                </div>)}
        </div>}
        <div className="rank-balance">
            {gains.length > 0 ? <>
                <div className="duel-between rank-total"><span>{reviewed ? '對戰得分（訂正前）' : '排位總計'}</span><strong>{signed(ranking.delta)} 分</strong></div>
                <div className="rank-standing">{rank.label} · {fmt(ranking.score)} 分</div>
            </> : <div className="duel-between">
                <span>排位 <b className={ranking.delta < 0 ? 'rose' : 'mint'}>{signed(ranking.delta)}</b></span>
                <b>{rank.label} · {fmt(ranking.score)} 分</b>
            </div>}
            <Progress score={ranking.score} before={ranking.before} pending={ranking.pending}/>
            {ranking.pending && <small className="gold">本場結算 · 已達晉級積分門檻</small>}
            {ranking.blocked && <small className="mint">護盾生效 · 本場不扣分</small>}
            {!!(ranking.shields || ranking.shieldBefore) && <Shields count={ranking.shields}
                spent={animate && ranking.shieldBefore > 0 && !ranking.blocked}/>}
        </div>
    </div>;
}

// One shield design at both sizes. Each clipped piece follows its own trajectory.
const pieces = [
    ['0 0,52% 0,44% 28%,55% 40%,43% 51%,21% 35%,0 37%',-72,-60,-54],
    ['52% 0,100% 0,100% 34%,72% 43%,63% 37%,43% 51%,55% 40%,44% 28%',66,-70,42],
    ['0 37%,21% 35%,43% 51%,25% 62%,0 70%',-97,5,-80],
    ['43% 51%,63% 37%,72% 43%,100% 34%,100% 75%,68% 63%',95,21,65],
    ['0 70%,25% 62%,43% 51%,52% 67%,42% 75%,55% 100%,0 100%',-46,84,-38],
    ['43% 51%,68% 63%,100% 75%,100% 100%,55% 100%,42% 75%,52% 67%',51,74,56]
];

function Shield({ breakApart = false }) {
    const art = <svg viewBox="0 0 64 72" aria-hidden="true">
        <path fill="#253051" stroke="#fff2b2" strokeWidth="2" d="M32 2 Q45 10 61 11 L59 39 Q56 56 32 70 Q8 56 5 39 L3 11 Q19 10 32 2Z"/>
        <path fill="#f4ae3e" d="M32 5 Q44 12 58 13 L56 38 Q52 56 32 66 Q12 56 8 38 L6 13 Q20 12 32 5"/>
        <path fill="#fff4ac" d="M32 5 Q20 12 6 13 L8 38 Q12 56 32 66Z"/>
        <path fill="#105799" d="M32 11 L52 17 L50 39 Q45 52 32 59 Q19 52 14 39 L12 17Z"/>
        <path fill="#25c7da" d="M32 11 L12 17 L14 39 Q19 52 32 59Z"/>
        <path fill="#ffdc75" stroke="#fffadb" strokeWidth="2" d="M32 19 L36 29 L46 33 L36 37 L32 48 L28 37 L18 33 L28 29Z"/>
    </svg>;
    return <span className={'crest-shield' + (breakApart ? ' shatter' : '')} aria-hidden="true">
        {breakApart ? pieces.map(([clip,x,y,angle],i) => <span key={i} style={{
            clipPath:'polygon(' + clip + ')','--x':x+'%','--y':y+'%','--turn':angle+'deg'
        }}>{art}</span>) : art}
    </span>;
}

function Shields({ count, spent = false }) {
    return <span className="rank-shields">
        {Array.from({length:shieldCount},(_,i) => <span key={i} className={i >= count ? 'empty' : ''}>
            <Shield/>{spent && i === count && <Shield breakApart/>}
        </span>)}
        <span>{count ? '段位保護剩 ' + count + ' 場' : '段位保護結束'}</span>
    </span>;
}

function Emblem({ rank, previous = false }) {
    return <div className={'rank-token ' + (previous ? 'previous' : 'current')} style={{'--tint':rank.color}}>
        <div className="rank-ring" aria-hidden="true"/>
        <RankArt index={rank.index} size={139}/>
        <b>{rank.label}</b>
    </div>;
}

export function RankTransition({ ranking, preview = false, done, solo = false }) {
    const old = rankAt(ranking.before,ranking.beforePending);
    const rank = rankAt(ranking.score,ranking.pending);
    const { blocked, demoted, promoted, forfeit, newTier, shieldBefore, shields } = ranking;
    const direction = blocked ? 'guard' : demoted ? 'down' : promoted ? 'up' : 'still';
    const major = old.index !== rank.index;
    const title = blocked ? '護盾擋下扣分' : demoted ? '段位下降' : forfeit ? '中途退出' :
        promoted ? (major ? '大段位晉升' : '小階晉升') : '段位夥伴';
    return <div className={'rank-up ' + direction + (major ? ' major' : '')} style={{ '--accent':rank.color }}>
        <small>{ranking.learning ? '學習達標，晉級成功！' : title}</small>
        <div className="rank-emblem">
            <div className="rank-rays" aria-hidden="true"/>
            {(promoted || demoted) && <Emblem rank={old} previous/>}
            <Emblem rank={rank}/>
            {blocked && <Shield breakApart/>}
            {(promoted || blocked) && <span className="rank-flare" aria-hidden="true">
                {Array.from({length:16},(_,i)=><i key={i} style={{'--angle':i*22.5+'deg'}}/>)}
            </span>}
        </div>
        <h1>{blocked ? '落敗不扣分' : rank.hero}</h1>
        <p>{promoted || demoted ? old.label + ' → ' + rank.label : rank.label}
            {blocked ? <span className="mint">　保住 {-old.loss} 分</span> :
                !preview && !ranking.learning && <span className={ranking.delta < 0 ? 'rose' : 'mint'}>　{signed(ranking.delta)}</span>}</p>
        {ranking.learning && <small className="mint">{fmt(rank.min)} 分 · 單字 {rank.words} 個{rank.review>0?' · 跨日 '+rank.review+' 個':''} 達標</small>}
        {preview && !demoted && !blocked && <small>{rank.starts.map(fmt).join(' ／ ')} 分 · 落敗 {signed(rank.loss)} 分</small>}
        {(newTier || (preview && !demoted && !blocked)) && <small>{preview ? '段位獎勵' : '本季首次晉升'} · {rank.coins && ranking.zeroCorrect
            ? '本場未答對，不發升階金幣' : rank.tickets && ranking.poolComplete
            ? '抽獎角色已收齊，暫停發券' : reward(rank)}</small>}
        {forfeit && <small>中離算落敗，不適用段位保護。</small>}
        {demoted && !forfeit && <small>再 {fmt(old.min - ranking.score)} 分就能回到 {old.label}</small>}
        {!!(shields || shieldBefore) && <div className="transition-protection">
            <Shields count={shields} spent={shieldBefore > 0}/>
            {newTier && <small>接下來 3 場排位，完賽落敗不扣分</small>}
        </div>}
        {!preview && <button autoFocus className="primary" onClick={done}>{forfeit || solo ? '回競技場' : '看答題回顧 ›'}</button>}
    </div>;
}

function Preview({ rank, close }) {
    const modal = useRef(null);
    const [mode, setMode] = useState('up');
    const [replay, setReplay] = useState(0);
    useLayoutEffect(() => {
        const el = modal.current;
        el.showModal();
        return () => el.close();
    }, []);
    const threshold = rank.starts[0];
    const before = mode === 'up' ? Math.max(0,threshold - 1) : threshold;
    const ranking = threshold === 0 ? {before:0,score:0} : settleRank({
        ...seasonStats({},{}), score:before, peak:before, shields:mode === 'guard' ? shieldCount : 0
    }, {arenaScore:mode === 'up' ? 300 : 100, correctCount:8},rank).change;
    return <dialog className="draw-dialog rank-preview" aria-label="段位預覽" ref={modal}
        onCancel={e => { e.preventDefault(); close(); }}>
        {rank.loss < 0 && <div className="preview-choices" aria-label="選擇動畫">
            {[['up','升階'],['down','降階'],['guard','護盾']].map(([key,label]) =>
                <button key={key} aria-pressed={mode===key} onClick={() => { setMode(key); setReplay(n=>n+1); }}>{label}</button>)}
        </div>}
        <RankTransition key={replay} preview ranking={ranking}/>
        <button className="primary" onClick={close}>返回段位一覽</button>
    </dialog>;
}

const percent = rate => rate == null ? '—' : Number((rate * 100).toFixed(1)) + '%';

function CareerTable({ data }) {
    const modes = careerStats(data);
    const metrics = [
        ['對戰場次',r=>fmt(r.games)], ['勝 / 平 / 敗',r=>[r.wins,r.draws,r.losses].join('/')],
        ['勝率',r=>percent(r.winRate)], ['答對題數',r=>fmt(r.correct)], ['總題數',r=>fmt(r.questions)],
        ['答對率',r=>percent(r.accuracy)], ['中離場次',r=>fmt(r.forfeits)]
    ];
    return <div className="arena-career">
        <table>
            <caption>歷來對戰統計</caption>
            <thead><tr><th scope="col">項目</th><th scope="col">排位賽</th><th scope="col">休閒賽</th><th scope="col">合計</th></tr></thead>
            <tbody>{metrics.map(([label,value]) => <tr key={label}>
                <th scope="row">{label}</th>{modes.map((row,i)=><td key={i}>{value(row)}</td>)}
            </tr>)}</tbody>
        </table>
        <small>中離算落敗。答對率只計完賽題目，逾時算答錯。</small>
    </div>;
}

export function RankBoard({ season, stats, uid, open, data }) {
    const [entries, setEntries] = useState(null);
    useEffect(() => {
        if (!season.key) return;
        let active = true;
        setEntries(null);
        loadStandings(db,season.key).then(rows => { if (active) setEntries(rows); })
            .catch(() => { if (active) setEntries(false); });
        return () => { active = false; };
    }, [season.key]);
    const rows = standings(entries || [],uid,stats);
    const mine = rows.find(r=>r.mine);
    const ahead = rows.findLast(r=>r.score > stats.score);
    const rank = rankAt(stats.score,stats.pending);
    return <div className="duel-stack rank-board">
        <h2>學期排位榜</h2>
        <small>{season.title} · 只比較排位賽積分 · 同分並列</small>
        {season.key && <div className="rank-record rank-target" style={{'--accent':rank.color}}>
            <div><RankArt index={rank.index} size={52}/>
                <div><b>{rank.label} · {fmt(stats.score)} 分</b>
                    <small>{nextStep(stats,rank)}</small>
                </div>
            </div>
            <Progress score={stats.score} pending={stats.pending}/>
            {entries === null ? '正在讀取排名…' : entries === false ? '暫時無法讀取排名，請稍後再進入' :
                !mine ? '完成首場排位賽，加入本季排名' : <>
                    <p>第 {mine.place} 名 / 共 {rows.length} 人</p>
                    <small>{ahead ? '再得 ' + fmt(ahead.score - stats.score + 1) + ' 分就能超越 ' + ahead.name :
                        rows.length === 1 ? '還沒有其他玩家上榜' : rows[1].place === 1 ? '目前並列第一' :
                            '領先第 2 名 ' + fmt(stats.score - rows[1].score) + ' 分'}</small>
                </>}
        </div>}
        <CareerTable data={data}/>
        {entries && rows.length > 0 && <h3 className="gold">本季名次</h3>}
        {entries && rows.map((row,i) => {
            const tier = rankAt(row.score,row.pending);
            return <div className="rank-line" key={i} aria-current={row.mine || undefined} style={{'--accent':tier.color}}>
                <span>#{row.place}</span><RankArt index={tier.index} size={37}/>
                <span>{row.name}<small>{tier.label}</small></span>
                <span>{fmt(row.score)} 分<small>{row.mine ? '我的積分' : signed(row.score - stats.score) + ' 分'}</small></span>
            </div>;
        })}
        <button onClick={() => open('lobby')}>回競技場</button>
    </div>;
}

export function RankBook({ season, stats, seasons = {}, open, goal }) {
    const [preview, setPreview] = useState(null);
    const current = rankAt(stats.score,stats.pending);
    const games = stats.wins + stats.draws + stats.losses - (stats.forfeits || 0);
    const records = Object.keys(seasons).sort().reverse().filter(key => key !== season.key);
    const best = [stats,...records.map(key=>seasons[key])].sort((a,b)=>b.peak-a.peak || peakRank(b).index-peakRank(a).index)[0];
    return <div className="duel-stack rank-book">
        <h2>{season.title} · 對戰段位</h2>
        <div className="rank-record" style={{ '--accent': current.color }}>
            <RankArt index={current.index} size={76}/>
            <b>{current.label}　{fmt(stats.score)} 分</b>
            <Progress score={stats.score} pending={stats.pending}/>
            <small>{nextStep(stats,current)}</small>
            <span>{stats.wins} 勝　{stats.draws} 平　{stats.losses} 敗</span>
            {stats.shields > 0 && <Shields count={stats.shields}/>}
            {!!stats.forfeits && <small>含中離 {stats.forfeits} 場 · 正確率只算完賽</small>}
            <small>正確率 {games ? Math.round(stats.correct * 100 / (stats.questions ?? games*10)) + '%' : '—'} · 最高 {stats.best} 連勝 · 目前 {stats.streak} 連勝</small>
        </div>
        <RankChallenge goal={goal} score={stats.score} open={open}/>
        <details className="duel-list draw-goals">
            <summary>怎麼升階？</summary>
            <p>小階看積分，升大段位還要達到單字與跨日目標。贏 <b className="mint">+20</b>，平手 <b className="mint">+10</b>。</p>
            <p>相同拼法只算一個單字，在台灣不同日期都答對就算跨日一次。學習紀錄跨季保留。</p>
            <p>積分先達標時，超過的分數不保留。晉級前暫停加扣分，完成單人挑戰或對戰補齊資格就會晉級。</p>
            <p>勝或平手，答對每題 +1（最多 +10），全對再 +5。<br/>連勝第 3 場起，每勝再 +3。</p>
            <p>當季排位賽的錯題全部訂正，再加 3 分。每場限一次，最多加到晉級門檻。掛機場不計分。</p>
            <p>輸了或中離，銀牌以下 0 分。<br/>金牌起扣分，低於門檻就降階。</p>
        </details>
        <details className="duel-list draw-goals">
            <summary>段位保護怎麼用？</summary>
            <p>每季首次升到金牌以上的新大段位，獲得 3 面護盾，傳奇也有。小階晉升或重回同段位不補發。</p>
            <p>接下來 3 場排位，贏或平手照常加分，輸了不扣分。中離或連續 3 題逾時仍扣分，每場都用掉 1 面。</p>
            <p>休閒賽和開戰前取消都不消耗護盾。</p>
        </details>
        <details className="duel-list draw-goals">
            <summary>怎麼配對？</summary>
            <p><b className="gold">排位賽</b>　依段位配對，段位越高，對手越強。</p>
            <p><b className="mint">休閒賽</b>　依近期答對率配對，解鎖後不限單字量。不計排位分，可累積晉級所需的單字。</p>
        </details>
        <h2>段位夥伴</h2>
        <small>點角色預覽升階 · 金牌起可看降階和護盾動畫</small>
        {ranks.map((rank,i) => <button key={rank.name} className="rank-row" style={{ '--accent': rank.color }}
            aria-current={i === current.index ? 'step' : undefined} onClick={() => setPreview(rank)}>
            <RankArt index={i} size={55}/>
            <span><b>{rank.name} · {rank.hero}</b><small>{fmt(rank.starts[0])} 分起 · 落敗 {signed(rank.loss)}</small>
                <small>單字 {rank.words} 個{rank.review ? ' · 跨日 '+rank.review+' 個':''}</small>
                <small>{reward(rank)}</small></span>
            <ChevronRight size={16}/>
        </button>)}
        {preview && <Preview rank={preview} close={() => setPreview(null)}/>}
        <button onClick={() => open('album')}>前往角色圖鑑</button>
        <h2>賽季榮譽殿堂</h2>
        <FounderMedal earned={hasFounderMedal(seasons)}/>
        <small>每年 2 月、9 月從木牌 III 重新開始，保留角色和最高紀錄。7、8 月休賽。</small>
        <p className="gold"><Trophy size={17}/> 歷史最高 · {peakRank(best).label}　{fmt(best.peak)} 分</p>
        {!records.length && <small>賽季結束後，這裡會留下你的戰績。</small>}
        {records.map(key => {
            const s = seasons[key];
            return <div key={key} className="duel-list"><p className="gold">{s.title} · {peakRank(s).label}</p>
                <small>最高 {fmt(s.peak)} 分 · {s.wins} 勝 {s.draws} 平 {s.losses} 敗 · 最高 {s.best} 連勝</small></div>;
        })}
        <button onClick={() => open('lobby')}>回競技場</button>
    </div>;
}
