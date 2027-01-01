import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { playSound } from '../utils/audio';
import './trivia-pack.css';

const teeth = 'l8 -9 8 9'.repeat(13);
const seam = 'M6 38V16'+teeth+'V38';
const bag = 'M6 38H214V51Q199 81 211 153Q203 262 214 289V320'+
    'l-8 9 -8 -9'.repeat(13)+'V289Q17 262 9 153Q21 81 6 51Z';
const star = 'M0 -10L2 -2L8 0L2 2L0 10L-2 2L-8 0L-2 -2Z';

// The detached foil folds back over the section still attached at the right.
// All dimensions, including the dragging contact, use the same 220-unit viewBox.
function Wrapper({ choice, cut }) {
    return <svg viewBox="0 0 220 336" aria-hidden="true" className="pack-wrapper">
        <defs>
            <linearGradient id="foil-face">
                <stop stopColor="var(--foil-shadow)"/><stop offset=".12" stopColor="var(--foil-light)"/>
                <stop offset=".25" stopColor="var(--foil)"/><stop offset=".68" stopColor="var(--foil)"/>
                <stop offset=".91" stopColor="var(--foil-dark)"/><stop offset="1" stopColor="var(--foil-light)"/>
            </linearGradient>
            <linearGradient id="foil-fold" x2="0" y2="1">
                <stop stopColor="var(--foil-shadow)"/><stop offset=".12" stopColor="var(--foil-dark)"/>
                <stop offset=".4" stopColor="var(--foil)" stopOpacity="0"/>
                <stop offset=".7" stopColor="var(--foil)" stopOpacity="0"/>
                <stop offset="1" stopColor="var(--foil-shadow)"/>
            </linearGradient>
            <linearGradient id="foil-flare">
                <stop stopColor="#fff" stopOpacity="0"/><stop offset=".5" stopColor="#fff" stopOpacity=".65"/>
                <stop offset="1" stopColor="#fff" stopOpacity="0"/>
            </linearGradient>
            <pattern id="foil-ribs" width="5" height="4" patternUnits="userSpaceOnUse">
                <path d="M0 0V4" stroke="#fff" strokeOpacity=".32" strokeWidth="2"/>
                <path d="M3 0V4" stroke="var(--foil-shadow)" strokeOpacity=".5"/>
            </pattern>
            <pattern id="foil-grid" width="32" height="32" patternUnits="userSpaceOnUse">
                <path d="M0 16L16 0L32 16L16 32Z" fill="none" stroke="#fff" strokeOpacity=".16"/>
                <path d="M14 16L16 14L18 16L16 18Z" fill="#fff" opacity=".45"/>
            </pattern>
            <clipPath id="foil-mask"><path d={bag}/></clipPath>
            <clipPath id="foil-attached"><rect ref={cut.attached} width="220" height="42"/></clipPath>
            <clipPath id="foil-loose"><rect ref={cut.loose} width="0" height="42"/></clipPath>
            <g id="foil-seal">
                <path d={seam} fill="url(#foil-face)" stroke="var(--foil-ink)" strokeWidth="3" strokeLinejoin="round"/>
                <path d={seam} fill="url(#foil-ribs)"/>
                <path d="M7 26H213" stroke="var(--foil-shadow)" strokeWidth="2"/>
                <path d="M7 28H213" stroke="var(--foil-light)" strokeWidth="2"/>
                <path d="M8 34H212" stroke="var(--foil-ink)" strokeWidth="2.5" strokeDasharray="6 4"/>
            </g>
            <g id="foil-page">
                <path fill="#182154" d="M0 12L-47 2V40L0 51Z" stroke="#182154" strokeWidth="7" strokeLinejoin="round"/>
                <path fill="var(--foil-light)" d="M0 12L-47 2V40L0 51Z"/>
                <path fill="#fff5ca" d="M0 10Q-15 -1 -41 -2V34Q-20 33 0 46Z" stroke="#182154" strokeWidth="4"/>
                <path d="M-34 13L-11 19M-34 22L-15 27" stroke="#b5916b" strokeWidth="3"/>
            </g>
        </defs>
        <path d={bag} fill="url(#foil-face)" stroke="var(--foil-ink)" strokeLinejoin="round" strokeWidth="3.5"/>
        <g clipPath="url(#foil-mask)">
            <rect x="6" y="38" width="208" height="255" fill="url(#foil-fold)"/>
            <rect x="6" y="50" width="208" height="242" fill="url(#foil-grid)"/>
            <path d="M6 51L29 71Q18 145 25 236L6 287Z M214 51L195 89Q190 152 198 255L214 288Z" fill="#fff" opacity=".25"/>
            <path d="M5 292L38 254L83 290L136 277L164 251L215 292Z" fill="var(--foil-shadow)" opacity=".36"/>
            <path d="M7 47H213M7 290H213" stroke="var(--foil-light)" strokeWidth="2"/>
            <path d="M6 297H214V336H6Z" fill="url(#foil-ribs)"/>
            <path d="M6 297H214M6 302H214" stroke="var(--foil-ink)" opacity=".6" strokeWidth="2"/>
            <g fill="#fffcde">
                <path d={star} transform="translate(42 108)"/>
                <path d={star} transform="translate(175 146) scale(.8)"/>
                <path d={star} transform="translate(154 96) scale(.6)"/>
                <path d={star} transform="translate(34 164) scale(.55)"/>
                <path d={star} transform="translate(181 221) scale(.58)"/>
                <path d={star} transform="translate(49 236) scale(.66)"/>
            </g>
            <g textAnchor="middle" fontWeight="900">
                <text x="110" y="74" fill="#fffce6" letterSpacing="2" fontSize="12" stroke="var(--foil-ink)" strokeWidth="2" paintOrder="stroke" fontFamily="monospace">ENGLISH HERO</text>
                <g transform="translate(110 124)">
                    <use href="#foil-page"/><use href="#foil-page" transform="scale(-1 1)"/>
                    <path d="M0 -41L10 -21L33 -18L16 -2L20 20L0 10L-20 20L-16 -2L-33 -18L-10 -21Z" stroke="#182154" strokeWidth="5" strokeLinejoin="round" fill="#ffcd34"/>
                    <path d="M0 -35L7 -18L23 -16L0 -10L-14 12L-11 -5L-22 -16L-7 -18Z" fill="#fff89d"/>
                    <path d="M-7 -11V-4M7 -11V-4" stroke="#302148" strokeWidth="4" strokeLinecap="round"/>
                </g>
                <g fontSize="43" fontFamily="system-ui,sans-serif" strokeLinejoin="round" paintOrder="stroke" letterSpacing="2">
                    <text x="111" y="226" stroke="#13143d" strokeWidth="10">冷知識</text>
                    <text x="111" y="222" fill="#fffced" stroke="#1b2358" strokeWidth="8">冷知識</text>
                </g>
                <rect x="46" y="242" width="128" height="28" rx="14" fill="#171841" stroke="var(--foil-light)" strokeWidth="2"/>
                <text x="110" y="261" fontSize="14" fill="var(--foil-light)">{choice?'★ 自選卡包 ★':'隨機卡包'}</text>
            </g>
            <g transform="skewX(-18)" opacity=".8">
                <rect className="pack-gloss" x="-88" width="80" height="335" fill="url(#foil-flare)"/>
            </g>
        </g>
        <g clipPath="url(#foil-attached)"><use href="#foil-seal"/></g>
        <g className="pack-strip"><g ref={cut.fold}>
            <g clipPath="url(#foil-loose)">
                <use href="#foil-seal"/>
                <path d="M6 37L20 10L34 37Z" fill="#fff" opacity=".42"/>
            </g>
        </g></g>
        <g ref={cut.spark} opacity="0">
            <path d={star} fill="#fff" transform="scale(1.6)"/>
        </g>
    </svg>;
}

