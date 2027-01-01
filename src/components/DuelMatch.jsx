import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, Crown, Volume2, X, LogOut } from 'lucide-react';
import { arenaNow } from '../utils/arena-session-service.js';
import { shuffleWith } from '../utils/phrase-library.js';
import { createSessionId } from '../utils/session-id.js';
import { playMusic, playSound, speakText, prepareVictory, playVictory } from '../utils/audio.js';
import { heroes, firstSecret } from '../utils/duel-rewards.js';
import { scoredRow, totals, DUEL_MS } from '../utils/duel-scoring.js';
import { Hero, Sparkles } from './DuelHeroes.jsx';
import HeroPortrait from './HeroPortrait.jsx';
import DuelReport from './DuelReport.jsx';
import { RankResult, RankChallenge, rankRevealDelay, FounderMedal } from './DuelRanks.jsx';
import { trainingKey } from '../utils/duel-ranks.js';
import { pairingTime } from '../utils/duel-scenes.js';

const selected = (row, id) => row.options.find(o => o.id === id);
const correct = row => row.answer === row.target.id;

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

const signed = n => (n >= 0 ? '+' : '') + n;
const seconds = ms => (ms / 1000).toFixed(1) + ' 秒';

function Round({ scene, q, onAnswer, score, opponent, hero, palette, index, leave }) {
    const [elapsed, setElapsed] = useState(0);
    const [locked, setLocked] = useState(null);
    const roundHeader = useRef(null);
    const start = useRef(0);
    const lock = id => {
        const time = Math.min(DUEL_MS, Math.floor(performance.now() - start.current));
        const answer = time >= DUEL_MS ? null : id;
        const answeredAt = Math.floor(arenaNow());
        setLocked(previous => previous ?? { answer, elapsed: time, answeredAt });
        setElapsed(time);
    };

    // The clock continues after either player locks. Both deadlines are relative
    // to the same start, so waiting never changes an answer or its points.
    useLayoutEffect(() => {
        roundHeader.current.closest('.duel').scrollTop = 0;
        start.current = performance.now();
        const timer = setInterval(() => {
            const time = Math.min(DUEL_MS, Math.floor(performance.now() - start.current));
            setElapsed(time);
            if (time >= DUEL_MS) {
                setLocked(previous => previous ?? { answer: null, elapsed: DUEL_MS });
                clearInterval(timer);
            }
        }, 30);
        return () => clearInterval(timer);
    }, []);
    const rivalDone = elapsed >= q.delay;
    const reveal = Boolean(locked && rivalDone);
    const row = reveal ? scoredRow({ ...q, ...locked }) : null;
    const mine = locked?.answer === q.target.id;
    const remaining = DUEL_MS - (reveal ? Math.max(locked.elapsed, q.delay) : elapsed);
    const advance = useRef(onAnswer);
    advance.current = onAnswer;
    useEffect(() => {
        if (!reveal) return;
        const at = Math.floor(arenaNow());
        playSound(mine ? 'correct' : 'wrong');
        const timer = setTimeout(() => advance.current(scoredRow({ ...q, ...locked }), at), mine ? 1300 : 2000);
        return () => clearTimeout(timer);
    }, [reveal, q, locked, mine]);
    const status = (time, points) => points != null
        ? <small className="duel-gain">{time === DUEL_MS ? '逾時' : seconds(time)} <b>{signed(points)}</b></small>
        : <small>{time != null ? '已作答' : '作答中'}</small>;
    return <>
        <header ref={roundHeader}><b>第 {index + 1} / 10 題</b><span>{reveal ? '答案揭曉' : '剩 ' + seconds(remaining)}</span>
            <button disabled={reveal} onClick={leave}>退出</button></header>
        <div className="duel-meter"><div style={{ width: (remaining / DUEL_MS * 100) + '%' }}/></div>
        <div className="duel-versus duel-live" data-scene={scene}>
            <div className="duel-me">你{status(locked?.elapsed, row?.points)}<Hero id={hero} palette={palette} size={80}/></div>
            <strong className="duel-score" aria-label="目前比分">{reveal && index === 9 ? '終局' : <>
                <span className="duel-me">{score.score + (row?.points ?? 0)}</span>
                <i>:</i>
                <span className="duel-them">{score.rivalScore + (row?.rivalPoints ?? 0)}</span>
            </>}</strong>
            <div className="duel-them">{heroes[opponent]}{status(rivalDone ? q.delay : null, row?.rivalPoints)}<Hero id={opponent} size={80}/></div>
        </div>
        <div className="duel-stack">
            <Options question={q} answer={locked?.answer} reveal={reveal} onChoose={lock} disabled={!!locked}/>
            <p aria-live="polite">{reveal ? <span className={mine ? 'mint' : 'gold'}>
                {mine ? '✓ 答對了！' : (row.timeout ? '逾時' : '✕ 答錯') + ' · 正解是「' + q.target.chinese + '」'}</span>
                : locked ? '已鎖定 · 等待對手作答' : rivalDone ? '對手已作答，換你了！' : '雙方作答後揭曉答案'}</p>
        </div>
    </>;
}

