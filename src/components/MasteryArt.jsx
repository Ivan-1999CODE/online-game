import React, { useId } from 'react';
import { moves } from '../utils/duel-moves.js';
import { masteryThemes } from '../utils/mastery-themes.js';
import './mastery-art.css';

// Mirror a carved ornament across the portrait. Keep the interior clear for the sprite.
const trims = {
    leaf:'M44 80Q78 63 78 32Q86 14 98 12Q104 61 60 74L73 62Z',
    blade:'M44 77L72 42 69 31 81 37 92 5 98 39 88 51 98 49 79 67Z',
    crag:'M38 82L53 56 69 53 78 20 91 10 99 38 88 65 76 59 71 80Z',
    bubble:'M40 80Q44 59 63 60C54 40 73 31 82 39C69 16 102 12 98 39Q98 62 79 63Q71 86 40 80Z',
    wave:'M43 78Q80 60 72 32C64 5 101 1 95 28Q91 16 86 29Q105 74 43 78Z',
    beat:'M39 81L67 50 69 26 76 23 78 46 88 10 95 14 90 51 100 34 99 52 81 72Z',
    wing:'M40 80Q75 60 98 1Q103 29 84 48L99 37Q96 56 74 65L87 63Q78 77 40 80Z',
    flame:'M44 81Q76 58 67 42Q83 45 79 19Q91 28 94 5Q105 34 87 51L99 39Q95 69 44 81Z'
};

function SymbolArt({hero}) {
    const {path,light,color} = moves[hero];
    if (hero===1) return <g strokeLinejoin="round">
        <path d="M2 14Q16 19 16 3L20 2Q27 22 6 21L2 18Z" fill="#ffe64c" stroke="#381933" strokeWidth="1.5"/>
        <path d="M5 16Q17 18 18 7" fill="none" stroke="#fffbbf" strokeWidth="2"/>
        <path d="M15 1H21V5H15Z" fill="#7cff76"/>
    </g>;
    return <g strokeLinejoin="round" strokeLinecap="round">
        <path d={path} fill={color} stroke="#281333" strokeWidth="2.5" paintOrder="stroke"/>
        <path d={light} fill="none" stroke="#432445" strokeWidth="1.45"/>
    </g>;
}

export function HeroBadge({hero}) {
    const label = masteryThemes[hero].rewards[0].name;
    if (hero===0) return <span className="tea-badge" role="img" aria-label={label}/>;
    return <svg className="hero-badge" viewBox="-3 -3 30 30" role="img" aria-label={label}>
        <circle cx="12" cy="12" r="14" fill="#281333" stroke={masteryThemes[hero].accent} strokeWidth="2"/>
        <SymbolArt hero={hero}/>
    </svg>;
}