const pieces = Array.from({length:18},(_,i)=>({
    '--origin':(i%6)*15+'%', '--delay': (i%6)*56+'ms', '--direction': (i*137.51)+'deg',
    '--drift': (i%2?-1:1)*(30+((i*31)%97))+'px', '--lift': (-34-(i*23)%83)+'px',
    '--reach': (116+(i*31)%133)+'px', '--spin': (i%2?-1:1)*(150+i*29)+'deg'
}));

// No category, icon or title on the special card until it turns over.
function GoldBack({ number }) {
    return <>
        <svg className="gold-compass" viewBox="-100 -100 200 200" fill="none" aria-hidden="true">
            <defs>
                <linearGradient id="gold-inlay" x2=".3" y2="1">
                    <stop stopColor="#fffad0"/><stop offset=".44" stopColor="#ffd55c"/>
                    <stop offset=".6" stopColor="#e9830a"/><stop offset="1" stopColor="#ffed91"/>
                </linearGradient>
            </defs>
            <circle r="75" stroke="#ecc470" strokeWidth="2"/>
            <circle r="69" stroke="#ffdb8c" strokeWidth="4" strokeDasharray="1 5"/>
            <circle r="59" fill="#2a1438" stroke="url(#gold-inlay)" strokeWidth="2"/>
            {[0,90,180,270].map(angle=><g key={angle} transform={'rotate('+angle+')'}>
                <path d="M0 -96L10 -75L0 -61L-10 -75Z" fill="url(#gold-inlay)"/>
                <path d={star} transform="translate(56 -56) scale(1.3)" fill="#ffffd2"/>
                <path d="M0 -54L14 -15L0 0Z" fill="#fffbd1"/>
                <path d="M0 -54L-14 -15L0 0Z" fill="url(#gold-inlay)"/>
                <path d="M-14 -15L-33 -33L-15 -14L0 0Z" stroke="#f3b94d" strokeWidth="3"/>
            </g>)}
            <path d="M0 -16L16 0L0 16L-16 0Z" fill="#dc7114" stroke="#fff5b9" strokeWidth="3"/>
            <path d={star} fill="#fff"/>
        </svg>
        <strong>{number}</strong>
    </>;
}

