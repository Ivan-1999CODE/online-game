import React, { useLayoutEffect, useRef } from 'react';
import { Hero } from './DuelHeroes.jsx';
import HeroPortrait from './HeroPortrait.jsx';
import { moves, phase, technique } from '../utils/duel-moves.js';
import { renderTechniques } from './combat-paint.js';

const wave=p=>Math.sin(Math.PI*p);
const curve=p=>4*p*(1-p);

// Displacements are in the painter's 360-unit stage. The camera stays still.
function motion(sign,x,y,angle,opacity=1) {
    return {transform:`translate(${sign*x/3.6}cqw,${y}%) rotate(${angle*sign}deg)`,opacity};
}

function reaction(kind,p,sign) {
    const v=wave(p),r=wave(4*p)*(1-p);
    switch(kind) {
        case 'slip': return motion(sign,-33*v,-19*v,-66*v);
        case 'cross': return motion(sign,-19*v+8*r,-6*v,22*r);
        case 'launch': return motion(sign,-9*v,-54*curve(p),-21*v);
        case 'splat': return motion(sign,0,15*v,10*r);
        case 'frenzy': return motion(sign,15*r,-6*v,18*r);
        case 'tumble': return motion(sign,-32*v,-43*curve(p),-360*p);
        case 'slam': return motion(sign,0,19*wave(p*2)*(1-p),7*r);
        case 'fling': return motion(sign,-18*v,-34*curve(p),-29*v);
        case 'twirl': return motion(sign,11*r,-54*v,360*p);
        case 'charm': return motion(sign,20*v,-19*v,10*wave(2*p));
        case 'squash': return motion(sign,0,18*v,-15*v);
        case 'surf': return motion(sign,-27*v,-34*v,-35*v);
        case 'daze': return motion(sign,9*r,0,26*r);
        case 'float': return motion(sign,5*r,-47*v,13*wave(2*p));
        case 'spin': return motion(sign,-11*v,-16*v,-360*p);
        default: return motion(sign,-16*v,-30*Math.abs(wave(2*p))*(1-p),-12*r);
    }
}

function pose(attack,hurt,side,now,ids) {
    const sign=side?-1:1;
    const impact=now-hurt?.landed;
    if(impact>=0 && impact<402 && !(attack?.at>hurt.landed)) {
        const p=impact/402;
        const kind=phase(hurt.streak);
        const transform=kind===6?reaction(moves[ids[1-side]].reaction,p,sign)
            :motion(sign,-(kind===3?21:12)*wave(p),-wave(p)*(kind===3?13:3),-12*wave(2*p));
        return {...transform,filter:impact<85?'brightness(1.85)':''};
    }
    if(attack?.blocked!=null){
        const p=(now-attack.blocked)/370;
        return p>=1?{}:motion(sign,18*(1-p)-25*wave(p),0,-11*wave(p));
    }
    const p=(now-attack?.at)/630;
    if(!(p>=0 && p<1)) return {};
    const v=wave(p)**2, k=wave(2*p);
    const n=phase(attack.streak);
    if(!n)return motion(sign,39*v-10*k,attack.streak%6===4?-18*v:0,16*k);
    const amp=n===6 ? 1 : n===3 ? .78 : .48;
    const act=(x,y,r,o)=>motion(sign,x*amp,y*amp,r*amp,o);
    switch(moves[ids[side]].stance) {
        case 'skate': return act(138*v,6*v,-34*v);
        case 'vault': return act(94*v,-50*curve(p),24*k);
        case 'charge': return act(140*v-18*k,0,21*v-8*k);
        case 'hop': return act(37*v,-38*Math.abs(wave(2*p)),19*k);
        case 'blink': return act(143*v,-13*v,14*k,1-.85*Math.abs(k));
        case 'spring': return act(23*v-18*k,5*k,-23*k);
        case 'dunk': return act(132*v,-52*curve(p),31*k);
        case 'soar': return act(42*v,-50*wave(p),-12*k);
        case 'dig': return act(129*v,80*Math.abs(k),-17*k,1-Math.abs(k));
        case 'swim': return act(118*v,-22*v,23*k);
        case 'roar': return act(24*v-10*k,-5*v,22*k);
        case 'beat': return act(49*v,-28*Math.abs(k),14*wave(p*4));
        case 'spin': return motion(sign,61*v,-25*v,360*p);
        default: return act(-15*k,-12*v,-26*k);
    }
}

function TechniqueLayer({effects,ids,now,reduced}) {
    const canvas=useRef(null);
    useLayoutEffect(()=>{
        renderTechniques(canvas.current,effects,ids,now,reduced);
    },[effects,ids,now,reduced]);
    return <canvas ref={canvas} width="720" height="320" aria-hidden="true"/>;
}

export default function CombatStage({ ids, scene, state, now, reduced, heroStyle, palette, styles, playEntry=true }) {
    const { effects, hp, streak } = state;
    const last = effects.at(-1);
    const clash = last?.blocked != null;
    const call = last && now-last.at<820 && (clash || phase(last.streak) > 0);
    return <div className="combat-stage" data-scene={scene}>
        <div className="combat-hud">{ids.map((id,side) => <div key={side} className={side?'foe':'ally'}>
            <b><span>{side?'': '你 · '}{moves[id].name}</span> <em>{hp[side]}</em></b>
            <div className="combat-life" role="meter" aria-label={side?'對手血量':'你的血量'} aria-valuenow={hp[side]} aria-valuemin={0} aria-valuemax={100}>
                <i style={{width:hp[side]+'%'}}/>
            </div>
            <small>{streak[side]} 連答</small>
        </div>)}</div>
        <div className="combat-field">
            {ids.map((id,side) => {
                const attack = effects.findLast(a => a.side===side);
                const hurt = effects.findLast(a => a.side!==side && a.landed!=null);
                const style = styles ? now<0 && styles[side] : side===0 && heroStyle;
                const framed = style && style.frame!=='off';
                const tone = styles ? styles[side]?.palette : side===0?palette:null;
                return <div key={side} className={'combat-fighter '+(side?'foe':'ally')}>
                    <div style={reduced ? {} : pose(attack,hurt,side,now,ids)}>
                        <div style={{transform:[0,1,2,5,11,17].includes(id) !== Boolean(side) ? 'scaleX(-1)' : ''}}>
                            <HeroPortrait style={style} size={96} play={!reduced && playEntry}>
                                <Hero id={id} palette={tone} size={framed?64:96} width={framed?64:116}/>
                            </HeroPortrait>
                        </div>
                    </div>
                </div>;
            })}
            {effects.length>0 && <TechniqueLayer {...{effects,ids,now,reduced}}/>}
            {effects.filter(a=>a.landed!=null && now-a.landed<560).map(a=>
                <b className={'combat-hit '+(a.side?'ally':'foe')} key={a.at}>−{a.power}</b>)}
            {call && <strong className="combat-call" style={{color:clash?'#91fbff':moves[ids[last.side]].color}}>
                {clash?'雙方格擋！':(last.side?'對手 · ':'')+technique(ids[last.side],last.streak)}
            </strong>}
        </div>
    </div>;
}
