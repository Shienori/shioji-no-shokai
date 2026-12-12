// ゲーム状態のストア。ルールは domain/、手順は state/ の各ファイルにあり、ここは呼び出しと保存だけを行う。
import { create } from "zustand";
import type { GameState, PortId, ShipId } from "../domain/types";
import type { ConfirmedPlanReview, PlanAcceptanceResult } from "../domain/voyage/confirmedPlanReview";
import { saveGame, type BrokenSaveRecord } from "../persistence/save";
import { claimActiveTab, createTabId, isActiveTab } from "../persistence/tabLock";
import { logError, logInfo } from "../debug/debugLog";
import { createInitialGameState, loadInitialGameState } from "./initialState";
import { advanceGameState } from "./clock";
import { acceptContractTransition } from "./acceptContract";
import { cancelContractTransition } from "./cancelContract";
import { markArrivalReportRead } from "./arrivalReport";
import { refuelTransition } from "./portRefuel";
import { diagnosticState, persist } from "./persist";
import { getActiveVoyage } from "../domain/voyage/assignment";

export type MainTab = "home" | "contracts" | "fleet";

/** 保存まわりの知らせ（画面上部の帯）。 */
export type SaveNotice =
  | { kind: "recovered"; record: BrokenSaveRecord }
  | { kind: "tickFailed"; reason: string };

const initialLoad = loadInitialGameState();
// 後から開いたタブが動く。前のタブは次の更新で止まる（保存を上書きし合わないため）。
const tabId = createTabId();
claimActiveTab(tabId);

interface GameStore {
  gameState: GameState;
  selectedContractId: string | null;
  selectedShipId: ShipId | null;
  activeTab: MainTab;
  saveNotice: SaveNotice | null;
  /** 別のタブで開かれたため、このタブは止まっている（更新も保存もしない）。 */
  otherTabActive: boolean;
  /** 止まっているタブで続ける：このタブを動かすタブにし、最新の保存を読み直す。 */
  resumeInThisTab: () => void;
  /** 1秒ごとの更新。失敗しても例外は外へ出さず、状態を変えずに saveNotice で知らせる（次の回で再試行）。 */
  tick: () => void;
  dismissSaveNotice: () => void;
  selectContract: (id: string | null) => void;
  selectShip: (shipId: ShipId | null) => void;
  setActiveTab: (tab: MainTab) => void;
  selectPort: (portId: PortId) => void;
  acceptContract: (
    offerId: string,
    shipId: string,
    selectedSpeedKnots: number,
    reviewedPlan: ConfirmedPlanReview,
  ) => PlanAcceptanceResult | void;
  cancelContract: (shipId: ShipId) => boolean;
  markArrivalReportRead: (voyageNumber: number) => void;
  /** 港で石炭を目標量まで補給する。保存に成功したときだけ状態を変える。 */
  refuelShip: (shipId: ShipId, targetTons?: number) => { ok: boolean; message: string };
  resetGame: () => void;
}

