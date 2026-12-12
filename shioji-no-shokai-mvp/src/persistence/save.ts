import type { GameState, SaveData } from "../domain/types";
import { SAVE_KEY, SAVE_VERSION } from "../data/gameConstants";
import { assertValidPlannedSave } from "./plannedSaveValidation";
import { getActiveVoyage } from "../domain/voyage/assignment";

export function saveGame(state: GameState): void {
  assertValidPlannedSave(state);
  const saveData: SaveData = { version: SAVE_VERSION, savedAtRealTime: Date.now(), gameState: state };
  localStorage.setItem(SAVE_KEY, JSON.stringify(saveData));
}

export function loadGame(): GameState | null {
  // 現在の版（v11、1マス20海里）のキーだけを読む。v10 以前のデータは読まず、消しもしない（新規開始になる）。
  const raw = localStorage.getItem(SAVE_KEY);
  if (!raw) return null;
  let parsed: SaveData;
  try { parsed = JSON.parse(raw) as SaveData; } catch {
    throw new Error("保存データを解析できません。既存データを保護するため読込を停止しました。");
  }
  if (!parsed || parsed.version !== SAVE_VERSION || !parsed.gameState || !Number.isFinite(parsed.savedAtRealTime)) {
    throw new Error("保存形式を確認できません。既存データを保護するため読込を停止しました。");
  }
  const { gameState } = parsed;
  // 航海は確定計画航海のみ。計画のない旧方式の航海は読み込まない（移行・やり直しもしない）。
  const activeVoyage = Array.isArray(gameState.assignments) ? getActiveVoyage(gameState) : null;
  if (activeVoyage && activeVoyage.plannedNavigation === undefined) {
    throw new Error("旧方式の航海を含む保存データは読み込めません。既存データを保護するため読込を停止しました。");
  }
  // Do not migrate, regenerate fuel/forecast, reset progress or silently start over.
  assertValidPlannedSave(gameState);
  return { ...gameState, voyageMemos: gameState.voyageMemos ?? [] };
}
