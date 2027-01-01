// Run with the local duel preview (npm run dev:duel) and Playwright.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({channel:'chrome'});
try {
    for (const [width,height,colorScheme] of [[320,480,'light'],[390,844,'dark'],[1280,800,'light']]) {
        const page = await browser.newPage({viewport:{width,height}, colorScheme});
        page.setDefaultTimeout(5000);
        await page.goto('http://127.0.0.1:5186/?student=blue');
        await page.locator('.duel-banner').click();
        const nav = page.getByRole('navigation',{name:'競技場功能'});
        const names = ['排位榜','任務','圖鑑','更多'];
        for (const name of [...names, names[0]]) {
            const button = nav.getByRole('button',{name});
            await button.click();
            await nav.locator('[aria-current="page"]').waitFor();
            assert.equal(await button.getAttribute('aria-current'),'page');
            assert.deepEqual(await nav.getByRole('button').allTextContents(),names);
            assert.equal(await page.locator('.duel').evaluate(el=>el.scrollTop),0,name);
            if (name==='圖鑑') await page.locator('.duel').evaluate(el=>el.scrollTop=el.scrollHeight);
            await button.hover();
            if (name==='任務') {
                await page.keyboard.press('Shift+Tab');
                await page.keyboard.press('Tab');
                assert.ok(await button.evaluate(el=>el.matches(':focus-visible')));
            }
            assert.ok(await nav.evaluate(el=>{
                const box=el.getBoundingClientRect();
                const frame=el.closest('.duel').getBoundingClientRect();
                return box.bottom<=innerHeight && Math.abs(box.bottom-frame.bottom)<2 &&
                    [...el.children].every(btn=>{
                        const r=btn.getBoundingClientRect();
                        return r.height>=44 && btn.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
                    });
            }),width+' '+name);
            await page.screenshot({path:'outputs/nav-'+width+'-'+names.indexOf(name)+'.png'});
        }
        await page.close();
        console.log(width,'OK');
    }
} finally { await browser.close(); }
