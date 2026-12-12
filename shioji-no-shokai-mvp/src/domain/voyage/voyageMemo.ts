// 航海メモ（航海日誌の1行）の作成・更新。
import { getRouteById } from "../../data/routes";
import type { AcceptedContract, GameState, Ship, Voyage, VoyageMemo } from "../types";
import type { CargoLotSnapshot } from "../cargo/cargoLotUnits";
import type { SettlementResult } from "../settlement/settlement";
import { readCargoLotSnapshot } from "../cargo/lotContract";
import { getAcceptedContract, getActiveVoyage } from "./assignment";
import { GAME_TIME_MULTIPLIER } from "../../data/gameConstants";

export function findLatestMemoIndex(
  memos: VoyageMemo[],
  matches: (memo: VoyageMemo) => boolean,
): number {
  for (let index = memos.length - 1; index >= 0; index -= 1) {
    if (matches(memos[index])) return index;
  }

  return -1;
}

const formatCargoLabel = (snapshot: CargoLotSnapshot) =>
  `${snapshot.cargoName} ${snapshot.quantityLots}ロット`;

/** 進行中の航海メモに貨物スナップショットが無ければ補う。 */
export function preserveActiveMemoCargo(state: GameState): GameState {
  const contract = getAcceptedContract(state);
  const voyage = getActiveVoyage(state);

  if (!contract || !voyage || voyage.contractId !== contract.id) {
    return state;
  }

  const ship = state.ships.find((item) => item.id === voyage.shipId);

  if (!ship || ship.activeContractId !== contract.id) {
    return state;
  }

  const snapshot = readCargoLotSnapshot(contract);
  if (!snapshot) return state;

  const memoIndex = findLatestMemoIndex(
    state.voyageMemos,
    (memo) =>
      memo.contractId === contract.id &&
      memo.shipId === ship.id &&
      memo.acceptedAt === contract.acceptedAt &&
      memo.settlement === null && !memo.cancellation &&
      !memo.fuelDepletionReturn,
  );

  if (
    memoIndex < 0 ||
    Object.prototype.hasOwnProperty.call(state.voyageMemos[memoIndex], "cargoLotSnapshot")
  ) {
    return state;
  }

  return {
    ...state,
    voyageMemos: state.voyageMemos.map((memo, index) =>
      index === memoIndex
        ? {
            ...memo,
            cargoLabel: formatCargoLabel(snapshot),
            cargoLotSnapshot: { ...snapshot },
          }
        : memo,
    ),
  };
}

export function createVoyageMemo(params: {
  voyageNumber: number;
  contract: AcceptedContract;
  ship: Ship;
  routeLabel: string;
  cargoSnapshot: CargoLotSnapshot;
  acceptedAt: number;
  acceptedOperationTime: number;
  voyage: Voyage;
}): VoyageMemo {
  const { voyageNumber, contract, ship, routeLabel, cargoSnapshot } = params;
  return {
    voyageNumber,
    label: `V.${String(voyageNumber).padStart(2, "0")}`,
    contractId: contract.id,
    shipId: ship.id,
    shipName: ship.name,
    routeLabel,
    destinationPortId: getRouteById(contract.routeId).toPortId,
    ...(contract.consigneeId ? { consigneeId: contract.consigneeId } : {}),
    cargoLabel: formatCargoLabel(cargoSnapshot),
    cargoLotSnapshot: { ...cargoSnapshot },
    acceptedAt: params.acceptedAt,
    acceptedOperationTime: params.acceptedOperationTime,
    plannedEtaRealTime: params.voyage.forecastEtaRealTime,
    actualArrivalRealTime: null,
    etaDiffMinutes: null,
    settlement: null,
  };
}

/** 目的港に着いた現実の時刻（着いていなければ null）。 */
function getActualArrivalRealTime(voyage: Voyage): number | null {
  if (voyage.arrivedAt === null) return null;
  const value = voyage.departedRealTime + (voyage.arrivedAt - voyage.departedAt) / GAME_TIME_MULTIPLIER;
  return Number.isFinite(value) ? value : null;
}

/** 精算結果を、その依頼の未精算メモに書き込む。実到着時刻と予定との差もここで残す。 */
export function recordMemoSettlement(
  memos: VoyageMemo[],
  contract: AcceptedContract,
  voyage: Voyage,
  settlement: SettlementResult,
  settledAtRealTime: number,
): VoyageMemo[] {
  return memos.map((memo) =>
    memo.contractId === contract.id &&
    memo.shipId === voyage.shipId &&
    memo.acceptedAt === contract.acceptedAt &&
    memo.settlement === null &&
    !memo.cancellation
      ? {
          ...memo,
          ...arrivalFields(memo, voyage),
          settlement: {
            offeredReward: settlement.offeredReward,
            latePenalty: settlement.latePenalty,
            receivedReward: settlement.receivedReward,
            expenses: settlement.expenses,
            expense: settlement.expense,
            fuelCost: settlement.fuelCostGold,
            finalPayout: settlement.finalPayout,
            settledAtRealTime,
          },
          arrivalReportRead: false,
        }
      : memo,
  );
}

function arrivalFields(memo: VoyageMemo, voyage: Voyage): Pick<VoyageMemo, "actualArrivalRealTime" | "etaDiffMinutes"> {
  const actualArrivalRealTime = getActualArrivalRealTime(voyage);
  if (actualArrivalRealTime === null) return { actualArrivalRealTime: memo.actualArrivalRealTime, etaDiffMinutes: memo.etaDiffMinutes };
  return {
    actualArrivalRealTime,
    etaDiffMinutes: Math.round((actualArrivalRealTime - memo.plannedEtaRealTime) / 60_000),
  };
}