function QuitDialog({ game, resume, leave }) {
    const ref = useRef(null);
    useLayoutEffect(() => {
        const dialog = ref.current;
        dialog.showModal();
        return () => dialog.close();
    }, []);
    return <dialog ref={ref} className="draw-dialog quit-dialog" aria-labelledby="quit-title"
        onCancel={event => { event.preventDefault(); resume(); }}>
        <div className="duel-stack">
            <LogOut size={34} className="rose"/>
            <h2 id="quit-title">要退出這場對戰嗎？</h2>
            <p>退出算落敗，<b className="rose">{!game.seasonKey ? '不影響段位' :
                game.loss ? '排位扣 ' + -game.loss + ' 分' : '排位 0 分'}</b><br/>本場不發獎勵，也不打卡。</p>
            {game.shields > 0 && <small className="gold">中離不受保護，仍會用掉 1 面護盾。</small>}
            <small>作答倒數仍在進行</small>
            <div className="duel-two"><button className="primary" autoFocus onClick={resume}>繼續作答</button>
                <button onClick={leave}>確定退出</button></div>
        </div>
    </dialog>;
}

function Fighter({ id, name, style, play }) {
    return <span className="pair-fighter"><b>{name}</b>
        <HeroPortrait style={style} size={91} play={play}>
            <Hero id={id} palette={style?.palette} size={style && style.frame!=='off'?61:91}/>
        </HeroPortrait></span>;
}

const afterSearch = [
    { step:'found', ms:1250, sound:'paired' },
    { step:'enter', ms:450 },
    ...[3,2,1].map(step => ({ step, ms:1000, sound:'countdown' }))
];

// Only vary the presentation. The match, odds and answer times are already set.
function pairingSequence(game) {
    if (game.rematch) return {
        strip:[game.opponent], intro:[{step:'search', ms:1200, label:'準備再戰中'}, ...afterSearch]
    };
    const ms = pairingTime();
    const expand = ms > 4000;
    const pool = shuffleWith(heroes.slice(0,firstSecret).map((_,i)=>i)
        .filter(id=>id!==game.opponent && id!==game.hero));
    const first = pool.slice(0,6);
    const opening = expand ? Array.from({length:7},()=>shuffleWith(first)).flat() : pool;
    const initial = game.seasonKey ? '依段位配對中' : '依答對率配對中';
    return {
        strip:[...opening,...shuffleWith(pool),game.opponent],
        intro:[{step:'search', ms, label:expand ? '尋找對手中' : initial,
            later:expand ? '擴大搜尋中' : '挑選對手中', hintAt:expand ? 4000 : ms * .4}, ...afterSearch]
    };
}

