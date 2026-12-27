// Run alongside npm run dev:duel. Render only local assets.
import { unlockCombat } from './test-helpers/unlock-combat.mjs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { heroes, firstSecret, firstRank } from '../src/utils/duel-rewards.js';
import { firstSeasonHero } from '../src/utils/duel-season.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ channel: 'chrome' });
try {
    for (const [width, height, colorScheme] of [[320,568,'light'],[390,844,'dark']]) {
        const page = await browser.newPage({ viewport: {width, height}, colorScheme, deviceScaleFactor: colorScheme === 'dark' ? 2 : 1 });
        await page.route('**/*', r => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
        await page.goto('http://127.0.0.1:5186/?combat&student=mastery');
        await unlockCombat(page);
        await page.getByRole('button',{name:'選角',exact:true}).click();
        const roster = page.locator('.combat-roster');
        const cards = roster.locator('button');
        assert.deepEqual(await cards.allTextContents(), heroes);
        assert.equal(await roster.locator('.secret-hero').count(), firstRank - firstSecret);
        assert.equal(await roster.locator('.rank-art').count(), firstSeasonHero - firstRank);
        assert.equal(await roster.locator('.season-hero').count(), heroes.length - firstSeasonHero);
        const poses = await cards.evaluateAll(async (buttons, count) => {
            const sprites = buttons.slice(0,count).map(b => b.querySelector('.duel-art'));
            const image = new Image();
            image.src = getComputedStyle(sprites[0]).backgroundImage.slice(5,-2);
            await image.decode();
            const c = document.createElement('canvas');
            c.width = image.width;
            c.height = image.height;
            const ctx = c.getContext('2d');
            ctx.drawImage(image,0,0);
            return sprites.map((s,i) => {
                const box = s.getBoundingClientRect();
                const card = buttons[i].getBoundingClientRect();
                if (box.left < card.left || box.right > card.right || box.width < 1 || box.height < 1)
                    throw Error('Out of bounds: '+buttons[i].textContent);
                const [sw,sh] = s.style.backgroundSize.split(' ').map(parseFloat);
                const [x,y] = s.style.backgroundPosition.split(' ').map(parseFloat);
                const px = Math.round(-x*c.width/sw), py = Math.round(-y*c.height/sh);
                const w = Math.round(s.offsetWidth*c.width/sw), h = Math.round(s.offsetHeight*c.height/sh);
                if (i !== 0 && i !== 16 && Math.max(w,h) < 190)
                    throw Error('Low-resolution sprite: '+buttons[i].textContent);
                const rgba = ctx.getImageData(px,py,w,h).data;
                let solid=0, clear=0;
                for (let k=3; k<rgba.length; k+=4) {
                    if (rgba[k]>200) solid++;
                    if (rgba[k]===0) clear++;
                }
                if (solid < w*h*.12 || clear < w*h*.05) throw Error('Invalid alpha: '+buttons[i].textContent);
                return [px,py].join(',');
            });
        }, firstSecret);
        assert.equal(new Set(poses).size,firstSecret);
        await cards.nth(1).hover();
        await cards.first().focus();
        await page.keyboard.press('Tab');
        await page.screenshot({path:'outputs/combat/memes-'+colorScheme+'.png'});
        if (colorScheme==='dark') {
            // Show the roster at lobby scale, outside the phone viewport.
            await page.setViewportSize({width:1112,height:600});
            await page.evaluate(async count => {
                const gallery = document.body.appendChild(document.createElement('div'));
                gallery.id = 'preview';
                gallery.style.cssText = 'display:grid;grid-template-columns:repeat(6,180px);padding:16px;background:#171227;position:fixed;inset:0 auto auto 0;z-index:9999';
                const names = [...document.querySelectorAll('.combat-roster button')].slice(0,count);
                for (const b of names) {
                    const cell = gallery.appendChild(document.createElement('div'));
                    cell.style.cssText = 'display:grid;justify-items:center;align-items:end;grid-template-rows:124px 36px;color:#fff8df;font:bold 18px system-ui;padding:8px 0';
                    const art = cell.appendChild(b.querySelector('.duel-art').cloneNode());
                    art.style.zoom = Math.min(123/parseFloat(art.style.height),172/parseFloat(art.style.width));
                    cell.appendChild(document.createElement('span')).textContent = b.textContent;
                }
            }, firstSecret);
            await page.locator('#preview .duel-art').last().waitFor();
            await page.locator('#preview').screenshot({path:'outputs/combat/memes.png',scale:'css'});
            await page.locator('#preview').screenshot({path:'outputs/combat/memes-2x.png'});
            await page.locator('#preview').evaluate(el=>el.remove());
            await page.setViewportSize({width, height});
        }
        // Picking the opponent swaps sides. This works regardless of the random first draw.
        const choose = async name => {
            if (!await roster.isVisible()) await page.getByRole('button',{name:'選角',exact:true}).click();
            await roster.getByRole('button',{name,exact:true}).click();
        };
        await choose('黑豬肉');
        const foe = page.locator('.combat-hud .foe b span');
        await choose(await foe.innerText());
        await choose('老吳');
        assert.equal(await foe.innerText(),'黑豬肉');
        const stage = page.locator('.combat-stage');
        await stage.screenshot({path:'outputs/combat/cats-'+colorScheme+'.png'});
        await page.locator('.combat-demos button').last().click();
        await page.locator('.combat-call').waitFor();
        await page.waitForTimeout(175);
        await stage.screenshot({path:'outputs/combat/cats-attack-'+colorScheme+'.png'});
        console.log(colorScheme, poses.length, 'distinct transparent sprites, all cards checked');
        await page.close();
    }
} finally { await browser.close(); }
