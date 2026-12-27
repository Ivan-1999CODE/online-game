// Run against npm run dev:duel with Playwright and Chrome installed.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { heroes } from '../src/utils/duel-rewards.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
async function trackStops(page) {
    await page.locator('.draw-machine').evaluate(machine => {
        window.reelTimes = [];
        window.reelSounds = [];
        const observer = new MutationObserver(() => {
            const stops = Number(machine.dataset.stops);
            if (!machine.classList.contains('spinning') || stops !== window.reelTimes.length) return;
            window.reelTimes.push(performance.now());
            if (stops === 3) observer.disconnect();
        });
        observer.observe(machine, {attributes:true, attributeFilter:['class','data-stops']});
    });
}

async function checkStops(page, expected) {
    const times = await page.evaluate(() => window.reelTimes);
    const delays = times.slice(1).map((t, i) => Math.round(t - times[i]));
    console.log('Reel intervals (ms)', delays);
    assert.equal(delays.length,3);
    delays.forEach((ms,i) => assert.ok(ms >= expected[i]-30 && ms < expected[i]+500));
    const sounds = await page.evaluate(() => window.reelSounds);
    const latch = sounds.filter(s => s.hz === 1860 || s.hz === 225);
    assert.deepEqual(latch.map(s=>s.hz),[1860,225]);
    assert.ok(Math.abs(latch[0].time - times[0]) < 80);
    assert.ok(Math.abs(latch[1].at - latch[0].at - .05) < .015);
    const notes = sounds.filter(s => [523.25,659.25,784].includes(s.hz));
    assert.deepEqual(notes.map(s=>s.hz),[523.25,659.25,784]);
    notes.forEach((note,i) => assert.ok(Math.abs(note.time - times[i+1]) < 80));
    assert.equal(sounds.filter(s=>s.hz === 380).length,3);
    if (expected[0] > 1000) {
        const ticks = sounds.filter(s=>s.time < notes[0].time && s.hz >= 890 && s.hz <= 1080);
        assert.ok(ticks.length >= 15);
        assert.ok(ticks[0].at > latch[1].at);
        const brake = sounds.filter(s=>s.time > notes[1].time && s.time < notes[2].time && s.hz > 600);
        assert.ok(brake.at(-1).time - brake.at(-2).time > 160);
    }
}

async function visit(width, height, colorScheme, reducedMotion = 'no-preference') {
    const context = await browser.newContext({ viewport: { width, height }, colorScheme, reducedMotion, hasTouch: width < 600 });
    const page = await context.newPage();
    await page.addInitScript(() => {
        window.reelSounds = [];
        const set = AudioParam.prototype.setValueAtTime;
        AudioParam.prototype.setValueAtTime = function(hz, at) {
            if (hz > 100) window.reelSounds.push({hz,at,time:performance.now()});
            return set.call(this,hz,at);
        };
    });
    page.setDefaultTimeout(8000);
    page.on('pageerror', e => errors.push(e.message));
    await context.route('**/*', r => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
    await page.goto('http://127.0.0.1:5186/?student=shop');
    const button = name => page.getByRole('button', { name }).first();
    const click = name => button(name).click();
    const snap = name => page.screenshot({ path: 'outputs/duel-draw/' + width + '-' + name + '.png' });
    const dialog = page.getByRole('dialog');
    const lever = button('拉下拉桿');
    const wallet = () => page.evaluate(() =>
        JSON.parse(localStorage.getItem('english-quest-duel-v1-shop'))['users/student-shop'].duelWallet);
    await click('英雄競技場');
    await click('抽角色');
    await snap('draw');
    await page.locator('.draw-goals summary').click();
    await snap('goals');
    await page.locator('.draw-goals summary').click();
    assert.equal((await wallet()).tickets, 2);
    await click('使用 1 張券抽角色');
    await button('確定使用').hover();
    await snap('confirm');
    await click('先不抽');
    await click('使用 1 張券抽角色');
    await click('確定使用');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    assert.equal((await wallet()).tickets, 2);
    await click('使用 1 張券抽角色');
    await page.keyboard.press('Tab');
    await snap('focus');
    await click('確定使用');
    await lever.waitFor();
    await snap('ready');
    assert.equal(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight), true);
    return { page, button, click, snap, dialog, lever, wallet };
}

