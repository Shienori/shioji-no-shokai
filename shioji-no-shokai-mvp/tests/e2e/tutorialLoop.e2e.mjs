// ブラウザでチュートリアル依頼を1周する確認。
// 受注 → 航海（デバッグ操作で時間を進める）→ 精算 → 依頼板に戻って次の依頼を受注できる、までを通常の画面操作で通す。
// 実行: npm run test:e2e
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('../../', import.meta.url));
const parseGold = (text) => Number(text.replace(/[^\d-]/g, ''));

const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
await server.listen();
const { port } = server.httpServer.address();
const browser = await chromium.launch();
const pageErrors = [];
try {
  const page = await browser.newPage();
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto(`http://127.0.0.1:${port}/`);

  const money = page.locator('header .money');
  const startMoney = parseGold(await money.innerText());

  // 依頼板：チュートリアル依頼を開いて計画を確定する
  await page.locator('.fixed-contract-card button').first().click();
  await page.getByRole('button', { name: /^潮鳴号/ }).click();
  await page.getByRole('button', { name: '航海計画へ', exact: true }).click();
  await page.getByRole('button', { name: '最終確認へ', exact: true }).click();
  await page.getByRole('button', { name: 'この計画で受注を確定', exact: true }).click();

  // 船団：デバッグ操作で荷卸完了まで進める
  const advance = page.getByRole('button', { name: 'デバッグ: 次の区切りへ進める' });
  const settleButton = page.getByRole('button', { name: '精算する', exact: true });
  for (let step = 0; step < 10 && !(await settleButton.isVisible()); step += 1) {
    await advance.click();
    await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'));
  }
  assert.ok(await settleButton.isVisible(), '荷卸完了まで進まなかった');

  // 精算画面：最終受取額だけ所持金が増える
  await settleButton.click();
  const finalText = await page.locator('.settlement-final-payout-value').innerText();
  const finalAmount = parseGold(finalText);
  assert.ok(finalAmount > 0, `最終受取額が0以下: ${finalText}`);
  const moneyBeforeSettle = parseGold(await money.innerText());
  await page.getByRole('button', { name: '精算する', exact: true }).click();
  await assert.doesNotReject(page.waitForFunction(
    (expected) => document.querySelector('header .money')?.textContent === `${expected}G`,
    moneyBeforeSettle + finalAmount,
    { timeout: 5000 },
  ));

  // 依頼板：次の依頼を受注できる状態に戻っている
  await page.getByRole('button', { name: '船団へ戻る', exact: true }).click();
  await page.getByRole('button', { name: '依頼', exact: true }).click();
  await page.getByRole('button', { name: 'アルデラ港', exact: true }).click(); // 船は到着港アルデラにいる
  await assert.doesNotReject(page.getByText('受注可能').first().waitFor({ timeout: 5000 }));
  assert.equal(await page.locator('.fixed-contract-card').count(), 0, 'チュートリアル依頼が残っている');

  assert.deepEqual(pageErrors, []);
  console.log(`ok: tutorial loop (start ${startMoney}G, reward ${finalAmount}G)`);
} finally {
  await browser.close();
  await server.close();
}
