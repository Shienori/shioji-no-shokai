// 読めない保存データは退避して新しく始め、画面に知らせを出す。1秒ごとの更新が失敗しても例外を外へ出さない。
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, String(value)), removeItem: (key) => storage.delete(key) } });

let server;
try {
  server = await createServer({ root: fileURLToPath(new URL('../../', import.meta.url)), server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
  const load = (name) => server.ssrLoadModule(`/src/${name}.ts`);
  const { SAVE_KEY, SAVE_VERSION } = await load('data/gameConstants');
  const { BROKEN_SAVE_KEY, exportSaveData, saveGame, loadGame } = await load('persistence/save');
  const { createInitialGameState, loadInitialGameState } = await load('state/initialState');
  const now = Date.UTC(2026, 11, 12, 9);

  // 保存がなければ新規開始、知らせなし
  assert.equal(loadInitialGameState(now).recovered, null);

  // 壊れた JSON → 退避して新規開始
  storage.set(SAVE_KEY, '{broken');
  let result = loadInitialGameState(now);
  assert.equal(result.recovered.raw, '{broken');
  assert.equal(JSON.parse(storage.get(BROKEN_SAVE_KEY)).raw, '{broken');
  assert.equal(result.gameState.money, createInitialGameState(now).money);

  // 今のデータにない港を指す保存 → 退避
  const unknownPort = createInitialGameState(now); unknownPort.selectedPortId = 'port_unknown';
  storage.set(SAVE_KEY, JSON.stringify({ version: SAVE_VERSION, savedAtRealTime: now, gameState: unknownPort }));
  assert.ok(loadInitialGameState(now).recovered.reason.includes('selectedPortId'));

  // 依頼板の消えた依頼は外して読み込む（退避しない）
  const staleOffer = createInitialGameState(now);
  staleOffer.portOffers.port_selene = [...staleOffer.portOffers.port_selene, { ...staleOffer.portOffers.port_selene[0], id: 'gone', templateId: 'contract_removed' }];
  saveGame(staleOffer);
  result = loadInitialGameState(now);
  assert.equal(result.recovered, null);
  assert.ok(!result.gameState.portOffers.port_selene.some((offer) => offer.id === 'gone'));
  assert.equal(loadGame().portOffers.port_selene.length, staleOffer.portOffers.port_selene.length - 1);

  // 書き出しには今の保存と退避した保存の両方が入る
  const exported = JSON.parse(exportSaveData(now));
  assert.equal(exported.saveKey, SAVE_KEY);
  assert.ok(exported.current.includes('"version"'));
  assert.ok(exported.broken.raw.includes('port_unknown'));

  // 起動時に退避したら、ストアに「読み込めなかった」知らせが出る
  storage.set(SAVE_KEY, '{broken');
  const { useGameStore: store } = await load('state/gameStore');
  assert.equal(store.getState().saveNotice.kind, 'recovered');
  store.getState().dismissSaveNotice();
  assert.equal(store.getState().saveNotice, null);

  // 更新が失敗しても例外は外へ出ず、状態はそのまま、知らせが出る。直れば知らせは消える。
  const good = store.getState().gameState;
  const broken = { ...good, selectedPortId: 'port_unknown' };
  store.setState({ gameState: broken });
  assert.doesNotThrow(() => store.getState().tick());
  assert.equal(store.getState().gameState, broken);
  assert.equal(store.getState().saveNotice.kind, 'tickFailed');
  store.setState({ gameState: good });
  store.getState().tick();
  assert.equal(store.getState().saveNotice, null);

  console.log('Save recovery and tick failure notice: passed.');
} finally { if (server) await server.close(); }
