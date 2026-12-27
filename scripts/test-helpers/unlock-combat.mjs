export async function unlockCombat(page) {
    await page.getByRole('button', { name: '英雄競技場', exact: true }).click({ clickCount: 3 });
    await page.getByLabel('請輸入密碼', { exact: true }).and(page.locator('input')).fill('1999');
    await page.getByRole('dialog').getByRole('button', { name: '確認', exact: true }).click();
}
