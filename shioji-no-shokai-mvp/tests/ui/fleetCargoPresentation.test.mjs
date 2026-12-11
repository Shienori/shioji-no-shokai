import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
try {
  server = await createServer({ root: fileURLToPath(new URL('../../', import.meta.url)), server: { middlewareMode: true }, appType: 'custom' });
  const { getMemoCargoPresentation, getVoyageMemoStatus } = await server.ssrLoadModule('/src/ui/presenters/memoCargoPresentation.ts');
  const { getCargoLotById } = await server.ssrLoadModule('/src/data/cargoLots.ts');
  const { createCargoLotSnapshot } = await server.ssrLoadModule('/src/domain/cargo/cargoLotUnits.ts');
  const { initialShip } = await server.ssrLoadModule('/src/data/ships.ts');
  const { tutorialWheatContract } = await server.ssrLoadModule('/src/data/contracts.ts');
  const { FleetPanel } = await server.ssrLoadModule('/src/ui/fleet/FleetPanel.tsx');
  const { ShipDesignPanel } = await server.ssrLoadModule('/src/ui/fleet/ShipDesignPanel.tsx');
  const contract = { ...tutorialWheatContract, id: 'accepted_test', quantity: 4, acceptedAt: 123, deadlineAt: 1792599200000, cargoLotSnapshot: createCargoLotSnapshot(getCargoLotById('cargo_wheat'), 4) };
  const voyage = { shipId: initialShip.id, contractId: contract.id, phase: 'loading', loadingStartedAt: 0, loadingCompletedAt: 120000, estimatedArrivalAt: 1000000 };
  const memo = { contractId: contract.id, shipId: initialShip.id, acceptedAt: 123, cargoLabel: '保存済みラベル', settlement: null };
  const old = getMemoCargoPresentation(memo, null, null);
  assert.equal(old.label, memo.cargoLabel);
  assert.equal(old.weightLabel, '未記録');
  assert.equal(old.volumeLabel, '未記録');
  assert.ok(old.sourceLabel.includes('換算しません'));
  const active = getMemoCargoPresentation(memo, contract, voyage);
  assert.equal(active.label, '袋詰め小麦 4ロット');
  assert.equal(active.weightLabel, '4.00t');
  assert.equal(active.volumeLabel, '6.00m³');
  assert.equal(getMemoCargoPresentation(memo, contract, { ...voyage, shipId: 'other' }).weightLabel, '未記録');
  const stored = { ...memo, cargoLotSnapshot: structuredClone(contract.cargoLotSnapshot) };
  assert.equal(getMemoCargoPresentation(stored, null, null).weightLabel, '4.00t');
  assert.equal(getMemoCargoPresentation({ ...stored, cargoLotSnapshot: null }, contract, voyage).weightLabel, '確認不可');
  assert.equal(getVoyageMemoStatus(memo, voyage), '積込中');
  assert.equal(getVoyageMemoStatus(memo, { ...voyage, phase: 'completed' }), '精算待ち');
  assert.equal(getVoyageMemoStatus({ ...memo, settlement: {} }, null), '精算済み');
  assert.equal(getVoyageMemoStatus({ ...memo, fuelDepletionReturn: { reason: 'fuel_depleted' } }, null), '契約破棄（燃料切れ）');
  assert.equal(getVoyageMemoStatus(memo, null), '記録済み（終了状態未記録）');
  const before = JSON.stringify({ memo, contract, voyage });
  // 現行仕様：船団カードは貨物を表示しない（貨物は船詳細・依頼画面で表示）。状態と航路のみ確認する
  const html = renderToStaticMarkup(createElement(FleetPanel, { ships: [initialShip], voyage, contract, operationTime: 0, onSelectShip: () => {}, onOpenSettlement: () => {} }));
  assert.ok(html.includes(initialShip.name));
  assert.ok(html.includes('積込中'));
  assert.equal(html.includes('4ロット'), false);
  const design = renderToStaticMarkup(createElement(ShipDesignPanel, { shipId: initialShip.id }));
  assert.ok(design.includes('受注できる貨物は10t・12m³まで'));
  assert.equal(JSON.stringify({ memo, contract, voyage }), before);
  console.log(JSON.stringify({ result: 'passed', checks: ['fleet card renders status without cargo', 'memo missing units not reconstructed', 'active contract reference and stored snapshot distinguished', 'cancellation status not settlement pending', 'design copy matches active capacity', 'presentation leaves inputs unchanged'] }, null, 2));
} finally {
  if (server) await server.close();
}