try {
    const { page, button, click, snap, dialog, lever, wallet } = await visit(390, 844, 'dark');
    const { x, y } = await lever.boundingBox();
    const drag = async distance => {
        await page.mouse.move(x + 24, y + 32);
        await page.mouse.down();
        await page.mouse.move(x + 24, y + 32 + distance, { steps: 6 });
        await page.mouse.up();
    };
    await drag(24);
    assert.equal((await wallet()).tickets, 2);
    assert.equal(await page.evaluate(()=>window.reelSounds.some(s=>s.hz===1860)),false);
    await page.evaluate(() => { Math.random = () => .8; });
    await trackStops(page);
    await drag(75);
    await page.locator('.spinning').waitFor();
    assert.equal(await lever.isDisabled(), true);
    await page.mouse.dblclick(x + 24, y + 32);
    await page.keyboard.press('Escape');
    await snap('spin');
    for (const indices of [[0], [0, 2], [0, 1, 2]]) {
        await page.locator('.draw-reel.stopped').nth(indices.length - 1).waitFor();
        await page.waitForTimeout(350);
        assert.deepEqual(await page.locator('.draw-reel').evaluateAll(reels =>
            reels.flatMap((r, i) => r.querySelector('.duel-art') ? [i] : [])), indices);
        const silhouettes = await dialog.locator('.duel-art').evaluateAll(els =>
            els.filter(el => getComputedStyle(el).filter.includes('brightness(0)')).length);
        assert.equal(silhouettes, indices.length === 3 ? 0 : indices.length);
        if (indices.length === 2) {
            const brake = await dialog.locator('.draw-strip').evaluate(el => getComputedStyle(el).animationDuration);
            assert.equal(brake,'1.5s');
        }
        await snap('stop' + indices.length);
    }
    await checkStops(page,[2100,900,1500]);
    const sprites = await dialog.locator('.duel-art').evaluateAll(els => els.map(el => el.style.backgroundPosition));
    assert.equal(new Set(sprites).size, 1);
    await page.getByText('獲得新角色！').waitFor();
    const won = await wallet();
    assert.equal(won.tickets, 1);
    assert.equal(won.owned.length, 2);
    assert.equal(await page.locator('.duel h2').innerText(), heroes[won.owned.at(-1)]);
    await click('繼續抽角色');
    await click('使用 1 張券抽角色');
    await click('確定使用');
    await page.evaluate(() => { Math.random = () => .999; });
    await lever.tap();
    await click('直接揭曉');
    await page.getByText('獲得新角色！').waitFor();
    const afterSkip = await page.evaluate(()=>window.reelSounds.length);
    await page.waitForTimeout(240);
    assert.equal(await page.evaluate(()=>window.reelSounds.length),afterSkip);
    assert.equal((await wallet()).tickets, 0);
    assert.equal(new Set((await wallet()).owned).size, 3);
    await click('繼續抽角色');
    assert.equal(await button('使用 1 張券抽角色').isDisabled(), true);
    await page.goto('http://127.0.0.1:5186/?student=shards');
    const shardWallet = () => page.evaluate(() =>
        JSON.parse(localStorage.getItem('english-quest-duel-v1-shards'))['users/student-shards'].duelWallet);
    await click('英雄競技場');
    await click('抽角色');
    await snap('near-pity');
    await page.locator('.draw-odds').scrollIntoViewIfNeeded();
    await snap('odds');
    const pull = async (roll, track = false) => {
        await click('使用 1 張券抽角色');
        await click('確定使用');
        await page.evaluate(n => { Math.random = () => n; }, roll);
        if (track) await trackStops(page);
        await lever.tap();
    };
    await click(/^Mute Music$/);
    await pull(.02,true);
    await page.waitForTimeout(200);
    assert.deepEqual(await page.evaluate(()=>window.reelSounds),[]);
    await click('直接揭曉');
    await click(/^Unmute Music$/);
    await page.getByText('重複角色轉成碎片！').waitFor();
    assert.equal(await page.locator('.duel h2').innerText(), '黑豬肉');
    assert.equal((await shardWallet()).shards,5);
    await page.waitForTimeout(910);
    await snap('duplicate');
    await click('5 個碎片換 1 張券');
    await snap('exchange');
    await click('確認');
    await page.getByText(/下一抽保底/).waitFor();
    assert.equal((await shardWallet()).tickets,8);
    assert.equal((await shardWallet()).shards,0);
    await snap('guarantee');
    await click('使用 1 張券抽角色');
    await snap('confirm-guarantee');
    await click('確定使用');
    await lever.click();
    await page.locator('.draw-machine[data-tier="3"][data-stops="3"]').waitFor();
    await page.waitForTimeout(400);
    await snap('epic');
    await page.getByText('獲得新角色！').waitFor();
    assert.equal((await shardWallet()).owned.at(-1),14);
    await click('繼續抽角色');
    await page.getByText(/只剩傳說角色/).waitFor();
    await snap('only-legend');
    await pull(.999,true);
    await page.locator('.draw-machine[data-tier="4"][data-stops="2"]').waitFor();
    assert.equal(await dialog.locator('.draw-strip').evaluate(el=>getComputedStyle(el).animationDuration),'2.1s');
    await page.locator('.draw-machine[data-tier="4"][data-stops="3"]').waitFor();
    await checkStops(page,[2100,900,2100]);
    await page.waitForTimeout(420);
    await snap('legend');
    await page.getByText('獲得新角色！').waitFor();
    await click('返回抽角色');
    await page.getByText(/抽獎角色已全部收齊/).waitFor();
    await snap('complete');
    assert.equal(await button('已收齊抽獎角色').isDisabled(),true);
    await page.evaluate(() => {
        const key = 'english-quest-duel-v1-shards';
        const db = JSON.parse(localStorage.getItem(key));
        const w = db['users/student-shards'].duelWallet;
        w.owned = w.seen = Array.from({length:23}, (_,i)=>i);
        localStorage.setItem(key, JSON.stringify(db));
    });
    await page.reload();
    await click('英雄競技場');
    await click('角色圖鑑');
    await button('星冠龍').scrollIntoViewIfNeeded();
    await snap('hidden');
    await click('星冠龍');
    await click('確認');
    await page.locator('.duel-stage .secret-hero').waitFor();
    await snap('equipped');
    assert.equal((await shardWallet()).hero,22);
    await page.close();
    console.log('Drag, tap, skip, duplicate, exchange, pity, legend, completion and hidden hero passed.');

    const small = await visit(320, 568, 'light', 'reduce');
    await trackStops(small.page);
    await small.lever.press('Space');
    await small.page.locator('.spinning').waitFor();
    assert.equal(await small.dialog.evaluate(el => el.getAnimations({ subtree: true }).length), 0);
    await small.page.locator('.draw-reel.stopped').nth(2).waitFor();
    await checkStops(small.page,[80,120,150]);
    await small.snap('stop3');
    await small.page.getByText('獲得新角色！').waitFor();
    assert.equal((await small.wallet()).tickets, 1);
    await small.page.goto('http://127.0.0.1:5186/?student=shards');
    await small.button('英雄競技場').waitFor();
    const progress = await small.page.evaluate(async () => {
        const { db, auth } = await import('/scripts/duel-local.js');
        if (auth.currentUser.uid !== 'student-shards') throw Error('Expected isolated trial');
        const { commitDuel } = await import('/src/utils/duel-service.js');
        const { saveMistakeNotebookChange } = await import('/src/utils/mistake-notebook-service.js');
        const { arenaNow } = await import('/src/utils/arena-session-service.js');
        const at = Math.floor(arenaNow());
        const words = Array.from({ length: 10 }, (_,i) => ({id:'test-'+i, word:'word'+i, chinese:'詞'+i}));
        const rows = words.map((target,i) => ({target, options:[target,...words.filter(w=>w!==target).slice(0,3)],
            answer:i<8 ? target.id : null, rival:target.id, delay:1000, elapsed:i<8 ? 1000 : 10000}));
        const match = {id:'milestone', at, rows, opponent:1, hero:0, timed:true, rematch:false};
        const commit = action => commitDuel(db, auth.currentUser.uid, action, () => ({changed:false}));
        const finish = () => commit({kind:'finish',eventId:match.id,match});
        await finish();
        const saved = await finish();
        const correct = id => commit({kind:'correct',matchId:match.id,id,answer:id,eventId:'correct-'+id});
        await correct('test-8');
        const corrected = await correct('test-8');
        const notebook = () => saveMistakeNotebookChange(db, auth.currentUser.uid, {
            type:'practice-answer', includeWallet:true, result:{sessionId:'book-9', completedAt:new Date(arenaNow()).toISOString(),
                answers:[{id:'test-9',isCorrect:true}],finishedReview:true}
        });
        await notebook();
        const reviewed = await notebook();
        const shared = await correct('test-9');
        return [saved.data.duelWallet.correct, saved.recap.unlocked.slice().sort((a,b) => a-b), corrected.data.duelWallet.corrections,
            corrected.data.duelWallet.tickets, reviewed.duelWallet.corrections, shared.data.duelWallet.corrections];
    });
    assert.deepEqual(progress,[4000,[16,22],30,9,31,31]);
    await small.page.reload();
    await small.click('英雄競技場');
    await small.click('抽角色');
    await small.page.locator('.draw-legend').getByText(/oiioi.*已擁有/).waitFor();
    await small.snap('earned-legend');
    await small.page.close();
    console.log('Small viewport, keyboard, reduced motion, study unlock, review and replay passed.');

    const desktop = await visit(1280, 800, 'light');
    const other = await desktop.page.context().newPage();
    other.setDefaultTimeout(8000);
    await other.goto(desktop.page.url());
    for (const name of ['英雄競技場', '抽角色', '使用 1 張券抽角色', '確定使用']) {
        await other.getByRole('button', { name }).first().click();
    }
    // Simulate a lost response after the local store committed the draw.
    await desktop.page.evaluate(() => {
        const locks = navigator.locks;
        const request = locks.request.bind(locks);
        locks.request = async (...args) => {
            const result = await request(...args);
            if (result?.kind === 'draw') {
                delete locks.request;
                throw new Error('Simulated lost receipt');
            }
            return result;
        };
    });
    await desktop.lever.click();
    await desktop.dialog.getByRole('alert').waitFor();
    await desktop.snap('retry');
    const committed = await desktop.wallet();
    assert.equal(committed.tickets, 1);
    assert.equal(await desktop.lever.evaluate(el => el.style.getPropertyValue('--travel')), '0px');
    await desktop.lever.click();
    await desktop.click('直接揭曉');
    assert.deepEqual(await desktop.wallet(), committed);
    assert.equal(await desktop.page.locator('.duel h2').innerText(), heroes[committed.owned.at(-1)]);
    await other.getByRole('button', { name: '拉下拉桿' }).click();
    await other.getByText(/餘額、機率或名單有變動/).waitFor();
    assert.deepEqual(await desktop.wallet(), committed);
    assert.deepEqual(errors, []);
    console.log('Desktop click, lost receipt retry and stale second tab passed.');
} finally {
    await browser.close();
}
