// ゲーム状態のストア。ルールは domain/、手順は state/ の各ファイルにあり、ここは呼び出しと保存だけを行う。
import { create } from "zustand";
import type { GameState, PortId, ShipId } from "../domain/types";
import type { ConfirmedPlanReview, PlanAcceptanceResult } from "../domain/voyage/confirmedPlanReview";
import { saveGame } from "../persistence/save";
import { logError, logInfo } from "../debug/debugLog";
import { createInitialGameState, loadInitialGameState } from "./initialState";
import { advanceGameState } from "./clock";
import { acceptContractTransition } from "./acceptContract";
import { settleContractTransition } from "./settleContract";
import { diagnosticState, persist } from "./persist";
import { getActiveVoyage } from "../domain/voyage/assignment";

export type MainTab = "contracts" | "fleet" | "chart";

interface GameStore {
  gameState: GameState;
  selectedContractId: string | null;
  selectedShipId: ShipId | null;
  activeTab: MainTab;
  tick: () => void;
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
  settleContract: () => void;
  resetGame: () => void;
}

export const useGameStore = create<GameStore>((set, get) => ({
  gameState: loadInitialGameState(),
  selectedContractId: null,
  selectedShipId: null,
  activeTab: "contracts",

  tick: () => {
    const current = get().gameState;

    try {
      const next = advanceGameState(current, Date.now());

      persist(next, "tick");
      set({ gameState: next });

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
      throw error;
    }
  },

  selectContract: (contractId) => set({ selectedContractId: contractId }),

  selectShip: (shipId) => set({ selectedShipId: shipId }),

  setActiveTab: (tab) => set({ activeTab: tab }),

  selectPort: (portId) =>
    set({ gameState: { ...get().gameState, selectedPortId: portId } }),

  acceptContract: (offerId, shipId, selectedSpeedKnots, reviewedPlan) => {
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

  settleContract: () => {
    const current = get().gameState;

    logInfo("settleContract", "精算を開始", { ...diagnosticState(current) });

    try {
      const result = settleContractTransition(current);
      if (result.kind === "rejected") return;

      persist(result.next, "settleContract");
      set({ gameState: result.next });

      logInfo("settleContract", "精算成功", {
        contractId: result.contractId,
        finalPayout: result.finalPayout,
        money: result.next.money,
      });
    } catch (error) {
      logError("settleContract", "精算失敗", error, diagnosticState(current));
      throw error;
    }
  },

  resetGame: () => {
    const next = createInitialGameState();

    saveGame(next);
    set({
      gameState: next,
      selectedContractId: null,
      selectedShipId: null,
      activeTab: "contracts",
    });
  },
}));