export function Pairing({ game, cancel, ready, busy }) {
    const [{strip,intro}] = useState(() => pairingSequence(game));
    const [index, setIndex] = useState(0);
    const [status, setStatus] = useState(intro[0].label);
    const { step, ms, sound, later, hintAt } = intro[index];
    const casual = !game.seasonKey;
    const stripRef = useRef(null);
    useEffect(() => {
        if (!casual || step !== 'search' || strip.length < 2) return;
        const reel = stripRef.current;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        // Follow the actual eased strip. Skip rapid crossings instead of playing a backlog.
        const top = reel.parentElement.getBoundingClientRect().top;
        const height = reel.getBoundingClientRect().height / strip.length;
        if (!height) return;
        let frame, previous = -1, lastSound = -Infinity;
        const sync = now => {
            const slot = Math.round((top - reel.getBoundingClientRect().top) / height);
            if (slot !== previous && slot < strip.length - 1 && now - lastSound >= 90) {
                playSound('opponentTick');
                lastSound = now;
            }
            previous = slot;
            frame = requestAnimationFrame(sync);
        };
        frame = requestAnimationFrame(sync);
        return () => cancelAnimationFrame(frame);
    }, [casual, step, strip]);
    const next = useRef(ready);
    next.current = ready;
    useEffect(() => {
        // Start the next interval after the current scene mounts. A slow frame
        // should never skip a number or take time away from the first question.
        if (casual && step === 'enter') playMusic('duel');
        if (sound) playSound(casual && step === 'found' ? 'opponentSelected' : sound);
        const hint = later && setTimeout(() => setStatus(later), hintAt);
        const timer = setTimeout(() => {
            if (index === intro.length - 1) next.current();
            else setIndex(index + 1);
        },ms);
        return () => { clearTimeout(hint); clearTimeout(timer); };
    }, [index,ms,sound,later,hintAt,intro,casual,step]);
    const found = step === 'found';
    if (step !== 'search' && !found) return <div className="duel-intro duel-entry" data-scene={game.scene}>
        <h1>{game.seasonKey ? '排位賽' : '休閒賽'} · 準備開戰</h1>
        <div className="entry-field">
            <div className="duel-me"><Fighter id={game.hero} name="你" style={game.heroStyle ?? game.frogStyle} play={!game.rematch}/></div>
            <div className="entry-clock" aria-live="assertive" aria-atomic="true">
                <b key={step}>{busy ? '…' : step === 'enter' ? 'VS' : step}</b>
            </div>
            <div className="duel-them"><Fighter id={game.opponent} name={heroes[game.opponent]}/></div>
        </div>
        <p>共 10 題 · 每題 10 秒</p>
        <button disabled={busy} onClick={cancel}>{busy ? '正在開戰…' : '取消對戰'}</button>
    </div>;
    return <div className={'duel-intro pairing' + (found ? ' paired' : '') + (intro[0].ms > 4000 ? ' extended' : '')}
        style={{'--search-time':intro[0].ms + 'ms'}}>
        <h1 aria-live="polite">{game.seasonKey ? '排位賽' : '休閒賽'} · {found ? '配對成功' : status}</h1>
        <div className="duel-versus" data-scene={game.scene}>
            <div className="duel-me"><Fighter id={game.hero} name="你" style={game.heroStyle ?? game.frogStyle}/></div>
            <strong>VS</strong>
            <div className="duel-them" aria-label={found ? heroes[game.opponent] : '尋找對手'}>
                <div className="pair-window" aria-hidden="true">
                    <div className="pair-strip" ref={stripRef}>{strip.map((id,i) => <Fighter key={i} id={id} name={heroes[id]}/>)}</div>
                </div>
            </div>
        </div>
        <p>10 題 · 答對越快得分越高<small>第 1 題開始後離開算落敗{game.seasonKey && game.loss ? '，扣 ' + -game.loss + ' 分' : ''}</small></p>
        <button disabled={busy} onClick={cancel}>{busy ? '正在開戰…' : '取消對戰'}</button>
    </div>;
}

export function Match({ game, leave, finish }) {
    const [rows, setRows] = useState([]);
    const [quit, setQuit] = useState(false);
    useEffect(() => prepareVictory(game.hero, game.opponent), [game.hero, game.opponent]);
    return <><Round scene={game.scene} palette={game.heroStyle?.palette} key={rows.length} q={game.questions[rows.length]} hero={game.hero} opponent={game.opponent}
        index={rows.length} score={totals(rows)}
        leave={() => setQuit(true)} onAnswer={(row, at) => {
            const next = [...rows, row];
            if (next.length < 10) setRows(next);
            else {
                const { questions, ...match } = game;
                finish({ ...match, at, rows: next });
            }
        }}/>
        {quit && <QuitDialog game={game} resume={() => setQuit(false)} leave={leave}/>}
    </>;
}

const outcome = points => points === 300 ? '勝利' : points === 200 ? '平手' : '落敗';

