import React from 'react';
import { promotionRequirements, arenaDateKey } from '../utils/arena-scoring';

export default function ArenaScoreSummary({ stats, tier, nowMs, rank }) {
    const today = stats.daily.find(day => day.date === arenaDateKey(nowMs));
    const requirements = promotionRequirements(stats.scoringVersion);
    const requirement = requirements[tier] || requirements.unranked;
    const split = Boolean(stats.duel);
    const minimum = today?.selected.length === 5 ? today.selected[4].arenaScore : null;
    const countedByDate = new Map(stats.selectedDays.map(day => [day.date, day]));
    const weekly25 = stats.scoringVersion >= 3;
    return <section className="border-2 border-cyan-700 bg-slate-950/70 p-3 space-y-3 font-retro text-sm" aria-label="競技積分明細">
        <div>
            <p className="text-cyan-200">本週排行榜積分</p>
            <p className="text-white mt-1"><strong className="text-2xl">{stats.score.toLocaleString()}</strong> <span className="text-gray-400">／{split ? "57,500" : "50,000"} 分</span></p>
            {split && <>
                {['solo', 'duel'].map(key => <p className="text-gray-200 mt-1" key={key}>
                    {key === 'solo' ? '單人挑戰' : '即時對戰'}　{stats[key].count}／25 場 · {stats[key].score.toLocaleString()} 分
                </p>)}
                <p className="text-cyan-200">採計對戰 {stats.duel.wins} 勝 {stats.duel.draws} 平 {stats.duel.losses} 負</p>
            </>}
            {!split && weekly25 && <p className="text-gray-300 mt-1">已計入 {stats.countedSessions}／25 場</p>}
        </div>
        <div className="text-gray-300">
            <p>今天 {Number(today?.score || 0).toLocaleString()} 分 · {split ? <>單人 {today?.selected.filter(a => a.mode !== "duel").length || 0}/5 · 對戰 {today?.selected.filter(a => a.mode === "duel").length || 0}/5</> : <>已計入 {today?.selected.length || 0}／5 場</>}</p>
            {!split && minimum !== null && <p className="text-cyan-300 mt-1">{minimum === 2000 ? '今天已滿分！' : `下一場超過 ${minimum.toLocaleString()} 分，今天就能加分。`}</p>}
        </div>
        <div className="border-t border-cyan-800 pt-2 text-amber-200">
            {tier === 'warlord' ? <p>你已到最高排位「戰神」！</p> : tier === 'unranked' ? <>
                <p>{split ? "單人通關或完成 1 場有效對戰" : "通關 1 場"}，週結算後拿木牌。</p>
                <p className="mt-1">{stats.activeDays >= 1 ? '✓ 已完成，等待週結算' : '還差 1 場'}</p>
            </> : <>
                <p className="font-bold">升階條件（需保有活躍資格）</p>
                <ul className="mt-2 space-y-1" aria-label="升階進度">
                    <li>{rank >= 1 && rank <= 2 ? '✓' : '○'} 排名前 2 名 · 目前第 {rank || '—'} 名</li>
                    <li>{stats.score >= requirement.score ? '✓' : '○'} 積分 {stats.score.toLocaleString()}／{requirement.score.toLocaleString()}</li>
                    <li>{stats.activeDays >= requirement.days ? '✓' : '○'} 有效天數 {stats.activeDays}／{requirement.days} 天</li>
                </ul>
                <p className="text-gray-400 mt-2">以週結算時的成績為準。</p>
            </>}
        </div>
        <details className="border-t border-cyan-800 pt-2 text-gray-300">
            <summary className="cursor-pointer text-cyan-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300">查看計分方式與每日成績</summary>
            <div className="mt-3 space-y-3">
                <ul className="list-disc pl-5 space-y-2">
                    {split ? <>
                        <li>兩種模式各取每日最高 5 場、每週最高 25 場。高分可替換低分。</li>
                        <li>單人通關依 20 題等值換算，最多 50,000 分。對戰勝 300、平 200、負 100，最多 7,500 分。</li>
                        <li>排位、休閒賽須完賽、答對至少 1 題，且未連續 3 題逾時，才計入週榜。</li>
                        <li>單人通關或完成有效對戰都算有效日，同日只算一次，不受採計名額影響。對戰會自動儲存。</li>
                    </> : <><li>通關才加分。每天取最高的 5 場，每天最多 10,000 分。</li>
                    <li>{weekly25 ? '整週取最高的 25 場，最多 50,000 分。週一到週日都能累積，滿 25 場後可以用更高分換掉低分。' : '整週取積分最高的 5 天，最多 50,000 分。'}</li>
                    <li>10 題的分數乘以 2，20 題用原分數。每場最多 2,000 分。</li>
                    <li>一天通關 1 場，就算通關 1 天。當天的分數有沒有計入，都算天數。</li>
                    <li>結算畫面按 CONTINUE 或 RETRY 才會儲存成績，請在本週結束前按下。</li></>}
                    <li>連續 7 天沒登入，會降一階，最低降到木牌。人數不足時，會加入系統陪練。</li>
                </ul>
                <p>這週練習 {stats.practiceSessions} 場，{split ? '有效' : '成功通關'} {stats.sessions} 場。</p>
                {today?.selected.length > 0 && <div>
                    <p className="text-cyan-200 mb-2">今天計入的成績</p>
                    <div className="flex flex-wrap gap-2" aria-label="今日採計">
                        {today.selected.map(attempt => <span className="px-2 py-1 bg-cyan-950 border border-cyan-700" key={attempt.id}>{split && (attempt.mode === "duel" ? "對戰 " : "單人 ")}{attempt.arenaScore.toLocaleString()} 分</span>)}
                    </div>
                </div>}
                <div className="space-y-1" aria-label="本週採計日">
                    {[...stats.daily].sort((a, b) => a.date.localeCompare(b.date)).map(day => {
                        const counted = countedByDate.get(day.date);
                        return <div className="flex justify-between gap-2" key={day.date}>
                            <span>{day.date.slice(5)} · {weekly25 ? `計入 ${counted?.selected.length || 0} 場`
                                : counted ? '已計入' : '未進前 5 天'}</span>
                            <span className="shrink-0">{Number(weekly25 ? counted?.score || 0 : day.score).toLocaleString()} 分</span>
                        </div>;
                    })}
                </div>
            </div>
        </details>
    </section>;
}
