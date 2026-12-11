import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

let server;
try {
  server = await createServer({ root: fileURLToPath(new URL('../../../', import.meta.url)), server: { middlewareMode: true }, appType: 'custom' });
  const { cargoLots, getCargoLotById } = await server.ssrLoadModule('/src/data/cargoLots.ts');
  const { CARGO_LOT_DATA_VERSION, calculateCargoLotRequirements, createCargoLotSnapshot } = await server.ssrLoadModule('/src/domain/cargo/cargoLotUnits.ts');
  // 2026-12-11 確定の13品目（1ロットあたりの t・m³）。値打ち・荷役時間は data/cargoLots.ts の案。
  const expected = [
    ['cargo_wheat', 1, 1.5, 4, 6, 8, 300, 30000],
    ['cargo_wine', 0.5, 1, 4, 8, 12, 400, 45000],
    ['cargo_dried_fish', 0.5, 1, 4, 8, 12, 250, 30000],
    ['cargo_farm_tools', 1, 1.5, 3, 6, 8, 800, 35000],
    ['cargo_axes_saws', 0.5, 1, 4, 8, 12, 600, 30000],
    ['cargo_ship_nails', 1, 0.5, 4, 7, 10, 700, 35000],
    ['cargo_salt', 1, 1, 4, 7, 10, 150, 30000],
    ['cargo_spices', 0.5, 1.5, 2, 5, 8, 1500, 45000],
    ['cargo_tableware', 0.5, 2, 2, 4, 6, 600, 45000],
    ['cargo_silk', 0.5, 1.5, 2, 5, 8, 2000, 40000],
    ['cargo_planks', 1, 2, 2, 4, 6, 120, 25000],
    ['cargo_beams', 1.5, 2.5, 2, 3, 4, 180, 30000],
    ['cargo_charcoal', 0.5, 2, 2, 4, 6, 80, 25000],
  ];
  assert.equal(cargoLots.length, 13);
  assert.equal(new Set(cargoLots.map(lot => lot.id)).size, 13);
  // どの品目も潮鳴号（10t・12m³）に「大」の数量まで積める
  for (const [id, weight, volume, , , large] of expected) {
    assert.ok(weight * large <= 10 && volume * large <= 12, `${id} large ${large}`);
  }
  for (const [id, weight, volume, small, standard, large, price, time] of expected) {
    const lot = getCargoLotById(id);
    assert.equal(lot.dataVersion, CARGO_LOT_DATA_VERSION);
    assert.equal(lot.transportUnitLabel, 'ロット');
    assert.ok(lot.packagingLabel.length > 0);
    assert.equal(lot.weightTonsPerLot, weight);
    assert.equal(lot.volumeM3PerLot, volume);
    assert.deepEqual(lot.initialLotQuantities, { small, standard, large });
    assert.equal(lot.unitPrice, price);
    assert.equal(lot.loadingTimeMsPerLot, time);
    assert.equal(lot.unloadingTimeMsPerLot, time);
    for (const quantity of [small, standard, large]) {
      const totals = calculateCargoLotRequirements(lot, quantity);
      assert.equal(totals.totalWeightTons, weight * quantity);
      assert.equal(totals.totalVolumeM3, volume * quantity);
      assert.equal(totals.cargoValue, price * quantity);
      assert.equal(totals.loadingDurationMs, time * quantity);
      assert.equal(totals.unloadingDurationMs, time * quantity);
    }
  }
  assert.deepEqual(calculateCargoLotRequirements(getCargoLotById('cargo_wheat'), 4), {
    totalWeightTons: 4, totalVolumeM3: 6, cargoValue: 1200, loadingDurationMs: 120000, unloadingDurationMs: 120000,
  });
  const source = structuredClone(getCargoLotById('cargo_wheat'));
  const snapshot = createCargoLotSnapshot(source, 4);
  source.weightTonsPerLot = 99;
  assert.equal(snapshot.weightTonsPerLot, 1);
  assert.equal(snapshot.totalWeightTons, 4);
  assert.equal(snapshot.quantityLots, 4);
  assert.equal(snapshot.dataVersion, CARGO_LOT_DATA_VERSION);
  assert.deepEqual(JSON.parse(JSON.stringify(snapshot)), snapshot);
  for (const quantity of [0, -1, 1.5, NaN, Infinity, null, '4', Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => calculateCargoLotRequirements(getCargoLotById('cargo_wheat'), quantity));
  }
  for (const field of ['weightTonsPerLot', 'volumeM3PerLot', 'loadingTimeMsPerLot', 'unloadingTimeMsPerLot']) {
    for (const value of [0, -1, NaN, Infinity]) {
      assert.throws(() => calculateCargoLotRequirements({ ...getCargoLotById('cargo_wheat'), [field]: value }, 1));
    }
  }
  assert.throws(() => calculateCargoLotRequirements({ ...getCargoLotById('cargo_wheat'), dataVersion: 'unknown' }, 1));
  assert.throws(() => calculateCargoLotRequirements({ ...getCargoLotById('cargo_wheat'), unitPrice: -1 }, 1));
  assert.throws(() => calculateCargoLotRequirements({ ...getCargoLotById('cargo_wheat'), weightTonsPerLot: Number.MAX_VALUE }, 2));
  assert.throws(() => getCargoLotById('unknown'));
  assert.equal(getCargoLotById('cargo_wheat').weightTonsPerLot, 1);
  console.log(JSON.stringify({ result: 'passed', checks: ['all thirteen approved cargo definitions and quantity presets', 'weight volume value and handling totals', 'snapshot independence and JSON serialization', 'invalid quantity version and overflow rejection'] }, null, 2));
} finally {
  if (server) await server.close();
}
