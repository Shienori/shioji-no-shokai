// 依頼の受注：確定計画を再検証し、航海・前払・航海メモ・依頼板の補充をまとめて行う。
import type { ContractTemplate, GameState, Ship, Voyage } from "../domain/types";
import { getContractTemplateById, tutorialWheatContract } from "../data/contracts";
import { getPortById } from "../data/ports";
import { getRouteById } from "../data/routes";
import { getPortHexId } from "../data/map/hexMap";
import { SAVE_VERSION } from "../data/gameConstants";
import { createConfirmedPlanVoyage } from "../domain/voyage/confirmedPlanVoyage";
import { createConfirmedPlanReview } from "../domain/voyage/confirmedPlanReview";
import type { ConfirmedPlanReview } from "../domain/voyage/confirmedPlanReview";
import { calculatePlannedFuelPrepayment } from "../domain/voyage/fuelPrepayment";
import { createVoyageMemo } from "../domain/voyage/voyageMemo";
import { isSelectedSpeedWithinLimits } from "../domain/ship/voyageSpeedValidation";
import { readCargoLotSnapshot } from "../domain/cargo/lotContract";
import {
  calculateContractSchedule,
  calculateTemplateOfferedReward,
  createAcceptedContract,
} from "../domain/contract/contractSchedule";
import { evaluateContractAcceptance } from "../domain/contract/contractAcceptance";
import { replenishAcceptedOffer } from "../domain/contract/offerBoard";
import { logDebug, logError, logWarn } from "../debug/debugLog";
import { diagnosticState } from "./persist";

export interface AcceptContractRequest {
  offerId: string;
  shipId: string;
  selectedSpeedKnots: number;
  reviewedPlan: ConfirmedPlanReview;
}

export type AcceptContractTransition =
  | { kind: "rejected" }
  | { kind: "reviewRequired"; review: ConfirmedPlanReview }
  | { kind: "accepted"; next: GameState; contractId: string; fuelPrepaidGold: number };

const rejected = (message: string, details?: unknown): AcceptContractTransition => {
  logWarn("acceptContract", message, details);
  return { kind: "rejected" };
};

