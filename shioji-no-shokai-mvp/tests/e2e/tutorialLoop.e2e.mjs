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

  // 最初はホーム。待機中の船から依頼板へ行き、チュートリアル依頼を開いて計画を確定する
  await assert.doesNotReject(page.locator('.home-headline').getByText('セレネ港で待機中').waitFor({ timeout: 5000 }));
  await page.getByRole('button', { name: '依頼板を見る', exact: true }).click();
  await page.locator('.fixed-contract-card button').first().click();
  await page.getByRole('button', { name: /^潮鳴号/ }).click();
  await page.getByRole('button', { name: '航海計画へ', exact: true }).click();
  await page.getByRole('button', { name: '最終確認へ', exact: true }).click();
  await page.getByRole('button', { name: 'この計画で受注を確定', exact: true }).click();

  // 受注すると「受注しました」のお知らせが出て、ホームへ戻り、船の行き先と到着予定が出る。出発前は取り消しボタンがある
  await assert.doesNotReject(page.locator('.toast').getByText('受注しました').waitFor({ timeout: 5000 }));
  await assert.doesNotReject(page.locator('.home-headline').getByText('積み込み中').waitFor({ timeout: 5000 }));
  assert.match(await page.locator('.home-eta').innerText(), /到着予定\s*(明日 )?\d{2}:\d{2}ごろ/);
  await assert.doesNotReject(page.getByRole('button', { name: '出発前に取り消す', exact: true }).waitFor({ timeout: 5000 }));
  const moneyAfterAccept = parseGold(await money.innerText());

  // 海図を広げると全画面の海図が開き、風・天候・気圧の層と時刻のつまみが出る。Esc で閉じる
  await page.getByRole('button', { name: '海図を広げる（風と予報）', exact: true }).click();
  const chart = page.getByRole('dialog', { name: '海図' });
  await assert.doesNotReject(chart.locator('[data-chart-ship="潮鳴号"]').waitFor({ timeout: 5000 }));
  for (const name of ['風', '天候', '気圧']) await assert.doesNotReject(chart.getByRole('button', { name: new RegExp(`${name}$`) }).waitFor({ timeout: 5000 }));
  assert.ok(Number(await chart.locator('[data-wind-lines]').getAttribute('data-wind-lines')) > 0, '風の流れが描かれていない');
  await assert.doesNotReject(chart.getByRole('slider').waitFor({ timeout: 5000 }));
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.chart-screen').count(), 0, 'Esc で海図が閉じない');

  // 船を出しているあいだ、依頼板の依頼はエラー表示ではなく「船が戻れば受けられます」
  await page.getByRole('button', { name: '依頼', exact: true }).click();
  await assert.doesNotReject(page.getByText('船が戻れば受けられます').first().waitFor({ timeout: 5000 }));
  assert.equal(await page.locator('.contract-acceptance-badge.is-unavailable').count(), 0, '受注不可の赤い表示が残っている');
  await page.getByRole('button', { name: 'ホーム', exact: true }).click();

  // デバッグ操作は折りたたんだ開発者メニューの中にある。荷卸完了まで進めると、自動で精算されて到着報告が出る
  await page.locator('.dev-panel > summary').click();
  const advance = page.getByRole('button', { name: 'デバッグ: 次の区切りへ進める' });
  const reportClose = page.getByRole('button', { name: '確認した', exact: true });
  for (let step = 0; step < 10 && !(await reportClose.isVisible()); step += 1) {
    if (await advance.isEnabled()) await advance.click();
    await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'));
    await page.waitForTimeout(1500); // 1秒ごとの時間経過で自動精算される
  }
  assert.ok(await reportClose.isVisible(), '到着報告が出なかった');
  assert.equal(await page.getByRole('button', { name: '精算する' }).count(), 0, '精算ボタンが残っている');

  // 到着報告：受取額だけ所持金が増えている（燃料の前払い残りも戻る）
  const finalText = await page.locator('.arrival-report-payout-value').innerText();
  const finalAmount = parseGold(finalText);
  assert.equal(finalAmount, 352, `受取額が想定と違う: ${finalText}`);
  assert.ok(parseGold(await money.innerText()) >= moneyAfterAccept + finalAmount, '所持金が増えていない');
  await reportClose.click();
  assert.equal(await reportClose.count(), 0);

  // 航海メモ：精算内訳が読め、Esc で閉じる
  await page.getByRole('button', { name: '船の詳細', exact: true }).click();
  await page.getByRole('button', { name: '航海メモ', exact: true }).click();
  await page.getByRole('dialog', { name: '航海メモ' }).getByRole('button', { name: /V\.01/ }).click();
  const memo = page.getByRole('dialog', { name: 'V.01' });
  await assert.doesNotReject(memo.getByText('352G').first().waitFor({ timeout: 5000 }));
  await page.keyboard.press('Escape');
  assert.equal(await page.getByRole('dialog').count(), 0, 'Esc で航海メモが閉じない');
  await page.getByRole('button', { name: '戻る', exact: true }).click();

  // 依頼板：次の依頼を受注できる状態に戻っている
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
