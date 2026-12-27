// Original short, non-musical game cues. Render with node and ffmpeg.
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const rate=44100;
let seed=271828;
const noise=()=>((seed=seed*16807%2147483647)/1073741824-1);
for(const [index,name] of ['otter','saver','rice','snail','crab','charge'].entries()) {
    const samples=new Float32Array(rate*.88);
    function burst(start,duration,hz,sweep,hiss,level=1) {
        for(let i=0;i<duration*rate;i++) {
            const t=i/rate, p=t/duration;
            const phase=2*Math.PI*t*(hz+sweep*p/2);
            const env=Math.min(1,t*500)*(1-p)**2;
            samples[Math.floor(start*rate)+i]+=level*env*(Math.sin(phase)+hiss*noise());
        }
    }
    // Page flips, coin rattle, tumbling thuds, bubbles, pincers, electric zip.
    switch(index) {
    case 0: for(let i=0;i<4;i++) burst(.12*i,.19,260,540,1.5); burst(.53,.23,700,550,.02); break;
    case 1: for(let i=0;i<4;i++) {burst(.119*i,.41,1882,80,.02);burst(.119*i,.28,2673,-20,.05,.45);} break;
    case 2: for(let i=0;i<3;i++) burst(.17*i,.2,180,-144,.17); burst(.55,.27,420,-350,.08); break;
    case 3: for(let i=0;i<5;i++) burst(.117*i,.23,290+37*i,1100,.03); break;
    case 4: for(const t of [0,.08,.31,.39,.54]) {burst(t,.07,975,-710,.88);burst(t,.21,445,-345,.03,.6);} break;
    case 5: burst(0,.5,80,1310,.1); for(let i=0;i<10;i++) burst(.38+.03*i,.15,1830,-1520,.42); break;
    }
    const peak=samples.reduce((max,v)=>Math.max(max,Math.abs(v)),0);
    const out=fileURLToPath(new URL('../public/audio/victory/'+name+'.mp3',import.meta.url));
    const run=spawnSync('ffmpeg',['-loglevel','error','-y','-f','f32le','-ar',String(rate),'-ac','1','-i','pipe:0',
        '-af','lowpass=f=5200','-b:a','96k',out],{input:samples.map(v=>v*.81/peak),windowsHide:true});
    if(run.status!==0) throw run.error || Error(String(run.stderr));
}