export function Finale({ recap, done }) {
    const [reduce] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const [progress, setProgress] = useState(reduce ? 1 : 0);
    const finished = progress === 1;
    const resultScore = recap.resultScore ?? recap.arenaScore;
    const tied = resultScore === 200;
    const won = resultScore === 300;
    const winner = tied ? null : won ? recap.hero : recap.opponent;
    const revealDelay = reduce ? 0 : rankRevealDelay(recap.ranking);
    const [showTotal, setShowTotal] = useState(!revealDelay);
    useEffect(() => {
        if (reduce) return;
        const start = performance.now();
        let frame;
        const animate = now => {
            const t = Math.max(0, Math.min(1, (now - start - 250) / 1200));
            setProgress(t);
            if (t < 1) frame = requestAnimationFrame(animate);
        };
        frame = requestAnimationFrame(animate);
        return () => cancelAnimationFrame(frame);
    }, [reduce]);
    const next = useRef(done);
    next.current = done;
    useEffect(() => {
        if (finished) return playVictory(winner);
    }, [finished, winner]);
    useEffect(() => {
        if (!finished || !revealDelay) return;
        const timer = setTimeout(() => setShowTotal(true), revealDelay);
        return () => clearTimeout(timer);
    }, [finished, revealDelay]);
    useEffect(() => {
        if (!finished || !showTotal) return;
        const timer = setTimeout(() => next.current(), 2350);
        return () => clearTimeout(timer);
    }, [finished, showTotal]);
    const style = recap.heroStyle ?? recap.frogStyle;
    const fighter = (id, title, score, winner, frame) => <div className={finished && winner ? 'champion' : ''}>
        <div className="duel-podium">
            {finished && winner && <Crown size={32} />}
            <HeroPortrait style={frame} size={115}>
                <Hero id={id} palette={id===recap.hero?style?.palette:null} size={frame?77:115} width={116}/>
            </HeroPortrait>
        </div>
        <b>{title}</b><strong>{Math.round(score * progress)}</strong>
    </div>;
    return <div className={'duel-finale' + (recap.ranking?.gains?.length ? ' with-gains' : '')}>
        <small>✦　FINAL SCORE　✦</small>
        <h1 aria-live="polite"><span key={String(finished)}>{finished ? outcome(resultScore) : '最終比分'}</span></h1>
        <div className="duel-finalists">
            {fighter(recap.hero, '你', recap.score, won, style?.frame!=='off' && style)}
            <span>VS</span>
            {fighter(recap.opponent, heroes[recap.opponent], recap.rivalScore ?? recap.rivalCorrect, !won && !tied)}
        </div>
        {finished && <Sparkles/>}
        <p>{finished ? (tied ? '勢均力敵！' : won ? '你領先 ' + (recap.score - recap.rivalScore) + ' 分！' :
            '相差 ' + (recap.rivalScore - recap.score) + ' 分，再試一次！') : '正在計算雙方得分…'}</p>
        {recap.ranking && <div className={'duel-settlement' + (finished ? '' : ' pending')}>
            <RankResult ranking={recap.ranking} animate={finished && !reduce}/>
        </div>}
        <button onClick={done}>{!finished || !showTotal ? '跳過動畫' : recap.ranking?.promoted || recap.promotion ? '查看晉級 ›' :
            recap.ranking?.demoted ? '查看降階 ›' : recap.ranking?.blocked ? '查看護盾 ›' : '看答題回顧 ›'}</button>
    </div>;
}

const pending = recap => recap.rows.filter(r => !correct(r) && !recap.corrected.includes(r.target.id));

function ReviewScore({ mine, right, time, points }) {
    const Icon = right ? Check : X;
    const state = time === DUEL_MS ? '逾時' : right ? '答對' : '答錯';
    return <div className={'duel-stat ' + (mine ? 'duel-me' : 'duel-them')}>
        <b><Icon size={17} strokeWidth={3.4} aria-label={state}/>{points != null && signed(points)}</b>
        {points != null && <small>{time === DUEL_MS ? '逾時' : seconds(time)}</small>}
    </div>;
}

