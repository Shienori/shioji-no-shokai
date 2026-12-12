import type { GameState, SaveData } from "../domain/types";
import { SAVE_KEY, SAVE_VERSION } from "../data/gameConstants";
import { assertSaveShape, dropUnknownOffers } from "./saveShape";

/** 読めなかった保存データの退避先（最後の1件だけ残す）。 */
export const BROKEN_SAVE_KEY = "shioji-no-shokai:save:broken";

export interface BrokenSaveRecord { quarantinedAt: number; reason: string; raw: string; }

export function saveGame(state: GameState): void {
  // 保存のたびに航海を計算し直すことはしない（形と参照先だけ確かめる）。
  assertSaveShape(state);
  const saveData: SaveData = { version: SAVE_VERSION, savedAtRealTime: Date.now(), gameState: state };
  localStorage.setItem(SAVE_KEY, JSON.stringify(saveData));
}

export function loadGame(): GameState | null {
  // 現在の版（v13、湾の海図）のキーだけを読む。v12 以前のデータは読まず、消しもしない（新規開始になる）。
  const raw = localStorage.getItem(SAVE_KEY);
  if (!raw) return null;
  let parsed: SaveData;
  try { parsed = JSON.parse(raw) as SaveData; } catch {
    throw new Error("保存データを解析できません。");
  }
  if (!parsed || parsed.version !== SAVE_VERSION || !parsed.gameState || !Number.isFinite(parsed.savedAtRealTime)) {
    throw new Error("保存形式を確認できません。");
  }
  // 形と参照先だけ確かめる。航海の中身は保存された値を信じる（データを直しても航海中のセーブを読めるように）。
  assertSaveShape(parsed.gameState);
  const gameState = dropUnknownOffers(parsed.gameState);
  return { ...gameState, voyageMemos: gameState.voyageMemos ?? [] };
}

/** 読めなかった保存データを退避する。元のキーは次の保存で新しいゲームに置き換わる。 */
export function quarantineSave(reason: string, now = Date.now()): BrokenSaveRecord | null {
  const raw = localStorage.getItem(SAVE_KEY);
  if (raw === null) return null;
  const record: BrokenSaveRecord = { quarantinedAt: now, reason, raw };
  // 退避先に書けなくても（容量不足など）、呼び出し側が record を持っていれば書き出せる。
  try { localStorage.setItem(BROKEN_SAVE_KEY, JSON.stringify(record)); } catch { /* 書き出しで残す */ }
  return record;
}

export function readBrokenSave(): BrokenSaveRecord | null {
  const raw = localStorage.getItem(BROKEN_SAVE_KEY);
  if (!raw) return null;
  try { return JSON.parse(raw) as BrokenSaveRecord; } catch { return null; }
}

/** 書き出し用：今の保存データと、退避した保存データをまとめた文字列（JSON）。 */
export function exportSaveData(now = Date.now(), broken: BrokenSaveRecord | null = readBrokenSave()): string {
  return JSON.stringify({
    exportedAt: new Date(now).toISOString(),
    saveKey: SAVE_KEY,
    current: localStorage.getItem(SAVE_KEY),
    broken,
  }, null, 2);
}