export function acceptContractTransition(
  current: GameState,
  request: AcceptContractRequest,
  now: number,
): AcceptContractTransition {
  const { offerId, shipId, selectedSpeedKnots: speed, reviewedPlan } = request;

  if (current.acceptedContract || current.activeVoyage) {
    return rejected("進行中の航海があるため受注できません", diagnosticState(current));
  }

  const isTutorial = offerId === tutorialWheatContract.id;
  const offeredContract = isTutorial
    ? undefined
    : (current.portOffers[current.selectedPortId] ?? []).find((offer) => offer.id === offerId);

  if (!isTutorial && !offeredContract) {
    return rejected("対象の依頼が見つかりません", { offerId, selectedPortId: current.selectedPortId });
  }

  let template: ContractTemplate;
  try {
    template = isTutorial ? tutorialWheatContract : getContractTemplateById(offeredContract!.templateId);
  } catch (error) {
    logError("acceptContract", "依頼テンプレートの取得に失敗", error, { offerId, templateId: offeredContract?.templateId });
    return { kind: "rejected" };
  }

  if (!isTutorial && template.id === tutorialWheatContract.id) {
    return rejected("チュートリアル依頼は通常受注できません", { offerId });
  }

  const ship = current.ships.find((item) => item.id === shipId);
  if (!ship) return rejected("対象の船が見つかりません", { shipId });

  if (
    !Number.isSafeInteger(ship.cruisingSpeedKnots) ||
    ship.cruisingSpeedKnots <= 0 ||
    !Number.isSafeInteger(ship.maxSpeedKnots) ||
    !isSelectedSpeedWithinLimits(ship, speed)
  ) {
    return rejected("速度条件を満たしていません", {
      shipId,
      speed,
      cruisingSpeedKnots: ship.cruisingSpeedKnots,
      maxSpeedKnots: ship.maxSpeedKnots,
    });
  }

  const acceptance = evaluateContractAcceptance(template, ship, current, now, offeredContract?.id);
  if (!acceptance.canAccept) {
    return rejected("受注条件を満たしていません", { offerId, shipId, reason: acceptance.reason });
  }

  const route = getRouteById(template.routeId);
  const deadlineAt = isTutorial
    ? calculateContractSchedule(template, route, now).deadlineAt
    : offeredContract!.deadlineAt;

  if (
    !reviewedPlan ||
    SAVE_VERSION !== 9 ||
    ship.kind !== "powered" ||
    reviewedPlan.offerId !== offerId ||
    reviewedPlan.templateId !== template.id ||
    reviewedPlan.shipId !== shipId ||
    reviewedPlan.selectedSpeedKnots !== speed ||
    !Number.isSafeInteger(reviewedPlan.baseRealTime) ||
    reviewedPlan.baseRealTime > now
  ) {
    return rejected("計画の検証に失敗しました", { offerId, shipId, speed });
  }

  logDebug("createConfirmedPlanReview", "計画を再検証");
  const fresh = createConfirmedPlanReview(offerId, template, ship, reviewedPlan.route, speed, now, deadlineAt);

  if (fresh.signature !== reviewedPlan.signature || (!isTutorial && reviewedPlan.deadlineAt !== deadlineAt)) {
    logWarn("acceptContract", "計画の再確認が必要です", { offerId, shipId });
    return { kind: "reviewRequired", review: fresh };
  }

  const acceptedContract = createAcceptedContract(
    template,
    now,
    deadlineAt,
    offeredContract?.offeredReward ?? calculateTemplateOfferedReward(template),
  );

  const cargoSnapshot = readCargoLotSnapshot(acceptedContract);
  if (!cargoSnapshot) return rejected("貨物情報を作成できません", { offerId, templateId: template.id });

  // 出発港での補給は港の補給操作（有料）で行う。受注時に無料補給はしない。
  logDebug("createConfirmedPlanVoyage", "計画航海作成");
  let voyage: Voyage = createConfirmedPlanVoyage({
    contract: acceptedContract,
    ship,
    route: reviewedPlan.route,
    selectedSpeedKnots: speed,
    operationTime: current.operationTime,
  });

  const fuelPrepaidGold = calculatePlannedFuelPrepayment(voyage);
  if (!Number.isFinite(current.money) || current.money < 0 || fuelPrepaidGold > current.money) {
    return rejected("資金不足で燃料前払いができません", { money: current.money, fuelPrepaidGold });
  }

  if (fuelPrepaidGold > 0) {
    voyage = {
      ...voyage,
      fuelPrepayment: { status: "pending", prepaidGold: fuelPrepaidGold, consumedGold: 0, refundedGold: 0 },
    };
  }

  const updatedShip: Ship = {
    ...ship,
    status: "loading",
    currentHexId: getPortHexId(route.fromPortId),
    activeContractId: acceptedContract.id,
  };

  const portOffers = { ...current.portOffers };
  if (offeredContract) {
    portOffers[current.selectedPortId] = replenishAcceptedOffer(current, current.selectedPortId, offeredContract.id, now);
  }

  const voyageMemo = createVoyageMemo({
    voyageNumber: current.voyageMemos.length + 1,
    contract: acceptedContract,
    ship,
    routeLabel: `${getPortById(route.fromPortId).name} → ${getPortById(route.toPortId).name}`,
    cargoSnapshot,
    acceptedAt: now,
    acceptedOperationTime: current.operationTime,
    voyage,
  });

  const next: GameState = {
    ...current,
    currentGameTime: now,
    lastRealTimeSyncedAt: now,
    money: current.money - fuelPrepaidGold,
    ships: current.ships.map((item) => (item.id === shipId ? updatedShip : item)),
    activeVoyage: voyage,
    acceptedContract,
    portOffers,
    acceptedContractIds: [...current.acceptedContractIds, acceptedContract.id],
    voyageMemos: [...current.voyageMemos, voyageMemo],
    tutorialCompleted: isTutorial ? true : current.tutorialCompleted,
  };

  return { kind: "accepted", next, contractId: acceptedContract.id, fuelPrepaidGold };
}
