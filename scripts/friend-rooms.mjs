import { randomInt, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { arenaDateKey, getArenaRoundScore } from '../src/utils/arena-scoring.js';
import { createDeck, createFight, answer, land, ROUND, GUARD, LIMIT, GOOD, MISS } from '../src/utils/duel-combat.js';
import { profiles } from '../src/utils/friend-profiles.js';
import { moves } from '../src/utils/duel-moves.js';
import { publicStyle } from '../src/utils/friend-style.js';
import { hasTimeoutStreak } from '../src/utils/duel-scoring.js';

const pool = JSON.parse(readFileSync('data.json','utf8')).map(({word,chinese,category},i) =>
    ({target:{id:'local-'+i,word,chinese,source:'main'},category})).filter(r=>/^1/.test(r.category)).slice(0,30);
const order = (list,side) => side ? [list[1],list[0]] : list;
const offset = (a,side) => ({...a,side:a.side ^ side});
const active = player => player.log.filter(row=>row.id!=null).length;
const GRACE = 10000;

export function allowance(history, users, now) {
    const day = arenaDateKey(now);
    const today=history.filter(r=>r.day===day && r.valid);
    const repeat=users.length===2 && today.some(r=>users.every(id=>r.users.includes(id)));
    return users.map(id=>{
        const used=today.filter(r=>r.users.includes(id) && r.entries[id].points>0).length;
        return {used, reason:repeat?'今天已和這位好友計分':used>=2?'今日 2 場已用完':''};
    });
}

export function settle(room, history, now) {
    const prior=history.find(r=>r.id===room.match);
    if (prior) return prior;
    const {players, state:s}=room;
    const users=players.map(p=>p.user);
    const limits=allowance(history,users,now);
    const invalid=players.some(p=>hasTimeoutStreak(p.log))?'有玩家連續 3 題逾時，雙方不計分':
        players.some(p=>active(p)<5)?'雙方都要主動作答至少 5 題':
        s.hits.includes(0)?'雙方都要至少答對 1 題':'';
    const entries={};
    players.forEach((p,i)=>{
        const reason=invalid || limits[i].reason;
        const attempt={id:room.match,timestamp:new Date(now).toISOString(),mode:'duel',friend:true,scoringVersion:2,
            completed:true,arenaEligible:!reason,plannedQuestions:p.log.length,totalQuestions:p.log.length,
            score:s.hp[i],rivalScore:s.hp[1-i],correctCount:s.hits[i],rivalCorrect:s.hits[1-i]};
        const points=getArenaRoundScore(attempt);
        entries[p.user]={points,reason,attempt:{...attempt,arenaScore:points},
            misses:p.log.filter(row=>!row.correct).map(row=>row.target)};
    });
    return {id:room.match,day:arenaDateKey(now),users,valid:!invalid,entries};
}

function start(room,now) {
    room.rematch=room.phase==='result';
    room.match=randomUUID();
    room.phase='play';
    room.start=now+3000;
    room.state=createFight([]);
    for (const p of room.players) {
        const draw=createDeck(pool);
        Object.assign(p,{draw,question:draw(),since:0,lock:null,log:[],ready:false,confirmed:false});
    }
    const [a,b]=room.players;
    if(a.question.target.id===b.question.target.id) b.question=b.draw();
}

function record(room,side,at,id) {
    const p=room.players[side];
    const correct=id===p.question.target.id;
    answer(room.state,side,at,correct);
    p.lock={...p.question,id,at,correct,until:at+(correct?GOOD:MISS),
        attack:correct?room.state.effects.at(-1):null};
    p.log.push(p.lock);
}

// All inputs use the host clock. Resolve unanswered questions and strikes
// chronologically before accepting the next input, including late polls.
function advanceRoom(room,now) {
    const t=now-room.start, s=room.state;
    if(t<0 || s.ended!=null) return;
    while(true){
        const due=room.players.map(p=>p.lock?.until??p.since+LIMIT);
        const strike=s.pending?s.pending.at+GUARD:Infinity;
        const next=Math.min(...due.map(v=>v<ROUND?v:Infinity),strike);
        if(next>t) break;
        if(next===strike) {
            if(next===t && t<ROUND) break;
            land(s,next);
            if(s.ended!=null) return;
        } else {
            const i=due.indexOf(next),p=room.players[i];
            if(!p.lock) record(room,i,next,null);
            else Object.assign(p,{lock:null,since:next,question:p.draw()});
        }
    }
    s.effects=s.effects.filter(a=>t-a.at<1250);
    if(t>=ROUND && !s.pending) s.ended=ROUND;
}

export function friendService(history=[],save=()=>{}) {
    const rooms=new Map();
    function close(room,reason) {
        room.phase='closed';
        room.reason=reason;
    }
    function sweep(now) {
        for(const [code,r] of rooms) {
            if(r.phase!=='closed' && r.players.some(p=>now-p.seen>(r.phase==='play'?GRACE:60000)))
                close(r,r.phase==='play'?'連線中斷超過 10 秒，本場不計分。':'房間已關閉。');
            if(r.players.every(p=>now-p.seen>120000)) rooms.delete(code);
        }
    }
    function snapshot(r,i,now) {
        const me=r.players[i], them=r.players[1-i];
        const limits=allowance(history,r.players.map(p=>p.user),now);
        const base={code:r.code,phase:r.phase,reason:r.reason,match:r.match,scene:r.scene,
            rematch:!!r.rematch,
            players:r.players.map((p,k)=>({user:p.user,hero:p.hero,style:p.style,ready:p.ready,...limits[k]})),
            side:i,seq:++r.seq};
        if(r.phase==='closed'||r.phase==='lobby') return base;
        const s=r.state,t=now-r.start;
        const state={hp:order(s.hp,i),hits:order(s.hits,i),best:order(s.best,i),streak:order(s.streak,i),
            blocks:s.blocks,ended:s.ended,effects:s.effects.map(a=>offset(a,i)),start:me.since,
            cursor:them.log.length,lock:me.lock, count:me.log.length,active:active(me)};
        if(r.phase==='result') {
            state.log=me.log;
            base.entry=r.result.entries[me.user];
        }
        // No target ID, translations mapped to the prompt, or opponent answers
        // are exposed before this player's own answer has been locked.
        const q=me.question;
        const question=t<0?null:me.lock??{target:{word:q.target.word},
            options:q.options.map(({id,chinese})=>({id,chinese}))};
        return {...base,t,question,state,lag:now-them.seen>2400};
    }
    return function handle(body,now=Date.now()) {
        const {op,code,user,token,hero}=body;
        if(typeof user!=='string'||!Object.hasOwn(profiles,user)) throw Error('無效的試玩身分');
        if(op==='history') return {entries:history.map(r=>r.entries[user]).filter(Boolean),
            quota:allowance(history,[user],now)[0]};
        if(typeof token!=='string'||token.length!==36) throw Error('請重新開啟試玩頁面');
        sweep(now);
        let room=rooms.get(code);
        const entering=op==='create'||op==='join';
        if(entering) {
            if(!Number.isInteger(hero)||!moves[hero]) throw Error('請先選擇角色');
            const occupied=[...rooms.values()].find(r=>r.phase!=='closed'&&r.players.some(p=>p.user===user));
            if(occupied) {
                const side=occupied.players.findIndex(p=>p.user===user);
                if(occupied.players[side].token===token && (op==='create'||code===occupied.code))
                    return snapshot(occupied,side,now);
                throw Error('此玩家已在房內。請使用另一位玩家，或先離開舊房間。');
            }
            if(op==='create') {
                let key;
                do key=String(randomInt(100000,1000000)); while(rooms.has(key));
                room={code:key,phase:'lobby',players:[],seq:0,match:randomUUID(),
                    scene:['castle','coast','peaks'].includes(body.scene)?body.scene:'coast'};
                rooms.set(key,room);
            }
            if(room && (room.phase!=='lobby'||room.players.length===2)) throw Error('房間已滿或已結束');
            room?.players.push({token,user,hero,style:publicStyle(hero,body.style),seen:now,ready:false});
        }
        const side=room?.players.findIndex(p=>p.token===token && p.user===user);
        if(side==null||side<0) throw Error('找不到房間，請確認房號後重試。');
        const me=room.players[side];
        me.seen=now;
        if(room.phase==='closed') {
            if(room.result?.id===room.match && op==='poll')
                return {...snapshot({...room,phase:'result'},side,now),departed:true};
            return snapshot(room,side,now);
        }
        const current=body.match===room.match;
        // Freeze both displays at ready. Rejoining or refreshing mid-fight
        // cannot replace the selected hero or the report with a new loadout.
        if(current && room.phase==='lobby' && !me.ready && (op==='poll'||op==='ready')
            && body.style?.hero===me.hero) me.style=publicStyle(me.hero,body.style);
        if(op==='leave' && current) {
            close(room,room.phase==='play'?'有人中途離開，這場不計分。':'對方已離開房間。');
        }
        if((room.phase==='lobby'||room.phase==='result') && current && op==='ready' && room.players.length===2) {
            me.ready=body.ready===true;
            if(room.players.every(p=>p.ready && now-p.seen<GRACE)) start(room,now);
        }
        if(room.phase==='play') {
            const t=now-room.start;
            advanceRoom(room,now);
            if(t>=0 && t<ROUND && room.state.ended==null && op==='answer' && current &&
                !me.lock && body.since===me.since && me.question.options.some(o=>o.id===body.id))
                record(room,side,t,body.id);
            if(room.state.ended!=null) {
                // A vanished peer cannot receive points just because the timer ran out.
                me.confirmed=true;
                if(room.players.every(p=>p.confirmed) && t>=Math.max(room.state.ended+850,...room.players.map(p=>p.lock?.until??0))) {
                    const result=settle(room,history,room.start+room.state.ended);
                    if(!history.includes(result)) {
                        save([...history,result]);
                        history.push(result);
                    }
                    room.result=result;
                    room.phase='result';
                }
            }
        }
        return snapshot(room,side,now);
    };
}
