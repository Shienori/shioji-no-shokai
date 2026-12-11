// 受注計画（依頼・船選択 → 航海計画 → 最終確認）の進め方。画面の状態から切り離した純粋な関数。
import type { Ship } from "../../domain/types";
import type { ConfirmedPlanReview } from "../../domain/voyage/confirmedPlanReview";
import { isSelectedSpeedWithinLimits } from "../../domain/ship/voyageSpeedValidation";

export type PlanStep = 1 | 2 | 3;
export const VOYAGE_PLAN_STEPS = ["依頼・船選択", "航海計画", "最終確認"] as const;

export function getVoyagePlanNextStep(step: PlanStep, canProceed: boolean): PlanStep {
  return canProceed && step < 3 ? (step + 1) as PlanStep : step;
}

export function getVoyagePlanPreviousStep(step: PlanStep): PlanStep {
  return Math.max(1, step - 1) as PlanStep;
}

/** 報酬額が受注に使える値か（0以上の安全な整数）。 */
export function isValidRewardAmount(rewardAmount: unknown): rewardAmount is number {
  return typeof rewardAmount === "number" && Number.isSafeInteger(rewardAmount) && rewardAmount >= 0;
}

/** その船がこの依頼に使える動力船か（受注条件を満たす船の一覧に入っているか）。 */
export function isEligiblePoweredShip(ship: Ship, eligibleShips: readonly Ship[]): boolean {
  return ship.kind === "powered" && eligibleShips.some(candidate => candidate.id === ship.id);
}

/** 依頼詳細の「受注可能／受注不可：理由」。 */
export function getPlanOverviewAcceptance(input: {
  rewardAmount: unknown;
  hasCargo: boolean;
  ships: readonly Ship[];
  eligibleShips: readonly Ship[];
  acceptReason: string | null;
}): { canAccept: boolean; reason: string } {
  const validReward = isValidRewardAmount(input.rewardAmount);
  const canAccept = validReward && input.hasCargo && input.ships.some(ship => isEligiblePoweredShip(ship, input.eligibleShips));
  const reason = !validReward ? "報酬を確認できません"
    : !input.hasCargo ? "貨物情報を確認できません"
    : input.acceptReason ?? "受注条件を満たす船がありません";
  return { canAccept, reason };
}

/** 航海計画へ進めるか：使える動力船で、石炭が残っている。 */
export function canUseShipForPlan(ship: Ship | null, eligibleShips: readonly Ship[]): ship is Ship {
  return ship !== null && isEligiblePoweredShip(ship, eligibleShips) && (ship.fuel?.remainingTons ?? 0) > 0;
}

/** 最終確認へ進めるか：船が使え、計画が作れ、速力が節約・標準・全速のどれかで上限内。 */
export function canConfirmPlan(ship: Ship | null, eligibleShips: readonly Ship[], speed: number | undefined, preview: ConfirmedPlanReview | null): boolean {
  return canUseShipForPlan(ship, eligibleShips) && preview !== null && speed !== undefined &&
    (speed === ship.economicalSpeedKnots || speed === ship.standardSpeedKnots || speed === ship.maxSpeedKnots) &&
    isSelectedSpeedWithinLimits(ship, speed);
}

/** 速力の呼び名。節約・標準のどちらでもなければ全速。 */
export function getSpeedModeLabel(ship: Pick<Ship, "economicalSpeedKnots" | "standardSpeedKnots">, speed: number): string {
  return speed === ship.economicalSpeedKnots ? "節約" : speed === ship.standardSpeedKnots ? "標準" : "全速";
}
