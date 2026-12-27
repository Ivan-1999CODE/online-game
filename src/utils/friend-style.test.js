import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {friendService} from '../../scripts/friend-rooms.mjs';
import {friendStyle, publicStyle} from './friend-style.js';

const w={hero:1,owned:[0,1],cosmetics:['mint'],palettes:{1:'mint',2:'mint'}};
const style=friendStyle(1,{1:{count:200,frame:'still',entrance:false}},w);

test('only selected owned gear is shared, a borrowed fighter has no badges, title, palette or entry',()=>{
    assert.deepEqual(style,{hero:1,count:200,frame:'still',entrance:false,title:'蕉林探險家',
        level:'傳奇精通',palette:'mint',borrowed:false});
    assert.deepEqual(friendStyle(2,{2:{count:200}},w),{hero:2,count:0,level:'見習',borrowed:true,
        frame:'off',entrance:false,palette:null,title:null});
    assert.equal(friendStyle(1,{1:{count:14}},w).title,null);
    assert.equal(friendStyle(1,{1:{count:15}},w).title,'蕉林探險家');
    assert.equal(friendStyle(1,{1:{count:60}},w).entrance,true);
    assert.equal(friendStyle(1,{1:{count:60}},w).frame,'still');
    assert.equal(friendStyle(1,{1:{count:200,frame:'off'}},w).frame,'off');
});

test('display parser discards private or invalid fields and derives equipment gates from the chosen character',()=>{
    const raw={...style,hero:30,level:'fake',title:'fake',frame:'orbit',entrance:true,palette:'fake',coins:99,history:{},count:3};
    assert.deepEqual(publicStyle(0,raw),{hero:0,count:3,level:'見習',title:null,frame:'off',
        entrance:false,borrowed:false,palette:null});
    for(const count of [-1,'100',0.1,null,Infinity]) assert.equal(publicStyle(0,{...raw,count}).borrowed,true);
    assert.equal(publicStyle(0,{count:75,frame:'orbit'}).frame,'still');
    assert.equal(publicStyle(0,null).borrowed,true);
});

test('room snapshots lock styles at ready, keep orientation after reconnect and never reveal the first word early',()=>{
    const history=[];
    const send=friendService(history);
    const [a,b]=['duoA','duoB'].map((user,i)=>({user,token:randomUUID(),hero:i}));
    const frog=friendStyle(0,{0:{count:200}},w);
    const {code,match}=send({...a,op:'create',style:frog},0);
    const act=(who,op,time,extra={})=>send({...who,code,match,op,...extra},time);
    const joined=act(b,'join',1,{style});
    assert.equal(joined.side,1);
    assert.deepEqual(joined.players.map(p=>p.style),[frog,style]);
    assert.ok(joined.players.every(p=>!p.token && !p.draw && !p.log));
    const off={...frog,entrance:false};
    assert.deepEqual(act(a,'poll',10,{style:off}).players[0].style,off);
    act(a,'ready',20,{ready:true,style:frog});
    assert.deepEqual(act(a,'poll',21,{style:off}).players[0].style,frog);
    const started=act(b,'ready',50,{ready:true,style});
    assert.equal(started.t,-3000);
    assert.equal(started.rematch,false);
    for(const player of [a,b]){
        assert.equal(act(player,'poll',3049).question,null);
        const first=act(player,'poll',3050,{style:off,hero:2});
        assert.equal(first.t,0);
        assert.equal(first.state.start,0);
        assert.ok(first.question.target.word);
        assert.deepEqual(first.players.map(p=>p.style),[frog,style]);
    }
    for(let time=4050;time<=66050;time+=1000) for(const player of [a,b])act(player,'poll',time);
    assert.equal(history.length,1);
    assert.equal(history[0].valid,false);
    assert.equal(JSON.stringify(history).includes('palette'),false);
    const result=act(b,'poll',66051);
    assert.equal(result.phase,'result');
    assert.deepEqual(result.players.map(p=>p.style),[frog,style]);
    act(b,'ready',66052,{match:result.match,ready:true});
    const replay=act(a,'ready',66053,{match:result.match,ready:true});
    assert.equal(replay.rematch,true);
    assert.deepEqual(replay.players.map(p=>p.style),[frog,style]);
    assert.equal(replay.t,-3000);
});
