// 同じ端末で2つ目のタブを開くと、前のタブは止まり（更新・保存・操作をしない）、「このタブで続ける」で戻れる。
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
  const { SAVE_KEY } = await load('data/gameConstants');
  const { ACTIVE_TAB_KEY, claimActiveTab, isActiveTab } = await load('persistence/tabLock');
  const { useGameStore: store } = await load('state/gameStore');

  // 開いたタブが動かすタブになる
  const myTab = JSON.parse(storage.get(ACTIVE_TAB_KEY)).tabId;
  assert.ok(isActiveTab(myTab));
  store.getState().tick();
  assert.equal(store.getState().otherTabActive, false);
  const savedByMe = storage.get(SAVE_KEY);
  assert.ok(savedByMe);

  // 記録がない・壊れているときは動かしてよい
  storage.delete(ACTIVE_TAB_KEY); assert.ok(isActiveTab('anything'));
  storage.set(ACTIVE_TAB_KEY, '{broken'); assert.ok(isActiveTab('anything'));
  claimActiveTab(myTab);

  // 別のタブが開かれ、そのタブが保存した
  claimActiveTab('other-tab');
  storage.set(SAVE_KEY, savedByMe.replace(/"money":\d+/, '"money":777'));
  const otherSave = storage.get(SAVE_KEY);
  const before = store.getState().gameState;
  store.getState().tick();
  assert.equal(store.getState().otherTabActive, true);
  assert.equal(store.getState().gameState, before, '止まったタブは状態を進めない');
  assert.equal(storage.get(SAVE_KEY), otherSave, '止まったタブは保存しない');
  // 操作も受け付けない
  assert.equal(store.getState().cancelContract(store.getState().gameState.ships[0].id), false);
  assert.equal(store.getState().refuelShip(store.getState().gameState.ships[0].id, 1).ok, false);
  store.getState().resetGame();
  assert.equal(storage.get(SAVE_KEY), otherSave);

  // このタブで続ける：最新の保存（もう一方のタブの分）を読み直して動き出す
  store.getState().resumeInThisTab();
  assert.equal(JSON.parse(storage.get(ACTIVE_TAB_KEY)).tabId, myTab);
  assert.equal(store.getState().otherTabActive, false);
  assert.equal(store.getState().gameState.money, 777);
  store.getState().tick();
  assert.equal(store.getState().otherTabActive, false);
  assert.match(storage.get(SAVE_KEY), /"money":777/);

  console.log('Tab lock: the newer tab wins and the older tab stops saving: passed.');
} finally { if (server) await server.close(); }
