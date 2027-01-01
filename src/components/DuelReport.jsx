import React from 'react';
import { BookOpen, Coins, ChevronRight } from 'lucide-react';
import { masteryView } from '../utils/hero-mastery.js';
import { heroes } from '../utils/duel-rewards.js';
import { Hero } from './DuelHeroes.jsx';
import HeroPortrait from './HeroPortrait.jsx';

function coinReason(recap) {
    if (!recap) return '即時切磋不發金幣';
    if (recap.idleReason) return '本場與訂正不發獎勵，不消耗首場加成';
    if (recap.zeroCorrect) return '本場與訂正不發金幣，保留首場加成';
    const d = recap.coinDetail;
    if (!d) return '舊戰報僅保留結算總額';
    const parts = [];
    if (d.expired) parts.push('跨日補登，不補發每日金幣');
    else if (d.capped) parts.push('達每日 100 上限'+(d.earned ? '，本場實領 +'+d.earned : ''));
    else {
        const label = recap.arenaScore===300 ? '勝利' : recap.arenaScore===200 ? '平手' : '落敗';
        parts.push(label+' +'+d.base);
        if (d.first) parts.push('首場 +'+d.first);
        if (d.bonus) parts.push('全對 +'+d.bonus);
    }
    if (d.rank) parts.push('升階 +'+d.rank);
    return parts.join(' · ');
}

function MasteryReceipt({result,style,live,current,details}) {
    if (!result) return <small>這份舊戰報沒有精通紀錄</small>;
    const {hero,count,reason,unlocked} = result;
    const view = masteryView({count},hero);
    const portrait = style?.frame && style.frame!=='off' ? style : null;
    const Tag = details ? 'button' : 'div';
    return <Tag className="tea-receipt" onClick={details}>
        <HeroPortrait style={portrait} size={58}>
            <Hero id={hero} palette={style?.palette} size={portrait?39:46} width={48}/>
        </HeroPortrait>
        <div>
            <b className={reason?'rose':'mint'}>{heroes[hero]}精通 {reason?'未增加':'+1'} · 累計 {count} 場</b>
            <small>{reason || (live?'答對至少 5 題，正確率達 50%':'答對至少 5 題，勝負都算')}</small>
            {unlocked && <small className="gold">已解鎖「{unlocked}」</small>}
            {current>count ? <small>圖鑑目前累計 {current} 場</small>
                : !unlocked && <small className="gold">{view.level}{view.next?' · 再 '+view.remaining+' 場解鎖'+view.next.name:' · 獎勵全解鎖'}</small>}
        </div>
        {Tag==='button' && <ChevronRight size={17} aria-label={'查看'+heroes[hero]+'精通'}/>}
    </Tag>;
}

// Render the original receipt even after corrections or a later change of fighter.
export default function DuelReport({recap,log,mastery=recap?.mastery,style=recap?.heroStyle ?? recap?.frogStyle,current,details}) {
    const rows = recap ? recap.rows : log;
    const hits = recap ? recap.correctCount : log.filter(row=>row.correct).length;
    const timeouts = rows.filter(row=>(recap ? row.answer : row.id)==null).length;
    const accuracy = rows.length ? Math.floor(hits*100/rows.length)+'%' : '—';
    return <section className="duel-report" aria-label="本場戰報">
        <div className="report-row">
            <BookOpen size={19}/>
            <div><span>學習成績</span><small>答對 {hits} / {rows.length} 題 · 答錯 {rows.length-hits-timeouts} · 逾時 {timeouts}</small>
                {!!recap?.corrected.length && <small className="mint">已訂正 {recap.corrected.length} 題 · 原成績保留</small>}
            </div>
            <b className="mint">{accuracy}</b>
        </div>
        <div className="report-row">
            <Coins size={20}/>
            <div><span className="gold">金幣 +{recap?.coins ?? 0}</span>
                <small>{coinReason(recap)}</small>
                {recap?.reviewCoins != null && <small>{recap.reviewCoins
                    ? '訂正另得 +'+recap.reviewCoins+' 金幣' : '訂正獎勵已領取或已達每日上限'}</small>}
            </div>
            {recap?.tickets>0 && <b className="rose">抽獎券 +{recap.tickets}</b>}
        </div>
        <MasteryReceipt {...{result:mastery,style,live:!recap || recap.live,current,details}}/>
    </section>;
}