// Stagger the highlights along the frame, clear of the reading area.
const glints = [
    [6,8,38,0], [35,3,19,1], [94,14,32,2], [97,42,19,3], [4,56,23,2],
    [8,94,36,3], [59,97,20,4], [94,88,40,5], [87,5,21,5], [3,29,16,4]
];
function GoldShine() {
    return <div className="gold-shine" aria-hidden="true">
        {glints.map(([x,y,size,beat],i)=><i key={i} style={{
            left:x+'%',top:y+'%',width:size+'px',animationDelay:'calc(var(--flight) * '+(.595+beat*.041)+')'
        }}/>)}
    </div>;
}

function Pack({ choice, gold, burst, setStage }) {
    const pull=useRef(null);
    const cut={attached:useRef(null),loose:useRef(null),fold:useRef(null),spark:useRef(null)};
    const grip=useRef(null);
    useLayoutEffect(()=>{
        const element=grip.current;
        const duration=choice?640:430;
        let frame, timer, last, progress=0, drag=null;
        const paint=value=>{
            if (!progress && value>0) {
                element.dataset.tearing='';
                playSound('foil');
            }
            progress=Math.min(1,value);
            const x=6+208*progress;
            cut.attached.current.setAttribute('x',progress===1?220:x-2);
            cut.loose.current.setAttribute('width',154*progress);
            cut.fold.current.setAttribute('transform',`translate(${x} 38) rotate(${-18-24*progress}) translate(-6 -38)`);
            cut.spark.current.setAttribute('transform',`translate(${x} 38)`);
            cut.spark.current.setAttribute('opacity',progress>0 && progress<1?1:0);
            element.style.setProperty('--cut',progress);
            if (progress===1) setStage('burst');
        };
        const tick=now=>{
            paint(progress+Math.max(0,now-last)/duration);
            last=now;
            if (progress<1) frame=requestAnimationFrame(tick);
        };
        const release=()=>{
            drag=null;
            clearTimeout(timer);
            cancelAnimationFrame(frame);
            if (progress>=1) return;
            last=performance.now();
            frame=requestAnimationFrame(tick);
        };
        pull.current={
            start(event){
                if (!event.isPrimary || event.button!==0 || progress>=1) return;
                element.setPointerCapture(event.pointerId);
                clearTimeout(timer);
                cancelAnimationFrame(frame);
                drag={id:event.pointerId,x:event.clientX,from:progress,width:element.getBoundingClientRect().width};
            },
            move(event){
                if (!drag || event.pointerId!==drag.id || progress>=1) return;
                paint(Math.max(progress,drag.from+(event.clientX-drag.x)/drag.width));
            },
            end(event){ if(drag?.id===event.pointerId) release(); },
            release
        };
        timer=setTimeout(release,choice?1400:1150);
        return ()=>{ clearTimeout(timer); cancelAnimationFrame(frame); };
    },[choice,setStage]);

    return <>
        <div className="pack-sky" aria-hidden="true"><i/></div>
        {gold && burst && <div className="gold-aura" aria-hidden="true">
            <svg viewBox="-200 -200 400 400" preserveAspectRatio="none" fill="#fffce1">
                {pieces.map((piece,i)=><path key={i} d={star}
                    transform={`rotate(${i*20}) translate(0 ${135+i*37%47}) scale(${.35+(i%4)*.18})`}/>)}
            </svg>
        </div>}
        <div className={'pack-stage '+(choice?'choice-foil':'random-foil')}>
            <button type="button" ref={grip} aria-label="撕開卡包" className="pack-grip"
                onPointerDown={e=>pull.current.start(e)} onPointerMove={e=>pull.current.move(e)}
                onPointerUp={e=>pull.current.end(e)} onLostPointerCapture={e=>pull.current.end(e)}
                onClick={()=>pull.current.release()}>
                <i className="pack-beam" aria-hidden="true"/>
                <Wrapper choice={choice} cut={cut}/>
                <span className="pack-fragments" aria-hidden="true">{pieces.map((style,i)=><i key={i} style={style}/>)}</span>
            </button>
        </div>
        {burst && <div className="pack-stars" aria-hidden="true">{pieces.map((style,i)=><i key={i} style={style}/>)}</div>}
        <div id="pack-label" className="pack-label" role="status">{choice?'自選卡包':'隨機卡包'} · {burst?'獲得冷知識卡':'向右滑撕開'}</div>
        <button type="button" className="pack-skip" onClick={()=>setStage('card')}>跳過動畫 ›</button>
    </>;
}