export function HeroFrame({hero,moving,compact}) {
    const uid = useId().replace(/:/g,'');
    const {accent,trim} = masteryThemes[hero];
    const {color} = moves[hero];
    const shine = moving ? accent : '#fff0ae';
    const metal = 'url(#'+uid+')';
    return <svg className="tea-rim" viewBox="0 0 200 200" aria-hidden="true">
        <defs>
            <linearGradient id={uid} x1="0" y1="0" x2=".3" y2="1">
                {['#fffbea',color,shine,'#543256',color,shine].map((stop,i)=>
                    <stop key={i} offset={i/5} stopColor={stop}/>)}
            </linearGradient>
        </defs>
        <g fill="none" stroke="#1e1131">
            <circle cx="100" cy="100" r="84" strokeWidth="21"/>
            <circle cx="100" cy="100" r="84" stroke={metal} strokeWidth="17"/>
            <circle cx="100" cy="100" r="84" strokeWidth="11"/>
            <circle cx="100" cy="100" r="84" stroke={moving?accent:color} strokeWidth="6"
                strokeDasharray={moving?'34 10':'4 2 14 2'}/>
            {moving && <g className="hero-comet" strokeLinecap="round">
                <circle cx="100" cy="100" r="84" stroke="white" strokeWidth="4" strokeDasharray="18 246"/>
                <circle cx="100" cy="16" r="5" stroke={accent} strokeWidth="2" fill="white"/>
                <circle cx="100" cy="184" r="5" stroke={accent} strokeWidth="2" fill="white"/>
            </g>}
        </g>
        {[-1,1].map(side=><g key={side} transform={'translate(100 100) scale('+side+' 1)'} strokeLinejoin="round">
            <path d={trims[trim]} fill={hero===1?'#1aae70':metal} stroke="#281632" strokeWidth="3"/>
            <path d="M55 73Q79 59 89 28" fill="none" stroke={shine} strokeWidth="4"/>
            {hero===1 && <path d="M68 62L68 49M77 53L92 48M84 39L82 26" stroke="#aaff89" strokeWidth="3"/>}
            {moving && <path d="M24 -78L49 -84 69 -72 60 -70 85 -52 77 -52 95 -19 68 -47 41 -68Z"
                fill={metal} stroke="#281632" strokeWidth="3"/>}
            {!compact && <g transform="translate(46 -70) rotate(22) translate(-11 -11)"><SymbolArt hero={hero}/></g>}
            {moving && <path className="hero-twinkle" fill="white" d="M82 -34L86 -21 95 -18 86 -14 82 0 78 -14 68 -18 78 -21Z"/>}
        </g>)}
        {moving && <path d="M65 6L84 16 100 1 116 16 135 6 124 28Q100 21 76 28Z"
            fill={metal} stroke="#281632" strokeWidth="3"/>}
        {hero===1 && moving ?
            <path d="M103 1A14 14 0 1 0 115 18Q94 22 103 1Z" fill="#fff398" stroke="#3c2454" strokeWidth="2"/> :
            <path d="M100 6L111 16 100 27 89 16Z" fill={shine} stroke="#3c2454" strokeWidth="2"/>}
        <path d="M50 164L81 171 100 164 119 171 150 164 130 187 100 197 70 187Z"
            fill={metal} stroke="#281632" strokeWidth="3"/>
        <circle cx="100" cy="178" r="19" fill="#291b46" stroke={shine} strokeWidth="3"/>
        <g transform="translate(82 160) scale(1.5)"><SymbolArt hero={hero}/></g>
    </svg>;
}

export function HeroEntrance({hero,children}) {
    const {motion,accent} = masteryThemes[hero];
    return <span className={'hero-entry motion-'+motion} style={{'--spark':accent}}>
        <svg className="hero-burst" viewBox="0 0 200 200" aria-hidden="true">
            <ellipse className="hero-ripple" cx="100" cy="157" rx="81" ry="15" fill="none" stroke={accent} strokeWidth="5"/>
            {[-1,1].map(side=><g key={side} transform={'translate(100 100) scale('+side+' 1)'}>
                {hero===2 ? <g className="hero-sword">
                    <path d="M-43 58L54 -65 72 -72 68 -51 -34 62Z" fill="#f6ffff" stroke="#305689" strokeWidth="3"/>
                    <path d="M-37 58L72 -72 68 -51Z" fill="#76c8ff"/>
                    <path d="M-51 33L-17 59M-33 48L-51 70" stroke="#ffca55" strokeWidth="8"/>
                </g> : <path className="hero-trail" d={trims[masteryThemes[hero].trim]}
                    fill={accent} stroke="white" strokeWidth="2"/>}
                {[0,1,2].map(n=><g key={n} className="hero-particle" style={{'--n':n,'--rise':(-35-32*n)+'px'}}>
                    <g transform={'translate('+(80-12*n)+' 57) scale(1.25) translate(-12 -12)'}><SymbolArt hero={hero}/></g>
                </g>)}
            </g>)}
        </svg>
        <span className="hero-arrival">{children}</span>
    </span>;
}
