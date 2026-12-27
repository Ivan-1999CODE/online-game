// Run against npm run dev:duel in an isolated Chrome context.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ channel:'chrome', args:['--autoplay-policy=user-gesture-required'] });
const errors = [];
try {
    const page = await browser.newPage({ viewport:{width:390,height:844} });
    page.setDefaultTimeout(18000);
    await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1'
        ? route.continue() : route.abort());
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => {
        window.cues = [];
        const set = AudioParam.prototype.setValueAtTime;
        AudioParam.prototype.setValueAtTime = function(hz, at) {
            if ([587.33,880,1318.51,1350].includes(hz)) {
                window.cues.push({hz, paused:window.music?.paused, time:performance.now()});
            }
            return set.call(this,hz,at);
        };
        const play = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function() {
            if (this.loop) window.music = this;
            return play.call(this);
        };
    });
    const home = '/audio/HOME.MP3';
    const arena = '/audio/TREASURE_SHOP_BELLS.mp3';
    const duel = '/audio/PIXEL_HERO_CLASH.mp3';
    const click = name => page.getByRole('button',{name}).first().click();
    const playing = async path => {
        await page.waitForFunction(path => window.music?.currentSrc.endsWith(path) &&
            music.loop && !music.paused && music.currentTime > .08, path, {timeout:3500});
        return page.evaluate(()=>music.currentTime);
    };
    await page.goto('http://127.0.0.1:5186/?student=rank');
    await click('英雄競技場');
    const lobbyTime = await playing(arena);
    const background = () => page.locator('.duel-stage[data-scene]').getAttribute('data-scene');
    const firstScene = await background();
    await click('金幣商店');
    await click(/^競技場$/);
    await click('抽角色');
    await click(/^競技場$/);
    assert.ok(await playing(arena) > lobbyTime);
    await click('休閒賽');
    await page.waitForFunction(()=>cues.length >= 2);
    assert.ok(await page.evaluate(()=>music.paused));
    await click('取消對戰');
    await playing(arena);
    await page.evaluate(()=>{ window.cues=[]; });
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(()=>cues.length),0);
    await click('休閒賽');
    await page.locator('.pairing.paired').waitFor();
    const search = await page.evaluate(()=>window.cues);
    assert.ok(search.length >= 5 && search.every(s=>s.paused));
    assert.ok(search.slice(0,-1).every(s=>s.hz===587.33));
    assert.equal(search.at(-1).hz,880);
    assert.ok(await page.evaluate(()=>music.paused));
    await page.locator('.entry-clock').waitFor();
    let last = await playing(duel);
    await page.locator('.entry-clock').getByText('1').waitFor();
    assert.deepEqual(await page.evaluate(n=>cues.slice(n).map(s=>s.hz),search.length),[1350,1350,1350]);
    last = await playing(duel);
    assert.ok(last > 2);
    console.log('Casual search and cancel, selection, entrance and countdown passed.',firstScene,search.length-1);
    for (let n = 1; n <= 10; n++) {
        await page.getByText('第 '+n+' / 10 題',{exact:true}).waitFor();
        const elapsed = await playing(duel);
        assert.ok(elapsed > last, 'Music restarted at question '+n);
        last = elapsed;
        await page.locator('.duel-options button').first().click();
    }
    await page.locator('.duel-finale').waitFor();
    await playing(arena);
    console.log('Casual match, ten questions and finale passed.', last);
    await page.locator('.duel-recap').waitFor();
    await click('回競技場');
    assert.notEqual(await background(),firstScene);
    await playing(arena);
    await page.evaluate(()=>{ window.cues=[]; });
    await click('排位賽');
    await page.locator('.pairing.paired').waitFor();
    await playing(arena);
    assert.deepEqual(await page.evaluate(()=>cues.map(s=>s.hz)),[1318.51]);
    await click(/^Mute Music$/);
    await page.locator('.duel-live').waitFor();
    assert.ok(await page.evaluate(()=>music.paused));
    await click(/^Unmute Music$/);
    assert.ok(await playing(duel) < 2);
    await click('退出');
    await click('確定退出');
    await playing(arena);
    await click('世界地圖');
    await playing(home);
    assert.deepEqual(errors,[]);
    console.log('Ranked match, unmute and exit passed.');
} finally {
    await browser.close();
}