// A packet is presentation only. Its card has already been committed by claimCard.
// Reopening an owned card, skipping or closing never makes another claim.
export default function TriviaCardDialog({ pack, owned, special, category, title, number, onClose, children }) {
    const fresh=!!pack;
    const choice=pack==='choice';
    const gold=special;
    const flight=gold?2450:1100;
    const dialog=useRef(null);
    const [stage,setStage]=useState(()=>fresh && !window.matchMedia('(prefers-reduced-motion: reduce)').matches?'sealed':'card');
    const opening=stage!=='card';
    // The outside identifies the ticket. Reveal the saved card color only after tearing.
    const showGold=stage==='sealed' ? choice : gold;
    const chime=useRef(false);
    useLayoutEffect(()=>{
        const el=dialog.current;
        const previous=document.activeElement;
        el.showModal();
        return ()=>{el.close();previous?.focus?.({preventScroll:true});};
    },[]);
    useEffect(()=>{
        if(stage!=='burst') return;
        const timer=setTimeout(()=>setStage('card'),flight);
        return ()=>clearTimeout(timer);
    },[stage,flight]);
    useEffect(()=>{
        if(!fresh || stage==='sealed' || chime.current) return;
        const timer=setTimeout(()=>{chime.current=true;playSound('paired');},stage==='card'?0:gold?flight*.61:100);
        return ()=>clearTimeout(timer);
    },[fresh,stage,gold,flight]);
    useLayoutEffect(()=>{
        if(!opening && fresh) dialog.current.querySelector('.trivia-sheet').focus({preventScroll:true});
    },[opening,fresh]);
    return <dialog ref={dialog} aria-labelledby={opening?'pack-label':'trivia-title'}
        className={'trivia-popup '+(showGold?'gold-pack':'blue-pack')+(opening?' showing-pack':'')}
        data-stage={stage} style={{'--flight':flight+'ms'}}
        onCancel={event=>{event.preventDefault();opening?setStage('card'):onClose();}}
        onClick={event=>{if(!opening && event.target===event.currentTarget) onClose();}}>
        {opening && <Pack choice={choice} gold={gold} burst={stage==='burst'} setStage={setStage}/>}
        <div inert={opening?'':undefined} aria-hidden={opening||undefined} tabIndex={-1}
            className={'trivia-sheet max-h-full overflow-y-auto w-full max-w-xs border-4 p-5 text-center '+
                (owned?'trivia-owned':'bg-[#2d2347] border-amber-500')}>
            {opening && <div className="pack-cover" aria-hidden="true">
                <div className="pack-cover-brand">✦　ENGLISH HERO　✦</div>
                {gold ? <GoldBack number={number}/> : <>
                    <div className="pack-cover-emblem">{category?.icon}</div>
                    <strong>{title}</strong>
                    <span>{category?.label}</span>
                </>}
            </div>}
            {children}
            {gold && stage==='burst' && <GoldShine/>}
        </div>
    </dialog>;
}