export const useGameStore = create<GameStore>((set, get) => {
  /** 別のタブが動いていれば、このタブを止めて true を返す。 */
  const blockedByOtherTab = (): boolean => {
    if (isActiveTab(tabId)) return false;
    if (!get().otherTabActive) {
      logInfo("tabLock", "別のタブで開かれたため、このタブを止めます");
      set({ otherTabActive: true, selectedContractId: null });
    }
    return true;
  };

  return {
    gameState: initialLoad.gameState,
    selectedContractId: null,
    selectedShipId: null,
    activeTab: "home",
    saveNotice: initialLoad.recovered ? { kind: "recovered", record: initialLoad.recovered } : null,
    otherTabActive: false,

    resumeInThisTab: () => {
      claimActiveTab(tabId);
      const reloaded = loadInitialGameState();
      set({
        gameState: reloaded.gameState,
        otherTabActive: false,
        selectedContractId: null,
        selectedShipId: null,
        saveNotice: reloaded.recovered ? { kind: "recovered", record: reloaded.recovered } : null,
      });
    },

    tick: () => {
      if (blockedByOtherTab()) return;
      const current = get().gameState;

      try {
        const next = advanceGameState(current, Date.now());

        persist(next, "tick");
        set({ gameState: next });
        if (get().saveNotice?.kind === "tickFailed") set({ saveNotice: null });

        const beforePhase = getActiveVoyage(current)?.phase;
        const afterPhase = getActiveVoyage(next)?.phase;
        if (beforePhase !== afterPhase) {
          logInfo("progressVoyageIfActive", "航海状態が変化", {
            before: beforePhase,
            after: afterPhase,
          });
        }
      } catch (error) {
        logError("tick", "自動更新失敗（状態は確定しません）", error, diagnosticState(current));
        const reason = error instanceof Error ? error.message : String(error);
        if (get().saveNotice?.kind !== "tickFailed") set({ saveNotice: { kind: "tickFailed", reason } });
      }
    },

    dismissSaveNotice: () => set({ saveNotice: null }),

    selectContract: (contractId) => set({ selectedContractId: contractId }),

    selectShip: (shipId) => set({ selectedShipId: shipId }),

    setActiveTab: (tab) => set({ activeTab: tab }),

    selectPort: (portId) =>
      set({ gameState: { ...get().gameState, selectedPortId: portId } }),

    acceptContract: (offerId, shipId, selectedSpeedKnots, reviewedPlan) => {
      if (blockedByOtherTab()) return;
      const current = get().gameState;

      logInfo("acceptContract", "受注を開始", { offerId, shipId, selectedSpeedKnots });

      try {
        const result = acceptContractTransition(
          current,
          { offerId, shipId, selectedSpeedKnots, reviewedPlan },
          Date.now(),
        );

        if (result.kind === "rejected") return;
        if (result.kind === "reviewRequired") return { kind: "reviewRequired", review: result.review };

        persist(result.next, "acceptContract");
        set({ gameState: result.next, selectedContractId: null });

        logInfo("acceptContract", "受注成功", {
          offerId,
          shipId,
          contractId: result.contractId,
          fuelPrepaidGold: result.fuelPrepaidGold,
        });

        return { kind: "accepted" };
      } catch (error) {
        logError("acceptContract", "受注失敗", error, {
          offerId,
          selectedSpeedKnots,
          ...diagnosticState(current),
        });
        throw error;
      }
    },

    cancelContract: (shipId) => {
      if (blockedByOtherTab()) return false;
      const current = get().gameState;
      try {
        const result = cancelContractTransition(current, shipId, Date.now());
        if (result.kind === "rejected") return false;
        persist(result.next, "cancelContract");
        set({ gameState: result.next });
        logInfo("cancelContract", "出発前に取り消し", {
          contractId: result.contractId,
          fuelRefundGold: result.fuelRefundGold,
          cancellationFee: result.cancellationFee,
        });
        return true;
      } catch (error) {
        logError("cancelContract", "取り消し失敗", error, diagnosticState(current));
        throw error;
      }
    },

    markArrivalReportRead: (voyageNumber) => {
      if (blockedByOtherTab()) return;
      const next = markArrivalReportRead(get().gameState, voyageNumber);
      persist(next, "markArrivalReportRead");
      set({ gameState: next });
    },

    refuelShip: (shipId, targetTons) => {
      if (blockedByOtherTab()) return { ok: false, message: "別のタブで開いているため、このタブでは補給できません" };
      const result = refuelTransition(get().gameState, shipId, targetTons);
      if (result.kind === "rejected") return { ok: false, message: result.message };
      try { saveGame(result.next); }
      catch { return { ok: false, message: "保存できなかったため補給していません。保存領域を確認してください" }; }
      set({ gameState: result.next });
      return { ok: true, message: `選択した目標量まで石炭を補給しました（${result.costGold}G）` };
    },

    resetGame: () => {
      if (blockedByOtherTab()) return;
      const next = createInitialGameState();

      saveGame(next);
      set({
        gameState: next,
        selectedContractId: null,
        selectedShipId: null,
        activeTab: "home",
        saveNotice: null,
      });
    },
  };
});
