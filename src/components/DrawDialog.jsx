import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronsDown, Crown, Gem, Heart, Moon, Star, Ticket, Zap } from 'lucide-react';
import { drawTable, heroes, shardCost } from '../utils/duel-rewards.js';
import { playReelPhase } from '../utils/audio.js';

const symbols = [Crown, Heart, Star, Gem, Moon, Zap];
const stopOrder = [0, 2, 1];

function reelStrip() {
    const strip = [...symbols];
    for (let i = strip.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [strip[i], strip[j]] = [strip[j], strip[i]];
    }
    return [...strip, strip[0]];
}

function Lever({ disabled, pull }) {
    const drag = useRef(null);
    const [travel, setTravel] = useState(0);
    const activate = () => {
        setTravel(76);
        pull();
    };
    useEffect(() => {
        if (!disabled) {
            setTravel(0);
            return;
        }
        const timer = setTimeout(() => setTravel(0), 220);
        return () => clearTimeout(timer);
    }, [disabled]);
    const release = e => {
        if (drag.current?.id !== e.pointerId) return;
        const { x, y, moved } = drag.current;
        drag.current = null;
        const dy = e.clientY - y;
        const tap = !moved && Math.hypot(e.clientX - x, dy) < 10;
        if (e.type === 'pointerup' && (tap || dy >= 42)) activate();
        else setTravel(0);
    };
    return <button type="button" className="draw-lever" disabled={disabled} autoFocus
        aria-label="拉下拉桿，使用 1 張券抽角色"
        style={{ '--travel': travel + 'px', '--rod': 1 - travel / 38 }}
        onPointerDown={e => {
            if (!e.isPrimary || e.button !== 0 || disabled) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
        }}
        onPointerMove={e => {
            const start = drag.current;
            if (start?.id !== e.pointerId) return;
            const dy = e.clientY - start.y;
            if (Math.hypot(e.clientX - start.x, dy) >= 10) start.moved = true;
            setTravel(Math.min(76, Math.max(0, dy)));
        }}
        onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
        onClick={e => { if (e.detail === 0) activate(); }}>
        <span aria-hidden="true" className="draw-rod"/>
        <span aria-hidden="true" className="draw-knob"/>
        <ChevronsDown aria-hidden="true" size={24}/>
    </button>;
}

export default function DrawDialog({ tickets, guaranteed, Hero, draw, cancel, reveal }) {
    const dialog = useRef(null);
    const [ready, setReady] = useState(false);
    const [strips, setStrips] = useState(null);
    const [receipt, setReceipt] = useState(null);
    const prize = receipt?.prize;
    const tier = drawTable.find(row => row.id === prize)?.tier;
    const finalSpinMs = tier === 4 ? 2100 : 1500;
    const [stops, setStops] = useState(0);
    const [failed, setFailed] = useState(false);
    const spinning = strips !== null;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const brakeMs = stops === 2 ? (reduced ? 150 : finalSpinMs) : 0;

    useLayoutEffect(() => {
        if (spinning) return playReelPhase(stops, brakeMs);
    }, [spinning, stops, brakeMs]);

    useLayoutEffect(() => {
        const modal = dialog.current;
        modal.showModal();
        return () => modal.close();
    }, []);

    const pull = async () => {
        if (spinning) return;
        setFailed(false);
        setStrips(stopOrder.map(reelStrip));
        // Only the transaction chooses the hero. Retries reuse the same receipt.
        const result = await draw();
        if (result?.stale) return cancel();
        if (!result) {
            setStrips(null);
            setFailed(true);
            return;
        }
        setReceipt({ prize: result.prize, shards: result.shards, guaranteed: result.guaranteed });
    };

    useEffect(() => {
        if (!receipt) return;
        // Left, right, center, then hold the completed line before showing the prize.
        const delays = reduced ? [80, 120, 150, 550] : [2100, 900, finalSpinMs, 1150];
        const timer = setTimeout(() => {
            if (stops === 3) reveal(receipt);
            else setStops(stops + 1);
        }, delays[stops]);
        return () => clearTimeout(timer);
    }, [receipt, stops, reveal, finalSpinMs, reduced]);

    return <dialog className="draw-dialog" ref={dialog} aria-labelledby="draw-title"
        onCancel={e => { e.preventDefault(); if (!spinning) cancel(); }}>
        {!ready ? <div className="duel-stack">
            <Ticket className="draw-ticket" size={52} aria-hidden="true"/>
            <h2 id="draw-title">要使用 1 張抽獎券嗎？</h2>
            <p>{guaranteed ? '本次保底，必得未擁有的非傳說角色' : '重複角色會轉成英雄碎片'}</p>
            <small>{guaranteed ? '抽到新角色後，連續重複次數歸零' : '傳說機率 1% · ' + shardCost + ' 個碎片可換 1 張券'}</small>
            <small>目前有 {tickets} 張券，抽完剩 {tickets - 1} 張</small>
            <div className="duel-two">
                <button onClick={cancel}>先不抽</button>
                <button className="primary" onClick={() => setReady(true)}>確定使用</button>
            </div>
        </div> : <div className="duel-stack">
            <h2 id="draw-title">英雄拉霸機</h2>
            <div className={'draw-machine' + (spinning ? ' spinning' : '')} data-tier={stops >= 2 ? tier : undefined}
                data-stops={stops} style={{ '--final-spin':finalSpinMs + 'ms' }}>
                <div className="draw-cabinet" aria-hidden="true">
                    <div className="draw-marquee">✦　<Crown size={26}/>　✦</div>
                    <div className="draw-reels">
                        {stopOrder.map((_, i) => {
                            const stopped = stopOrder.indexOf(i) < stops;
                            return <div key={i} className={'draw-reel' + (stopped ? ' stopped' : '')}>
                                {stopped ? <Hero id={prize} size={76} width={68}/> : spinning ?
                                    <div className="draw-strip">{strips[i].map((Icon, j) =>
                                        <span key={j}><Icon/></span>)}</div> : '?'}
                            </div>;
                        })}
                    </div>
                    <div className="draw-lights"/>
                </div>
                <Lever disabled={spinning} pull={pull}/>
            </div>
            <div role="status" className="gold">{spinning
                ? ['誰會加入你的隊伍？', '第一格停了！', '只剩中間一格…', '三格連線！' + heroes[prize]][stops]
                : '點一下拉桿，或向下拉'}</div>
            {failed ? <p role="alert">還沒收到結果，請再拉一次。重試不會重複扣券。</p>
                : <small>{!spinning ? '拉下才會使用 1 張抽獎券'
                    : !receipt ? '正在確認抽獎券…' : '剩下 ' + tickets + ' 張抽獎券'}</small>}
            {spinning ? <button disabled={!receipt} onClick={() => reveal(receipt)}>直接揭曉</button>
                : <button onClick={cancel}>{failed ? '返回抽角色' : '先不抽'}</button>}
        </div>}
    </dialog>;
}
