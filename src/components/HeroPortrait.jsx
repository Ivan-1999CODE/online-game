import React, { useId } from 'react';
import './frog-mastery.css';
import { HeroFrame, HeroEntrance } from './MasteryArt.jsx';
import { masteryThemes } from '../utils/mastery-themes.js';
import { moves } from '../utils/duel-moves.js';

// Keep the face free inside the ring. Both designs retain their silhouettes
// without motion, even at the small size used by the receipt.
function PearlFrame({moving, compact}) {
    const id = useId().replace(/:/g,'');
    const paint = suffix => 'url(#' + id + suffix + ')';
    const gold = paint('gold');
    const pearl = (x,y,r) => <use key={x+':'+y} href={'#'+id+'orb'}
        transform={'translate('+x+' '+y+') scale('+r/10+')'}/>;
    return <svg className="tea-rim" viewBox="0 0 200 200" aria-hidden="true">
        <defs>
            <linearGradient id={id+'gold'} x2="0" y2="1">
                {['#fff7bc','#ffa642','#fff3a9','#b9551c','#ffcb64'].map((color,i)=>
                    <stop key={i} offset={i/4} stopColor={color}/>)}
            </linearGradient>
            <linearGradient id={id+'ice'} x1="0" y1="0" x2=".65" y2="1">
                {['#ffffff','#49fff5','#4983ee','#c489ff','#5cfff0'].map((color,i)=>
                    <stop key={i} offset={i/4} stopColor={color}/>)}
            </linearGradient>
            <radialGradient id={id+'pearl'} cx=".36" cy=".22" r=".82">
                <stop stopColor={moving?'#bafaff':'#e6a476'}/>
                <stop offset=".32" stopColor={moving?'#325bbb':'#6e2b35'}/>
                <stop offset=".78" stopColor={moving?'#180d4d':'#210e21'}/>
                <stop offset="1" stopColor={moving?'#7864eb':'#973f28'}/>
            </radialGradient>
            <g id={id+'orb'}>
                <circle r="10" fill={paint('pearl')} stroke={moving?'#bffff8':'#ffe5a6'} strokeWidth="1.65"/>
                <ellipse cx="-2" cy="-5" rx="3.7" ry="2.4" fill="#fffcec" transform="rotate(-27)"/>
                <path d="M3 7Q7 5 7 2" stroke={moving?'#7afff8':'#f88c5d'} strokeWidth="1.4" fill="none"/>
            </g>
        </defs>
        <g fill="none">
            <circle cx="100" cy="100" r="84" stroke={moving?'#130d46':'#321326'} strokeWidth="21"/>
            <circle cx="100" cy="100" r="84" stroke={gold} strokeWidth="17"/>
            <circle cx="100" cy="100" r="84" stroke={moving?'#29226f':'#8b361e'} strokeWidth="11"/>
            <circle cx="100" cy="100" r="84" stroke={moving?paint('ice'):'#f69a37'} strokeWidth="6"/>
            {!compact && <circle cx="100" cy="100" r="74" stroke={moving?'#88ffff':'#fff3b1'} strokeWidth="2"/>}
        </g>
        {moving ? <>
            <g className="tea-orbit">
                {[0,120,240].map(angle=><g key={angle} transform={'rotate('+angle+' 100 100)'}>
                    <path d="M16 100A84 84 0 0 1 92 16Q39 29 16 100Z" fill="#fffef7"/>
                    <circle cx="94" cy="16" r="5" fill="white" stroke="#75ffff" strokeWidth="2"/>
                </g>)}
            </g>
            {[-1,1].map(sign=><g key={sign} transform={'translate(100 100) scale('+sign+' 1)'}>
                <path d="M48 74Q79 49 78 23L98 0 94 34 87 43 96 38Q82 68 48 74Z"
                    fill={paint('ice')} stroke="#261553" strokeWidth="3" strokeLinejoin="round"/>
                <path d="M48 74Q79 60 92 21M61 70L83 61" fill="none" stroke={gold} strokeWidth="4"/>
                {pearl(71,-45,10)}
                {pearl(58,61,11)}
            </g>)}
            <path d="M67 6L87 15 100 1 113 15 133 6 122 29Q100 22 78 29Z"
                fill={gold} stroke="#522151" strokeWidth="2" strokeLinejoin="round"/>
            <path d="M100 4L110 16 100 27 90 16Z" fill="#50fff4" stroke="#124774" strokeWidth="2"/>
            <path d="M100 6L100 16 92 16Z" fill="white"/>
            <path d="M69 176L100 181 131 176 100 199Z" fill={gold} stroke="#45224e" strokeWidth="2"/>
            {pearl(100,184,12)}
            <g className="tea-glint" fill="white">
                <path d="M23 47L27 62 39 66 27 70 23 85 19 70 7 66 19 62Z"/>
                <path d="M181 91L185 102 195 105 185 108 181 120 177 108 166 105 177 102Z"/>
            </g>
        </> : <>
            {/* Striped straw, caramel edge and a cluster of brown sugar pearls. */}
            <g transform="rotate(-31 48 37)">
                <rect x="40" y="1" width="16" height="42" rx="3" fill="#fff6c8" stroke="#722b28" strokeWidth="3"/>
                <path d="M42 11L54 5M42 25L54 19M42 39L54 33" stroke="#ea6a36" strokeWidth="6"/>
            </g>
            <path d="M32 50Q55 10 99 10Q146 10 169 50Q156 39 149 48Q141 53 141 39Q141 30 126 33Q98 22 77 32Q66 32 66 46Q60 58 55 45Q53 35 32 50Z"
                fill={gold} stroke="#743320" strokeWidth="2"/>
            <path d="M51 33Q78 11 110 15M126 18L137 23" stroke="#fff7d0" strokeWidth="4" strokeLinecap="round" fill="none"/>
            {pearl(18,87,11)}{pearl(182,87,11)}
            {pearl(44,161,10)}{pearl(156,161,10)}
            {pearl(69,177,13)}{pearl(131,177,13)}{pearl(100,182,16)}
            {!compact && <g fill="#fff2b8">
                <path d="M27 111L30 121 40 124 30 127 27 137 24 127 14 124 24 121Z"/>
                <path d="M174 47L177 56 185 59 177 62 174 71 171 62 163 59 171 56Z"/>
            </g>}
        </>}
    </svg>;
}

