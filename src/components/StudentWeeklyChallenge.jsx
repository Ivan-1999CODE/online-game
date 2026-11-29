import React, { useEffect, useState } from 'react';
import { CalendarDays, Trophy } from 'lucide-react';
import { arenaDateKey, arenaWeekRange } from '../utils/arena-scoring.js';
import { arenaNow } from '../utils/arena-session-service.js';
import { getArenaTier, normalizeArenaTierProgress } from '../utils/arena-tiers.js';
import { getStudentOnlineDays } from '../utils/student-online-days.js';
import { getStudentWeeklyChallenge } from '../utils/student-weekly-challenge.js';

const weekdays = ['一', '二', '三', '四', '五', '六', '日'];
const shortDate = dateKey => dateKey.slice(5).replace('-', '/');
const points = new Intl.NumberFormat('zh-TW');

export default function StudentWeeklyChallenge({ student }) {
    const [today, setToday] = useState(() => arenaDateKey(arenaNow()));
    useEffect(() => {
        const updateDay = () => setToday(arenaDateKey(arenaNow()));
        const timer = window.setInterval(updateDay, 60_000);
        document.addEventListener('visibilitychange', updateDay);
        return () => {
            window.clearInterval(timer);
            document.removeEventListener('visibilitychange', updateDay);
        };
    }, []);

    const nowMs = arenaNow();
    const range = arenaWeekRange(nowMs);
    const tier = getArenaTier(normalizeArenaTierProgress(student.arenaTierProgress).currentTier);
    const weekly = getStudentWeeklyChallenge(student, range);
    const online = getStudentOnlineDays(student, range, nowMs);

    return (
        <div className="space-y-2 p-2 pb-6 text-slate-800">
            <section aria-label="本週排位與積分" className="rounded-xl bg-indigo-950 p-4 text-white">
                <div className="flex items-center justify-between gap-2 text-xs">
                    <h4 className="flex items-center gap-1.5 font-bold text-indigo-100">
                        <Trophy className="h-4 w-4 text-amber-300" aria-hidden="true" />目前排位
                    </h4>
                    <span className="flex items-center gap-1 whitespace-nowrap text-indigo-100">
                        <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                        {shortDate(weekly.days[0].date)} – {shortDate(weekly.days[6].date)}
                    </span>
                </div>
                <div className="mt-3 flex items-end justify-between gap-2">
                    <p className="text-2xl font-black">{tier.shortLabel}</p>
                    <div className="text-right">
                        <p className="text-xs text-indigo-100">本週競技積分</p>
                        <p className="text-xl font-black tabular-nums">{points.format(weekly.score)} <span className="text-xs">分</span></p>
                    </div>
                </div>
            </section>

            <div className="grid grid-cols-2 gap-2">
                <section className="rounded-xl border border-slate-200 bg-white p-3">
                    <h4 className="text-xs font-bold text-slate-600">已採計練習</h4>
                    <p className="mt-1 font-bold">
                        <strong className="text-2xl font-black text-indigo-700">{weekly.countedSessions}</strong>
                        <span className="text-sm text-slate-600"> / 25 次</span>
                    </p>
                    <p className="mt-1 text-xs text-slate-600">實際練習 {weekly.practiceSessions} 次</p>
                </section>
                <section className="rounded-xl border border-slate-200 bg-white p-3">
                    <h4 className="text-xs font-bold text-slate-600">本週上線</h4>
                    <p className="mt-1 font-bold">
                        {online.isPartial && online.count > 0 && <span className="mr-1 text-xs text-slate-600">至少</span>}
                        <strong className="text-2xl font-black text-teal-700">{online.isPartial && !online.count ? '—' : online.count}</strong>
                        <span className="text-sm text-slate-600"> / 7 天</span>
                    </p>
                    <p className="mt-1 text-xs text-slate-600">{online.isPartial ? '早期上線紀錄不完整' : '同一天上線算 1 天'}</p>
                </section>
            </div>

            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="border-b border-slate-200 px-3 py-2.5">
                    <h4 className="text-sm font-black">每日明細</h4>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">通關後，每天取最高 5 次，再取全週最高 25 次計分。</p>
                </div>
                {online.count === 0 ? (
                    <p className="px-3 py-4 text-sm text-slate-600">本週尚無上線紀錄</p>
                ) : (
                    <table className="w-full text-right text-xs tabular-nums">
                        <caption className="sr-only">本週上線日的練習次數、採計次數與積分</caption>
                        <thead className="bg-slate-50 text-slate-600">
                            <tr>
                                <th scope="col" className="py-2 pl-3 text-left">上線日期</th>
                                <th scope="col" className="px-1">練習</th>
                                <th scope="col" className="px-1">採計</th>
                                <th scope="col" className="pr-3">積分</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {weekly.days.map((day, index) => online.dateKeys.includes(day.date) && (
                                <tr key={day.date} className={day.date === today ? 'bg-indigo-50' : ''}>
                                    <th scope="row" className="whitespace-nowrap py-2 pl-3 text-left font-normal">
                                        <time dateTime={day.date}>{shortDate(day.date)} <span className="text-slate-600">週{weekdays[index]}</span></time>
                                    </th>
                                    <td className="px-1">{day.practiceSessions} 次</td>
                                    <td className="px-1">{day.countedSessions} 次</td>
                                    <td className="pr-3 font-bold">{points.format(day.score)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </section>
        </div>
    );
}
