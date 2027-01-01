// Run against npm run dev:duel in a fresh local Playwright context.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({channel:'chrome'});
const errors = [];
try {
    for (const width of [390,320,1280]) {
        const page = await browser.newPage({
            viewport: { width, height: width === 320 ? 568 : 844 },
            reducedMotion: width === 320 ? 'reduce' : 'no-preference',
            colorScheme: width === 390 ? 'dark' : 'light', hasTouch: width < 600
        });
        page.setDefaultTimeout(13000);
        await page.addInitScript(() => {
            window.taps = [];
            const frequency = AudioParam.prototype.setValueAtTime;
            AudioParam.prototype.setValueAtTime = function(value, at) {
                if (value === 1350) window.taps.push(performance.now());
                return frequency.call(this,value,at);
            };
        });
        page.on('pageerror', e => errors.push(e.message));
        await page.route('**/*', r => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
        const snap = name => page.screenshot({path:'outputs/duel-ranks/' + width + '-' + name + '.png'});
        const button = name => page.getByRole('button',{name}).first();
        const click = name => button(name).click();
        await page.goto('http://127.0.0.1:5186/?student=rank');
        await button('英雄競技場').waitFor();
        await snap('map');
        await click('英雄競技場');
        await button('排位賽').waitFor();
        assert.ok(await button('依段位配對').isVisible());
        assert.ok(await button('依近期答對率配對').isVisible());
        assert.match(await page.locator('.duel').innerText(),/對手為 AI/);
        await page.waitForTimeout(300);
        await snap('lobby');
        await page.locator('.rank-summary').click();
        await snap('book');
        assert.equal(await page.locator('.rank-row').count(),9);
        await page.getByText('怎麼升階？').click();
        await snap('rules');
        await page.getByText('怎麼升階？').click();
        await page.getByText('怎麼配對？').click();
        assert.doesNotMatch(await page.locator('.rank-book').innerText(),/AI/);
        await snap('difficulty');
        await page.getByText('怎麼配對？').click();
        await click('金湯匙蝦王');
        const dialog = page.getByRole('dialog');
        await dialog.waitFor();
        if (width === 320) assert.equal(await dialog.evaluate(el=>el.getAnimations({subtree:true}).length),0);
        await page.waitForTimeout(2300);
        await button('返回段位一覽').hover();
        await snap('preview');
        assert.ok(await dialog.evaluate(el=>el.scrollHeight<=el.clientHeight && el.scrollWidth<=el.clientWidth));
        await dialog.getByRole('button',{name:'降階'}).click();
        await dialog.locator('.rank-up.down').waitFor();
        assert.match(await dialog.innerText(), /傳奇 → 大師 I/);
        await dialog.getByRole('button',{name:'護盾'}).click();
        await dialog.locator('.rank-up.guard').waitFor();
        assert.match(await dialog.innerText(), /保住 35 分/);
        await page.keyboard.press('Escape');
        await click('回競技場');
        await click('學期排位榜');
        await page.locator('.rank-line[aria-current]').waitFor();
        assert.ok(await page.getByText('第 4 名 / 共 6 人').isVisible());
        assert.ok(await page.getByText('再 1 分達到 金牌 III 積分門檻').isVisible());
        assert.equal(await page.getByText('更新排名').count(),0);
        assert.equal(await page.locator('.arena-career tbody tr').count(),7);
        assert.equal(await page.locator('.rank-board').evaluate(el=>el.scrollWidth<=el.clientWidth),true);
        await snap('board');
        await page.locator('.rank-line[aria-current]').scrollIntoViewIfNeeded();
        await snap('standings');
        await click('回競技場');
        await click('休閒賽');
        await page.locator('.pairing h1').filter({hasText:'休閒賽'}).waitFor();
        if (width === 390) {
            await page.locator('.entry-clock').getByText('3').waitFor();
            await page.evaluate(()=>{window.taps=[];});
        }
        await click('取消對戰');
        await click('排位賽');
        const search = page.locator('.pairing');
        await search.waitFor();
        const duration = await search.evaluate(el=>parseInt(el.style.getPropertyValue('--search-time')));
        assert.ok((duration>=2000 && duration<4000) || (duration>=5000 && duration<6000));
        const label = duration>=5000 ? '擴大搜尋中' : '挑選對手中';
        if (duration>=5000) {
            await page.waitForTimeout(3400);
            assert.doesNotMatch(await search.innerText(),/擴大搜尋中/);
        }
        await page.getByText('排位賽 · ' + label).waitFor();
        console.log(width,duration,label);
        await snap('pairing');
        await page.getByText('排位賽 · 配對成功').waitFor();
        const pairedAt = Date.now();
        await page.waitForTimeout(330);
        await snap('paired');
        const name = await page.locator('.pair-strip b').last().textContent();
        const clock=page.locator('.entry-clock');
        await clock.getByText('3').waitFor();
        assert.ok(Date.now()-pairedAt>=1300);
        await page.waitForTimeout(320);
        await snap('countdown');
        await clock.getByText('2').waitFor();
        await clock.getByText('1').waitFor();
        assert.equal(await page.locator('.duel-options').count(),0);
        await button('退出').waitFor();
        const taps = await page.evaluate(()=>window.taps);
        assert.equal(taps.length,3);
        assert.ok(taps[1]-taps[0]>=940 && taps[2]-taps[1]>=940);
        assert.ok((await page.locator('.duel-live > .duel-them').innerText()).includes(name));
        await click('退出');
        await dialog.waitFor();
        assert.equal(await dialog.evaluate(el=>el.matches(':modal') && el.scrollWidth<=el.clientWidth),true);
        await snap('quit');
        await page.keyboard.press('Escape');
        await click('退出');
        await page.keyboard.press('Tab');
        await button('確定退出').hover();
        await snap('quit-focus');
        await click('確定退出');
        await page.getByText(/中途退出.*排位 0 分/).waitFor();
        if (width !== 390) { await page.close(); continue; }
        // Simulate a completed game awaiting delivery, using the real transaction and UI.
        const send = async (id,won) => {
            await page.evaluate(async ({id,won}) => {
                const { auth } = await import('/scripts/duel-local.js');
                if (auth.currentUser.uid !== 'student-rank') throw Error('Not the isolated demo');
                const { semester } = await import('/src/utils/duel-ranks.js');
                const at = Date.now();
                const words = Array.from({length:10},(_,i)=>({id:'rank-'+i,word:'word'+i,chinese:'詞'+i}));
                const rows = words.map((target,i)=>({target, options:[target,...words.filter(w=>w!==target).slice(0,3)],
                    answer:target.id, rival:target.id, delay:won?5000:2000, elapsed:won?1000:7000}));
                const match = {id, seasonKey:semester(at).key, rows, at, timed:true, hero:26, opponent:1, rematch:false};
                sessionStorage.setItem('english-quest:unsaved-duel:student-rank',JSON.stringify(match));
            }, {id,won});
            await page.reload();
            await click('英雄競技場');
            await click('重試上場結算');
            await click('跳過動畫');
        };
        const state = () => page.evaluate(()=>JSON.parse(localStorage.getItem('english-quest-duel-v1-rank'))['users/student-rank']);
        await send('up',true);
        await page.locator('.rank-up.major').waitFor();
        await page.waitForTimeout(2300);
        await snap('promotion');
        await click('看答題回顧');
        await snap('recap');
        const first = await state();
        assert.equal(Object.values(first.duelSeasons)[0].score,2034);
        assert.equal(Object.values(first.duelSeasons)[0].shields,3);
        assert.equal(first.duelWallet.tickets,3);
        await send('up',true);
        assert.deepEqual((await state()).duelWallet, first.duelWallet);
        await send('loss',false);
        await page.locator('.rank-up.guard').waitFor();
        await page.waitForTimeout(1800);
        await snap('loss');
        assert.equal(Object.values((await state()).duelSeasons)[0].score,2034);
        assert.equal(Object.values((await state()).duelSeasons)[0].shields,2);
        await click('看答題回顧');
        await click('回競技場');
        await click('角色圖鑑');
        await button('肌肉鴨').scrollIntoViewIfNeeded();
        await snap('album');
        await click('肌肉鴨');
        await click('確認');
        await button('排位賽').waitFor();
        await snap('gold');
        assert.equal((await state()).duelWallet.hero,27);
        const beforeExit = await state();
        await click('排位賽');
        await click('退出');
        await snap('quit-gold');
        await click('繼續作答');
        await page.reload();
        await click('英雄競技場');
        await page.getByText('2,028 / 2,350').waitFor();
        const afterExit = await state();
        assert.equal(Object.values(afterExit.duelSeasons)[0].forfeits,2);
        assert.equal(Object.values(afterExit.duelSeasons)[0].shields,1);
        assert.deepEqual(afterExit.duelWallet,beforeExit.duelWallet);
        assert.equal(Object.keys(afterExit.arenaHistory).length,2);
        await click('學期排位榜');
        await page.locator('.rank-line[aria-current]').waitFor();
        await snap('board-gold');
        await send('last-shield',false);
        await page.locator('.rank-up.guard').waitFor();
        await send('last-shield',false);
        assert.equal(Object.values((await state()).duelSeasons)[0].shields,0);
        for (let i=1;i<=5;i++) await send('normal-loss-'+i,false);
        await page.locator('.rank-up.down').waitFor();
        await page.waitForTimeout(1850);
        await snap('demotion');
        assert.equal(Object.values((await state()).duelSeasons)[0].score,1998);
        await send('return-to-gold',true);
        await page.locator('.rank-up.up').waitFor();
        assert.equal(Object.values((await state()).duelSeasons)[0].shields,0);
        await page.close();
    }
    assert.deepEqual(errors,[]);
    console.log('Rank screens, modes, preview, promotion, lost receipt, deduction and equip passed.');
} finally { await browser.close(); }