// The sprite always returns to its normal pose before the countdown ends.
export function TeaEntrance({play, children}) {
    if (!play) return children;
    return <span className="tea-entry">
        <span className="tea-bounce">{children}</span>
        <i className="tea-step"/><i className="tea-wave"/>
        {[-1,1].map(side=>[[104,24],[84,43],[63,56],[95,13],[50,32]].map(([x,y],i)=>
            <i key={side+':'+i} className={'tea-drop'+(i===1 || i===3?' tea-boba':'')}
                style={{'--dx':side*x+'%', '--dy':-y+'%', '--lag':i*12+'ms'}}/>))}
    </span>;
}

export default function HeroPortrait({style, size, play=false, children}) {
    if (!style) return children;
    const frame = style.frame === 'still' || style.frame === 'orbit';
    const hero = style.hero ?? 0;
    const Frame = hero===0 ? PearlFrame : HeroFrame;
    const Entrance = hero===0 ? TeaEntrance : HeroEntrance;
    return <span data-hero={hero} className={'tea-portrait'+(hero?' hero-themed':'')+(frame?' framed tea-'+style.frame+'-frame':'')}
        style={{'--diameter':size+'px','--hue':moves[hero].color,'--glow':masteryThemes[hero].accent}}>
        {frame && <Frame hero={hero} moving={style.frame==='orbit'} compact={size<72}/>}
        {play && style.entrance ? <Entrance hero={hero} play>{children}</Entrance> : children}
    </span>;
}