export function Recap({ recap, retry, start, open, records, goal, score }) {
    const remaining = pending(recap);
    return <div className="duel-stack duel-recap">
        <div className="duel-result">
            <div className="duel-me">你<strong>{recap.score}</strong></div>
            <h2>{recap.idleReason ? '不計場次' : outcome(recap.resultScore ?? recap.arenaScore)}</h2>
            <div className="duel-them">{heroes[recap.opponent]}<strong>{recap.rivalScore ?? recap.rivalCorrect}</strong></div>
        </div>
        <small className="rank-payout"><span>{recap.ranking?'排位賽':'休閒賽'}</span>
            {!recap.idleReason && <span>{recap.zeroCorrect ? '全錯不打卡' :
                recap.correctCount>=5 ? '已達打卡條件' : recap.correctedCheckIn ? '已訂正補打卡' :
                remaining.length ? '訂正全場錯題可補打卡' : '已完成訂正'}</span>}
        </small>
        {!!recap.studyReward?.awards?.length && <small className="text-amber-200" role="status">打卡獎勵 · {recap.studyReward.awards.join('、')}</small>}
        {recap.idleReason && <small className="rose">{recap.idleReason}，不計打卡與完賽。{recap.ranking && !recap.ranking.pending && '排位比照中離扣分，護盾無效。'}</small>}
        <DuelReport recap={recap} current={records?.[recap.mastery?.hero]?.count} details={()=>open('mastery',recap.mastery.hero)}/>
        <RankResult ranking={recap.ranking}/>
        {recap.seasonKey === trainingKey && recap.ranking && !recap.idleReason && <FounderMedal earned/>}
        {goal?.pending && <RankChallenge {...{goal,score,open}} play={()=>start()}/>}
        {recap.promotion && <small className="mint">跨日或單字目標達成，已完成晉級！</small>}
        {recap.seasonKey && !recap.ranking && <small>賽季已切換，本場不計排位分。</small>}
        {!recap.bonusOnly && recap.rivalScore != null && <small>舊制紀錄 · 此場答錯或逾時有扣分</small>}
        {remaining.length > 0 && <button className="primary" onClick={retry}>重練 {remaining.length} 題</button>}
        <div className="duel-review-list">
            <div className="duel-columns"><span>單字</span><span className="duel-me">你</span><span className="duel-them">對手</span></div>
            {recap.rows.map(r => <div key={r.target.id} className={'duel-review' + (correct(r) ? '' : ' missed')}>
                <div>
                    <button onClick={() => speakText(r.target.word)} aria-label={'朗讀 ' + r.target.word}>
                        <span>{r.target.word}</span><Volume2 size={15}/>
                    </button>
                    {!correct(r) && <div className="duel-meaning"><span>正解</span>{r.target.chinese}</div>}
                    {recap.corrected.includes(r.target.id) && <small>已訂正</small>}
                </div>
                <ReviewScore mine right={correct(r)} time={r.elapsed} points={r.points}/>
                <ReviewScore right={r.rival === r.target.id} time={r.delay} points={r.rivalPoints}/>
            </div>)}
        </div>
        {!!recap.unlocked.length && <button onClick={() => open('album')}>新角色　{recap.unlocked.map(id => heroes[id]).join('、')} · 換裝 ›</button>}
        <div className="duel-two"><button onClick={() => start(recap.opponent)}>再戰一場<small>{recap.ranking ? '排位賽' : '休閒賽'}</small></button><button onClick={() => start()}>換個對手<small>{recap.ranking ? '排位賽' : '休閒賽'}</small></button></div>
        <button onClick={() => open('lobby')}>回競技場</button>
    </div>;
}

export function Corrections({ recap, submit, busy, back, again }) {
    const [queue] = useState(() => pending(recap).map(r => ({ ...r, options: shuffleWith(r.options) })));
    const [index, setIndex] = useState(0);
    const [choice, setChoice] = useState(null);
    const [saved, setSaved] = useState(false);
    const q = queue[index];
    const answer = choice && selected(q, choice.answer);
    const remaining = pending(recap).length;
    const send = async action => {
        setChoice(action);
        if (await submit(action)) setSaved(true);
    };
    return <div className="duel-stack">
        <h2>已訂正 {recap.corrected.length} / {10 - recap.correctCount}</h2>
        {q ? <>
            <small>錯題重練 · 不限時 · {recap.idleReason ? '本場訂正不發獎勵' : recap.zeroCorrect ? '本場訂正不發金幣' : '不改變比分'}</small>
            <Options question={q} answer={choice?.answer} disabled={!!choice} reveal={!!choice}
                onChoose={id => send({ kind: 'correct', eventId: createSessionId(), matchId: recap.id, id: q.target.id, answer: id })}/>
            {choice && <p className="gold">{answer.id === q.target.id ? '✓ 已答對' : '正解'}　{q.target.word} · {q.target.chinese}</p>}
            {saved && <button className="primary" onClick={() => { setIndex(index + 1); setChoice(null); setSaved(false); }}>
                {index + 1 === queue.length ? '查看訂正結果' : '下一題'}</button>}
            {choice && !saved && !busy && <button onClick={() => send(choice)}>重試儲存</button>}
        </> : remaining ? <button className="primary" onClick={again}>再練 {remaining} 題</button> : <h2>全部訂正了！</h2>}
        <button disabled={busy} onClick={back}>{remaining ? '稍後再練' : '回到原回顧'}</button>
    </div>;
}
