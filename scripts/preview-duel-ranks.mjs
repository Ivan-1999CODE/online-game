import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({channel:'chrome'});
const out='outputs/duel-ranks';
const folder=out+'/frames';
mkdirSync(folder,{recursive:true});
try {
    const page = await browser.newPage({viewport:{width:390,height:844}});
    await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
    page.setDefaultTimeout(8000);
    await page.goto('http://127.0.0.1:5186/?student=rank');
    await page.locator('.duel-banner').click();
    await page.locator('.rank-summary').click();
    await page.locator('.rank-row').nth(4).click();
    for (const [index,key] of ['up','down','guard'].entries()) {
        await page.locator('.preview-choices button').nth(index).click();
        const card=page.locator('.rank-preview .rank-up.'+key);
        await card.waitFor();
        const bounds=await card.boundingBox();
        const clip={x:Math.ceil(bounds.x), y:Math.ceil(bounds.y), width:Math.floor(bounds.width/2)*2,height:Math.floor(bounds.height/2)*2};
        await card.evaluate(el=>{window.tracks=el.getAnimations({subtree:true});window.tracks.forEach(t=>t.pause());});
        console.log(key,clip);
        for (const i of (process.argv.includes('--check') ? [2,14,18,50] : Array.from({length:62},(_,i)=>i))) {
            await page.evaluate(ms=>window.tracks.forEach(t=>t.currentTime=ms),i*50);
            await page.screenshot({path:folder+'/'+key+'-'+i+'.png',clip});
        }
    }
} finally { await browser.close(); }
if (!process.argv.includes('--check')) {
    const inputs=['up','down','guard'].flatMap(key=>['-framerate','20','-i',folder+'/'+key+'-%d.png']);
    const filters=['up','down','guard'].map((_,i)=>'['+i+':v]pad=368:480:(ow-iw)/2:6:color=0x1b102f[p'+i+']').join(';')+';[p0][p1][p2]hstack=inputs=3';
    const run=(...args)=>execFileSync('ffmpeg.exe',['-v','error','-y',...inputs,'-filter_complex',filters+args[0],...args.slice(1)]);
    run('', '-c:v','libx264','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',out+'/animations.mp4');
    run(',scale=882:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=bayer:bayer_scale=4','-loop','0',out+'/animations.gif');
}
