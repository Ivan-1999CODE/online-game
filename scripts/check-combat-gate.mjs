// Run with npm run dev:duel. Use fresh browser contexts without any saved games.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { unlockCombat } from './test-helpers/unlock-combat.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
try {
    for (const [width, height, colorScheme] of [[390, 844, 'dark'], [320, 568, 'light'], [1280, 800, 'light']]) {
        const page = await browser.newPage({ viewport: { width, height }, colorScheme, hasTouch: width < 500 });
        page.setDefaultTimeout(6000);
        page.setDefaultNavigationTimeout(20000);
        page.on('pageerror', e => errors.push(e.message));
        await page.route('**/*', r => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
        const shot = name => page.screenshot({ path: 'outputs/player-view/' + width + '-' + name + '.png' });
        const title = page.getByRole('button', { name: '英雄競技場', exact: true });
        const tap = () => width < 500 ? title.tap() : title.click();
        const dialog = page.getByRole('dialog');
        const input = dialog.locator('input');
        const confirm = dialog.getByRole('button', { name: '確認' });
        const lobby = async () => {
            await title.waitFor();
            await page.getByRole('button', { name: /休閒賽/ }).waitFor();
            assert.equal(await page.getByText(/即時切磋|好友對戰/).count(), 0);
            assert.equal(await dialog.count(), 0);
        };
        await page.goto('http://127.0.0.1:5186/');
        await page.locator('.duel-banner').click();
        await lobby();
        await shot('locked');
        await tap();
        await lobby();
        await tap();
        await lobby();
        if (width === 390) {
            await page.waitForTimeout(2100);
            await tap();
            await lobby();
            await tap();
            await lobby();
        }
        await tap();
        await input.waitFor();
        assert.ok(await input.evaluate(el => el === document.activeElement));
        assert.ok(await confirm.isDisabled());
        await shot('prompt');
        await input.fill('1234');
        await confirm.hover();
        await shot('hover');
        await confirm.click();
        await dialog.getByRole('alert').waitFor();
        assert.equal(await input.inputValue(), '');
        assert.ok(await dialog.evaluate(el => el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth));
        await shot('wrong');
        await input.press('Escape');
        await lobby();
        await title.click({ clickCount: 3 });
        await input.fill('1999');
        await input.press('Control+a');
        await shot('selected');
        await input.press('Tab');
        await shot('keyboard');
        await dialog.getByRole('button', { name: '取消' }).click();
        await lobby();
        await title.click({ clickCount: 3 });
        assert.equal(await input.inputValue(), '');
        await input.fill('1999');
        await input.press('Enter');
        await page.locator('.combat-setup').waitFor();
        await page.getByRole('button', { name: '競技場', exact: true }).click();
        await lobby();
        await page.goto('http://127.0.0.1:5186/?combat&friends&student=blue&room=123456');
        await lobby();
        await page.reload();
        await lobby();
        await unlockCombat(page);
        assert.equal(await page.getByLabel('房號').inputValue(), '123456');
        await page.close();
        console.log(width, colorScheme, 'OK');
    }
    assert.deepEqual(errors, []);
} finally { await browser.close(); }
