// Hand-drawn effects in a 360 × 160 arena. The attacker's feet are at (76,144).
// Use match time, including on the other player's screen. No animation timers.
import { GUARD } from '../utils/duel-combat.js';
import { moves, phase } from '../utils/duel-moves.js';

const pi = Math.PI, tau = pi*2;
const {sin,cos,abs}=Math;
const unit=v=>Math.min(1,Math.max(0,v));
const paths=new Map();
function shape(d) {
    if (!paths.has(d)) paths.set(d,new Path2D(d));
    return paths.get(d);
}

function paint(ctx,a,id,now) {
    const spec=moves[id], c=spec.color, ink='#200e32', white='#fffcec', gold='#ffd346';
    const age=now-a.at, p=unit(age/GUARD), h=unit((age-GUARD)/490);
    const tier=phase(a.streak), quick=tier===2, skill=tier===3, ult=tier===6;
    const x=93+187*p, y=97, arc=sin(pi*p), bounce=sin(pi*h);
    const T=p+h, hit=a.landed!=null;
    const many=(n,f)=>{for(let i=0;i<n;i++) f(i,i*tau/n);};
    function local(x,y,r,s,f) {
        ctx.save();ctx.translate(x,y);ctx.rotate(r);ctx.scale(s,s);f();ctx.restore();
    }
    function path(d,fill,stroke=ink,w=2) {
        const obj=typeof d==='string'?shape(d):d;
        if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=w;ctx.stroke(obj);}
        if(fill){ctx.fillStyle=fill;ctx.fill(obj);}
    }
    function line(color,w,...points) {
        ctx.beginPath();ctx.moveTo(points[0],points[1]);
        for(let i=2;i<points.length;i+=2)ctx.lineTo(points[i],points[i+1]);
        ctx.lineWidth=w;ctx.strokeStyle=color;ctx.stroke();
    }
    function oval(x,y,r,ry,fill,stroke=ink,w=2) {
        const o=new Path2D();
        o.ellipse(x,y,abs(r),abs(ry),0,0,tau);path(o,fill,stroke,w);
    }
    function light(x,y,r,color=c) {
        const g=ctx.createRadialGradient(x,y,0,x,y,r);
        g.addColorStop(0,color);g.addColorStop(1,color+'00');
        ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
    }
    function icon(x,y,s=1,r=0,color=c) {
        local(x,y,r,s,()=>{
            ctx.translate(-12,-12);
            path(spec.path,color,ink,2.6);path(spec.light,null,white,1.65);
        });
    }
    function star(x,y,r,color=c,angle=0) {
        local(x,y,angle,r/10,()=>path('M0 -11L3 -3 10 0 3 3 0 11 -3 3 -10 0 -3 -3Z',white,color,3));
    }
    function swipe(x,y,r,s,color=c) {
        local(x,y,r,s,()=>{
            path('M-55 13Q-6 -40 55 8Q-16 -15 -55 13Z',color,'#ffffffbb',1.5);
            path('M-42 5Q0 -25 47 3Q-1 -19 -42 5',white,null);
        });
    }
    function beam(x1,y1,x2,y2,w,color=c) {
        line(color,w,x1,y1,x2,y2);
        line(white,w*.38,x1,y1,x2,y2);
    }
    function scatter(n,r,color=c,ox=280,oy=y) {
        many(n,(i,t)=>{
            const dx=cos(t)*r*(.76+.12*(i%3)),dy=sin(t)*r*.65;
            line(i%3?color:white,2+i%3,ox+dx*.7,oy+dy*.7,ox+dx,oy+dy);
        });
    }
    function wave(x,y,r,s,color=c) {
        local(x,y,r,s,()=>{
            path('M-74 33Q-26 22 -20 -13Q-10 -51 26 -36Q48 -27 38 -5Q26 -27 17 -10Q7 16 47 30Z',color,'#133465',4);
            path('M-21 -4Q-8 -57 28 -34Q47 -27 38 -4Q32 -19 24 -15Q24 -25 13 -21L10 -30Q-7 -29 -21 -4',white,null);
            path('M-39 27Q-9 10 -8 -12M-16 29Q-1 22 3 10',null,white,3);
        });
    }
    function fire(x,y,s,r=0) {
        local(x,y,r,s,()=>{
            path('M-10 14Q-25 5 -14 -12L-9 -4Q1 -16 -6 -30Q18 -19 11 -6L16 -13Q25 14 0 17Z','#ff4d23','#ffc830',3);
            path('M0 14Q-10 11 -4 -4L1 1 5 -12Q15 9 0 14',gold,white,2);
        });
    }
    function pearl(x,y,s,color) {
        oval(x,y,s,s,color||'#4c2250','#ffdf94',2);
        oval(x-s*.3,y-s*.4,s*.28,s*.2,white,null);
    }
    function crest(x,y,s=1) {
        local(x,y,0,s,()=>{
            path('M-19 -16L-8 -7 0 -20 8 -7 19 -16 15 7H-15Z',gold,ink,4);
            line('#e17a19',4,-14,2,14,2);star(0,-5,5,'#ff5aa5');
        });
    }
    const warm=unit(p*1.4), retreat=1-h;
    ctx.lineCap='round';ctx.lineJoin='round';
    if(a.blocked!=null) {
        const dt=unit((now-a.blocked)/380);
        ctx.globalAlpha=1-dt**2;
        beam(82,96,180,96,15,c);
        icon(166-73*dt,96-35*sin(pi*dt),1.45,dt*6);
        if(!a.side) {
            oval(180,96,18+dt*56,18+dt*56,null,'#5dffff',4);
            scatter(14,18+dt*93,'#8dffff',180,96);
            star(180,96,28* (1-dt),'#adffff',dt);
        }
        return;
    }
    if(!tier) {
        if(age<GUARD) {
            const lift=a.streak%6===4?-28:18;
            const yy=y+lift*arc;
            line(c,5,x-27,yy+6,x,yy);icon(x,yy,1,p*(id%2?-2:2));
        } else if(hit && h<.64) {
            ctx.globalAlpha=1-h/.64;
            scatter(8,17+85*h);
            star(280,y,19*(1-h),c);
        }
        return;
    }
    if(ult) {
        ctx.fillStyle='rgba(12,6,35,'+(.42*warm*retreat)+')';
        ctx.fillRect(0,0,360,160);
        ctx.globalAlpha=.3*warm*retreat;
        light(280,y,95);
        ctx.globalAlpha=1;
    }
    ctx.globalAlpha=1-unit((h-(quick ? .25 : .54))/(quick ? .49 : .46));
    const size=quick?1:skill?1.45:2;

    // Every column of the roster has its own prop and contact choreography.
    switch(id) {
    case 0: { // 奶蛙
        if(quick) {
            const tip=x-165*h;
            line(ink,16,105,91,tip,83);beam(105,91,tip,83,11,'#e14561');
            pearl(tip,84,10);
        } else if(skill) {
            many(3,i=>{
                const u=unit(p*1.5-i*.23);
                pearl(97+181*u+34*h,128-68*abs(sin(2*pi*u))-(i+1)*14*bounce,13-i*2);
            });
            oval(x,139,22,4,null,gold);
        } else {
            icon(153,61,-2.45,-.9);
            many(15,i=>{
                const u=unit((T-i*.052)*1.42);
                const dx=156+(84+i%4*24)*u;
                pearl(dx,58-43*sin(pi*u)+76*u-abs(sin(h*8+i))*h*47,6+i%4);
            });
            if(hit) oval(276,136,66*bounce,9, '#79312aaf','#ffe17d');
        }
        break;
    }
    case 1: // 香蕉貓
        if(quick) {
            local(x,134,-.14,1+h,()=>path('M-24 5L-3 -4 2 -17 6 -15 4 -4 23 3 12 9 -3 2Z',c));
        } else if(skill) {
            icon(x-175*h,85-46*arc+35*bounce,2,9*T);
            swipe(x-165*h,88-42*arc,T*10, .68);
        } else {
            wave(x-50,105,0,1.05,'#4bb9ff');
            many(7,i=>local(86+(x-86)*i/6,120+14*sin(i+T*8),.7,1,()=>path('M0 -17Q-15 9 0 9Q15 9 0 -17','#5bcfff',white)));
            icon(x+23*h,125-52*bounce,1.8,h*8);
        }
        break;
    case 2: // 刀盾狗
        if(quick) {
            icon(x-25,99,1.6,p*.35);
            beam(x-26,108,x+4,80,9);
        } else if(skill) {
            const dx=x-180*h;
            oval(dx,87-30*arc,29,9,null,white,3);
            icon(dx,87-30*arc+16*bounce,2.5,T*10);
        } else {
            many(2,i=>local(283,94,i?-.78:.78,1,()=>{
                const v=unit((T-i*.27)*1.27);
                beam(-60,0,125*v-60,0,13,c);
                path('M-23 -3L17 -3 34 0 17 3 -23 3Z',white,null);
                line(gold,6,120*v-70,-14,120*v-70,14);
            }));
            if(hit)scatter(14,31+71*h);
        }
        break;
    case 3: // 牛來
        if(quick) many(5,i=>oval(x-19*i,95+(i%2?10:-10),11+i,7+i,'#eee2ca99',white));
        else if(skill) {
            icon(x-5,110-42*h,2.7,-.45+T*.4);
            swipe(x-18,109-30*h,-.9,.96);
        } else {
            many(7,i=>{
                const k=unit(2*T-i*.21);
                local(109+33*i,143,0,k,()=>path('M-19 1L-14 -23 -3 -39 9 -30 18 1','#98493f',c,3));
                line(gold,3,96+i*33,145,107+i*33,145-13*k,127+i*33,144);
            });
            if(hit) scatter(15,22+85*h,c,277,134);
        }
        break;
    case 4: // 奶蛋
        if(quick) oval(x,132-20*bounce,34,8+5*arc,white,c);
        else if(skill) {
            icon(x,98-59*arc,2,p*4);
            if(hit) oval(285,105+26*h,21,20*retreat,'#ff9933',white,4);
        } else {
            const spread=50*h;
            local(x,89-43*arc,0,.5+p,()=>{
                local(-spread,-spread,-h,1,()=>path('M-23 0Q0 -60 23 0L12 -5 5 3 -7 -7 -13 2Z',white));
                local(spread,spread,h,1,()=>path('M-23 0L-13 2 -7 -7 5 3 12 -5 23 0Q0 48 -23 0Z',white));
            });
            if(hit) {
                oval(276,101,42*bounce,29*bounce,white,c);
                oval(276,101,26*bounce,21*bounce,'#ffac18','#fa7621',3);
                many(9,(i,r)=>pearl(276+cos(r)*69*h,100+sin(r)*53*h,5,white));
            }
        }
        break;
    case 5: // 邪惡小貓
        if(quick) {
            many(2,i=>local(x,80,i?-.32:.32,1,()=>oval(i?10:-10,0,9,3,'#ff69bb','#3b034e')));
            swipe(x,94,-.48,.65);
        } else if(skill) many(3,i=>swipe(x-15+14*i,98-i*5,-1.05,1.2));
        else {
            oval(279,97,65*warm,54*warm,'#1c0324bd',c,3);
            many(5,i=>{
                const k=unit((T-.12*i)*1.6);
                if(k>0)swipe(279+18*cos(i*4),92+13*sin(i*4),i*2.17,1.25*k,i%2?'#fc5ba9':c);
            });
            if(hit)icon(277,92,2.6);
        }
        break;
    case 6: // 老吳
        if(quick) {
            swipe(x,126,.07,1.25);
            line('#693222',8,80,137,x,128);
        } else if(skill) {
            const tip=x-160*h;
            line(ink,23,100,94,tip,94);line(c,18,100,94,tip,94);
            many(8,i=>line('#81473a',4,100+(tip-100)*i/8,87,103+(tip-100)*i/8,101));
            oval(tip,94,17,16,c);many(3,i=>oval(tip+9,84+i*9,5,4,'#ffbd94'));
        } else {
            many(13,i=>{
                const dx=x-14*i+45*h,dy=112+9*sin(i*.75+10*T);
                const k=sin(i+T*16);
                line(ink,5,dx,dy,dx+6*k,138,dx+6*k+5,138);
                oval(dx,dy,12,14,i%2?'#ad5835':c);
            });
            icon(x+34*h,102,2.2);
        }
        break;
    case 7: { // 籃球
        const yy=quick?90-14*sin(p*tau):skill?132-58*abs(sin(pi*2.5*p)):100-80*arc+37*h;
        if(ult){
            line(ink,8,334,141,334,45);
            line('#e7faff',8,331,37,331,97);
            many(5,i=>line(white,2,253+17*i,83,266+10*i,122,314-12*i,83));
        }
        if(skill)oval(x,141,17,3,'#29144077',null);
        icon(x+(quick?-35:18)*h,yy,size*1.04,T*9);
        if(ult) {
            oval(288,83,37,6,null,'#ff542a',5);
            if(hit)scatter(12,26+64*h,c,282,85);
        }
        break;
    }

    case 8: // 黑豬肉
        if(quick) {
            many(3,i=>line(c,3,99,90+12*i,x,90+5*i));
            icon(x,95,1.3,pi/2);
        } else if(skill) many(6,i=>icon(123+31*i,123-18*(i%2)-17*h,unit(6*T-i)*1.4,pi/2));
        else {
            many(4,i=>{
                const dx=x+110*h-i*56,dy=114+9*sin(i+18*T);
                local(dx,dy,0,1,()=>{
                    path('M-27 4Q-32 -17 -11 -18L5 -20 7 -32 18 -19 33 -12 29 3 15 6 18 19 6 19 1 8 -14 6 -21 18 -30 17Z','#3a2543',c,3);
                    path('M17 2Q31 -14 32 -21L29 4Z',white);
                    line('#ff4c66',3,13,-15,19,-12);
                });
            });
        }
        break;
    case 9: // 咕咕嘎嘎
        if(quick) many(2,i=>swipe(x,93+(i?1:-1)*34*arc,i?-.45:.45,.72));
        else if(skill) many(4,i=>icon(x-i*23,93+(i-2)*17*arc,1.2,p*.7+i*.25));
        else {
            many(10,i=>{
                const r=T*11+i*.8, radius=12+i*5, yy=137-i*11;
                oval(x,yy,radius,6,null,'#d7f8ffba',2.2);
                icon(x+radius*cos(r),yy+7*sin(r),.68,r);
            });
        }
        break;
    case 10: // 菲比啾比
        if(quick) {
            icon(x,95-35*arc,1.35,.3);
            many(4,i=>star(x-i*17,106+i*5,6-i));
        } else if(skill) {
            many(4,i=>icon(x-42*i,85+sin(T*8+i)*16,1.7-i*.29));
            line(white,3,87,101,x-53,101,x-32,70,x-19,121,x,96);
        } else {
            const k=warm*(1-h*.6);
            icon(279,92,4*k,0,'#e23487');
            icon(279,92,2.5*k);
            if(hit)many(9,(i,r)=>icon(279+73*cos(r)*h,88+65*sin(r)*h-15*h,1.1,r*.16));
            star(255,64,14);
        }
        break;
    case 11: // 木棍人
        if(quick) {
            beam(x-70,121,x,106,11,'#a65f32');
            swipe(x-27,113,2.9,.85);
        } else if(skill) {
            local(x-35,90,p*5.8,1,()=>{
                line(ink,22,-45,0,48,0);line('#be7743',17,-39,0,48,0);
                line(c,3,-12,-4,42,-4);line(gold,3,31,-9,31,9);
            });
        } else {
            many(3,i=>{
                const k=unit((T-i*.17)*1.21);
                local(232+47*i,139*k-43,-.23+i*.18,1,()=>{
                    path('M-17 -102H17V0H-17Z','#914523',c);
                    line('#da8e4d',3,8,-88,8,-15,-2,-10);
                    oval(0,0,17,7,c);
                    oval(0,0,8,4,null,'#79412c');
                });
            });
            if(hit)scatter(16,31+h*64,'#ffce8e',281,122);
        }
        break;
    case 12: // 奶鼠
        if(quick)many(2,i=>icon(279+(i?1:-1)*(65-53*p+25*h),99,1.5,i*pi));
        else if(skill){
            oval(x,99-38*arc,33,10,null,white,3);
            icon(x,95-38*arc,1.84,10*T);
        } else {
            const dx=198+86*p, dy=-24+130*p;
            many(6,i=>line(i%2?gold:'#ff6636',12,dx-i*4,dy,dx-27-i*4,dy-55-18*cos(i)));
            icon(dx,dy,3.7,T*5);
            if(hit)many(9,(i,r)=>icon(277+88*cos(r)*h,95+69*sin(r)*h+23*h*h,.74,r+T*7));
        }
        break;
    case 13: // 大肥魚
        if(quick) many(7,i=>pearl(x-22*h+i*4,123-68*abs(sin(T*3+i*.4)),5,'#2bbbef'));
        else if(skill) {
            wave(x-25,111,.14,.8,'#22c5cf');
            icon(x,94,2.1,-.64+p*2);
        } else {
            wave(x-89,116,0,1.07,'#3261cd');
            wave(x-18+26*h,92,0,1.55,'#168ce0');
            many(12,i=>pearl(x-103+i*13,117+21*sin(i*.7+9*T),4+i%4,'#5ecbff'));
            icon(x-12,65-32*arc,1.74,pi*p);
        }
        break;
    case 14: // 耄耋
        if(quick) {
            many(5,i=>swipe(x-15*i,91,pi/2,.37+i*.08));
        } else if(skill) {
            local(103,90,0,p,()=>path('M0 0L170 -37 151 -11 186 0 156 13 166 44Z','#baff7366',c,3));
            many(7,i=>line(white,2,95,92,x,94+(i-3)*11));
        } else {
            many(5,i=>{
                const k=unit(1.45*T-.19*i);
                oval(95+207*k,92,6+14*k,13+44*k,null,i%2?white:c,5);
            });
            many(4,i=>icon(x-28*i,91+32*sin(8*T+i),1.2,T*3));
        }
        break;
    case 15: // 蛤貓
        if(quick) icon(279,32+51*p,2+arc*.6,.28*sin(11*T));
        else if(skill){
            const dx=x-16,dy=117-76*p*p;
            swipe(dx,dy+22,2.45,1.14);
            icon(dx,dy,1.92,p-1);
        } else {
            local(278,74+14*sin(T*6),0,warm,()=>{
                path('M-61 -34H59V17H14L-10 34 -5 17H-61Z','#2e2047',c,3);
                many(3,i=>icon(-37+i*37,-9,1.47+.3*sin(i+T*10),.3*sin(i*4+T*6)));
            });
            if(hit)many(4,i=>star(219+i*40,114+12*sin(i+T*7),10));
        }
        break;
    case 16: // oiioi
        if(quick) many(3,i=>icon(x-i*31,87+23*sin(i+T*9),1.14,-.21));
        else if(skill){
            oval(x,136,31,6,null,c,3);
            many(2,i=>icon(x-i*42,123-71*abs(sin(T*5+i*.5)),1.75,i*.46));
        } else {
            many(18,i=>{
                const v=unit((x-65-14*i)/35),ht=v*(25+62*abs(sin(T*10+i*.53)));
                line(i%2?c:'#4096f6',8,72+i*15,141,72+i*15,141-ht);
                line(white,7,72+i*15,136-ht,72+i*15,134-ht);
            });
            many(3,i=>icon(180+i*52,86+26*sin(i+T*9),1.6,-.3));
        }
        break;
    case 17: // 奶粉
        if(quick) {
            oval(x,y,35*p,42*p,'#7fbfff55',c,3);
            swipe(x-7,y-16,-.45,.46,white);
        } else if(skill)many(7,i=>pearl(x-16*i,101-22*sin(i+T*4)-42*h,17-i*1.6,'#99ddffdd'));
        else {
            many(18,i=>{
                const r=i*2.4+T*6, radius=14+i*3;
                pearl(275+radius*cos(r),95+radius*.8*sin(r),5+i%6,'#c6ecffea');
            });
            oval(275,95,22*warm,22*warm,'#91eeff55',white);
        }
        break;
    case 18: // 書寶鴞
        if(quick) {
            local(x,118-38*arc,p*.8,1,()=>path('M-24 -20L20 -8 8 19 -7 9Z',white,c,2));
        } else if(skill) {
            many(4,i=>icon(x-i*22,95-arc*31+i*4,1.52-i*.27,-.16));
            beam(104,87,x-55,95-arc*31+11,4,c);
        } else {
            local(115,98,0,1,()=>{
                path('M-35 -12L0 -1 35 -12V20L0 29 -35 20Z','#653079',gold,4);
                path('M-31 -18Q-13 -21 0 -5Q13 -21 31 -18V12L0 23 -31 12Z',white);
                line('#94515f',2,0,-4,0,20);
            });
            many(7,i=>{
                const k=unit(T*1.25-i*.12),u=7+9*sin(i+T*20);
                local(118+k*180,92-(25+i*6)*sin(pi*k)+8*sin(i*7),.2,.74,()=>{
                    const bird=new Path2D();
                    bird.moveTo(-18,-u);bird.lineTo(3,-1);bird.lineTo(14,-u-6);bird.lineTo(10,5);bird.lineTo(-4,11);bird.closePath();
                    path(bird,white,'#ab73f1',3);
                });
            });
        }
        break;
    case 19: // 焰尾狐
        if(quick)many(5,i=>fire(x-28*i,129-6*sin(i+T*9),.62-i*.08,.45));
        else if(skill) {
            swipe(x-23,97,1.03,1.31,'#ff8529');
            many(6,i=>fire(x-13*i,111-i*i*1.7,.74-i*.08,.91));
        } else {
            const r=82-35*p+27*h;
            oval(276,111,r,22,null,'#ff8d1f',5);
            many(8,(i,theta)=>{
                const angle=theta+T*3;
                fire(276+r*cos(angle),96+29*sin(angle),.88+.3*sin(i+T*15),.18);
            });
            if(hit) fire(276,92,1.68*bounce);
        }
        break;
    case 20: // 滿分兔
        if(quick) {
            ctx.beginPath();ctx.ellipse(280,91,42,41,-.35,0,T*tau);ctx.strokeStyle='#ff3856';ctx.lineWidth=5;ctx.stroke();
            line(gold,8,280+42*cos(p*tau),91+40*sin(p*tau),310+42*cos(p*tau),42+40*sin(p*tau));
        } else if(skill){
            const k=unit((T-.38)*1.7);
            if(T<.5)beam(99,95,x,116,10);
            line(c,15,232,91,258,116,258+63*k,116-70*k);
            line(white,4,232,91,258,116,258+63*k,116-70*k);
        } else {
            if(T<1.33) local(277,111*p*p-28-90*h,-.08,1,()=>{
                path('M-43 13H43V36H-43ZM-11 13V-14H11V13Z','#d63455',ink,4);
                oval(0,-17,22,13,'#ffb856');
                line(white,4,-36,20,33,20);
            });
            if(hit) local(276,92,-.24,1+.18*bounce,()=>{
                path('M-44 -27H44V27H-44Z','#ff2b48',white,4);
                if(a.side)ctx.scale(-1,1);
                ctx.font='900 38px monospace';ctx.fillStyle=white;ctx.textAlign='center';ctx.fillText('100',0,14);
            });
        }
        break;
    case 21: // 補丁熊
        if(quick) {
            many(10,i=>line(gold,2,91+20*i,105+6*sin(i),102+20*i,105+6*sin(i+1)));
            line(ink,7,x-40,105,x+17,88);line(white,4,x-40,105,x+17,88);
        } else if(skill) {
            icon(x,92-38*arc,2.1,T*9);
            const thread=new Path2D();
            thread.moveTo(100,87);thread.bezierCurveTo(160,168,185,40,x,92-38*arc);
            path(thread,null,white,3);
        } else {
            const height=unit(p)*27+56*bounce;
            line(gold,4,98,97,157,134,248,137);
            many(6,i=>oval(279,139-height*i/6,31,6,null,i%2?white:c,3));
            line('#bf693f',12,242,139-height,315,139-height);
            many(8,i=>line(white,2,245+i*9,135-height,249+i*9,142-height));
            icon(240,136-height,1,T*6);
        }
        break;

    case 22: // 星冠龍
        if(quick){
            line(c,3,98,108,151,72,205,118,x,82);
            [[98,108],[151,72],[205,118],[x,82]].forEach(([a,b])=>star(a,b,10));
        } else if(skill){
            crest(x-9,77-20*arc,1.35);
            many(3,i=>beam(x-65,87+i*11,x+6-11*i,99,6,c));
            star(x+5,99,19,gold);
        } else {
            many(6,(i,r)=>{
                const dx=267+74*cos(r+T)*retreat,dy=86+48*sin(r+T)*retreat;
                beam(dx-52,dy-78,dx,dy,7,c);
                icon(dx,dy,1.02,r+T,gold);
            });
            if(hit)star(274,94,bounce*43,gold,h*pi);
        }
        break;
    case 23: // 泡湯水豚
        if(quick) many(4,i=>swipe(x-8*i,124-i*18-28*h,-pi/2,.41,white));
        else if(skill) {
            icon(x,120-85*arc-52*bounce,1.68,T*6);
            many(4,i=>star(x-i*16,126-70*arc,5-i,gold));
        } else {
            oval(273,138,74*warm,12,'#25bad4',white,3);
            many(8,i=>{
                const dx=219+i*16,top=141-(70+34*sin(i+T*9))*p;
                beam(dx,136,dx+5*cos(i),top,14,'#2ecaea');
                oval(dx,top,12,8,white,null);
                if(i%2===0) icon(dx,top-14,1,T+i);
            });
        }
        break;
    case 24: // 蛤？土撥鼠
        if(quick) {
            oval(x,140,37,9,ink,'#a98965');
            many(6,i=>icon(x+28*cos(i),139-(15+4*i)*arc,.57,T*6+i));
        } else if(skill) {
            icon(x,138-53*p*p-36*bounce,1.8,T*5);
            swipe(x+8,121,1.35,.91);
        } else {
            many(5,i=>{
                const top=142-unit(T*1.7-.23*i)*(i===3?101:59+16*sin(i*2));
                local(147+i*40,top,0,1,()=>{
                    path('M-21 128V21L-5 0 17 8 21 128Z','#56587d',ink,4);
                    path('M-20 22L-4 1 16 8 9 21Z',c);
                    line('#aba7bf',3,-12,27,-10,47,-1,55,-7,71);
                });
            });
            if(hit)scatter(14,34+67*h,c,274,88);
        }
        break;
    case 25: // 破音羊
        if(quick) {
            line(gold,6,x-78,95,x-38,95,x-35,80,x,80);
            line(gold,6,x-38,95,x-35,110,x,110);
            many(3,i=>oval(x+i*7,95,4,18+7*i,null,white,2));
        } else if(skill) {
            icon(111,94,1.85);
            const z=[133,93];
            many(12,i=>z.push(133+i*13*p,93+(i%2?1:-1)*(4+i*2)));
            line(c,9,...z);line(white,3,...z);
        } else {
            many(12,(i,r)=>{
                const dx=275+cos(r)*(36+80*h),dy=92+sin(r)*(35+54*h);
                line(white,2,275+cos(r)*22,92+sin(r)*22,dx-8,dy+6,dx,dy);
                local(dx,dy,r+T,1,()=>path('M-10 5L2 -20 9 9Z','#9cdeffb0',white));
            });
            icon(275,91,1.97);
        }
        break;
    case 26: // 踩點喵
        if(quick) many(4,i=>icon(x-i*38,129-(i%2)*15,1-i*.13,pi/2));
        else if(skill){
            icon(x,100-39*arc,2.1,.37*sin(T*tau));
            many(4,i=>star(x-13*i,115-i*4,5));
        } else {
            many(5,i=>{
                const k=unit(T*2-i*.37);
                const dx=149+i*36;
                line(i%2?c:'#e285ff',10,dx-14,137,dx+15,137);
                if(k>0)icon(dx,66+52*k,1.37,0,i%2?c:'#fd87ff');
            });
            if(hit)many(7,i=>star(180+23*i,80+27*sin(i+T*12),8));
        }
        break;
    case 27: // 肌肉鴨
        if(quick)many(2,i=>swipe(x-24,91+(i?30:-30),pi*i,.86,gold));
        else if(skill){
            line('#db6514',24,100,106,x,88);line(c,14,100,100,x,83);
            icon(x,88,2.02,pi/2);
            many(3,i=>line(white,3,x-92,82+i*9,x-45,82+i*9));
        } else {
            const dy=30+88*p*p-55*h;
            line(ink,40,276,0,276,dy);line(c,32,276,0,276,dy);
            icon(276,dy,3.54,pi);
            if(hit) {
                many(7,i=>line(gold,3,274,140,270+22*(i-3),132-i%2*8,269+37*(i-3),145));
                scatter(10,27+76*h,c,273,135);
            }
        }
        break;
    case 28: // 吐司升天
        if(quick) {
            line(gold,8,90,139,x+24,138);
            icon(x,124,1.24,h*4);
        } else if(skill) {
            icon(x,90-22*arc,1.93,T*9);
            local(x,90-22*arc,T*9,1,()=>path('M-8 -6H9V7H-8Z',gold,white));
        } else {
            many(6,i=>{
                const k=unit(1.9*T-.23*i);
                icon(274+(i%2?1:-1)*(51-49*k),-28+(154-i*15)*k,1.65,(1-k)*pi+i*.09);
            });
            if(hit) {
                oval(276,43,26,7,null,gold,4);
                many(2,i=>many(3,j=>swipe(218+i*117,86+j*14,(i?1:-1)*(.4+.16*j),.7,white)));
            }
        }
        break;
    case 29: // 氣噗河豚
        if(quick) {
            oval(x,96,10+25*p,10+24*p,'#61ecdb5c',white,3);
            icon(x,96,1.5*p,T);
        } else if(skill){
            many(6,(i,r)=>local(x,y,r+T*4,p,()=>path('M-8 -13L0 -37 8 -13Z',c)));
            icon(x,y,1.8,T*4);
        } else {
            if(h<.24) icon(x,92,1.25+2.54*p,T);
            if(hit)many(16,(i,r)=>local(277,91,r+h,1,()=>{
                line(c,4,0,-33*h,0,-100*h);
                ctx.translate(0,-94*h);
                path('M-6 -5L0 -23 6 -5Z',white,c,3);
            }));
        }
        break;
    case 30: // 咕咕法師
        if(quick) {
            local(x,y,T,1,()=>path('M-31 -31H31V31H-31Z',null,c,4));
            icon(x,y,1.5);
        } else if(skill) {
            oval(125,93,16,43,null,c,4);
            beam(125,93,x,94,16+5*sin(20*T));
            icon(x,94,1.7,pi/2);
        } else {
            local(276,93,T*2,warm,()=>{
                oval(0,0,57,57,'#573b9d65',white,2);
                oval(0,0,45,45,null,c,3);
                path('M0 -46L40 23H-40ZM0 46L40 -23H-40Z',null,gold,2);
                many(8,(i,r)=>icon(54*cos(r),54*sin(r),.72,r));
            });
            if(hit)beam(276,6,276,142,9+18*bounce,c);
        }
        break;
    case 32: case 35: // 書頁與螺旋
        if(quick) icon(x,y-34*arc,1.45,T*6);
        else if(skill) many(5,i=>icon(x-i*22,y+26*sin(i+7*T),1.55-.15*i,T*4+i));
        else {
            many(9,(i,r)=>icon(x+60*cos(r+T*6),y+43*sin(r+T*6),1.2,r+T));
            if(hit)scatter(15,25+h*55,c);
        }
        break;
    case 33: case 36: // 硬幣與蟹鉗
        if(quick) icon(x,111-9*sin(10*p),1.42,p*3);
        else if(skill) many(3,i=>icon(x-28*i,94-50*arc+13*i,1.62,T*7));
        else {
            many(7,i=>icon(x-57+19*i,145*unit(T*1.4-i%3*.21)-16,1.4,T*5+i));
            if(hit)many(6,i=>star(x-60+i*24,134-53*bounce,8,gold));
        }
        break;
    case 34: case 37: // 飯糰與閃電
        if(quick) many(3,i=>icon(x-16*i,96-12*sin(i+T*8),1.2-i*.17));
        else if(skill) {
            line(c,5,86,122,x-44,122,x-20,97,x,114);
            icon(x,109,2.2,T*6);
        } else {
            icon(x,93-54*arc,3.8,T*pi*2);
            if(hit)many(4,i=>oval(x,139-i*5,78*bounce,6,null,i%2?white:c,3));
        }
        break;
    case 31: // 金湯匙蝦王
        if(quick) {
            many(4,i=>oval(x-i*15,118-i*i*5,13,9,'#f85937',gold));
            swipe(x-8,106,1,.87,gold);
        } else if(skill){
            icon(x,89-28*arc,2.57,pi*.38+T*6);
            many(5,i=>star(x-24*i,86+23*sin(i+T*10),7-i,gold));
        } else {
            crest(277,47-9*bounce,1.5);
            many(6,(i,r)=>{
                const a=r+T*5;
                icon(270+64*cos(a),97+37*sin(a),1.34,a+pi/4);
            });
            swipe(270,81,T*7,1.32,gold);swipe(270,117,T*7+pi,1.32);
        }
        break;
    }
    if(hit && h<.28) {
        ctx.globalAlpha=1-h/.28;
        star(264,96,quick?11:skill?18:26,ult?gold:c,-.4+h*2);
    }
}

export function renderTechniques(canvas,effects,ids,now,reduced=false) {
    const ctx=canvas.getContext('2d');
    ctx.setTransform(2,0,0,2,0,0);
    ctx.clearRect(0,0,360,160);
    for(const a of effects) {
        if(now<a.at || now-a.at>800)continue;
        // On reduced motion keep one still from the confirmed hit. A pending
        // attack can still be blocked, so never show its impact in advance.
        const resolved=a.blocked??a.landed;
        if(reduced && (resolved==null || now<resolved || now-resolved>410))continue;
        ctx.save();
        if(a.side) {ctx.translate(360,0);ctx.scale(-1,1);}
        paint(ctx,a,ids[a.side],reduced ? resolved+110 : now);
        ctx.restore();
    }
}
