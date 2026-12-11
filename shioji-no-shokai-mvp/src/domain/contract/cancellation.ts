// 出発前の取り消し。時期によらず一律で、依頼主の評判が下がる。取り消し料は未定のため 0G。
import type { AcceptedContract, Gold, ReputationState, ShipperId, Voyage } from "../types";
import { CANCEL_REPUTATION_PENALTY } from "../../data/gameConstants";

export function canCancelBeforeDeparture(voyage: Voyage | null): boolean {
  return voyage !== null && voyage.phase === "loading";
}

export function calculateCancellationFee(_contract: AcceptedContract): Gold {
  return 0;
}

export function applyReputationChange(
  reputations: ReputationState[],
  shipperId: ShipperId,
  change: number,
): ReputationState[] {
  const exists = reputations.some((item) => item.shipperId === shipperId);
  const base = exists ? reputations : [...reputations, { shipperId, value: 0 }];
  return base.map((item) => (item.shipperId === shipperId ? { ...item, value: item.value + change } : item));
}

export const cancelReputationChange = -CANCEL_REPUTATION_PENALTY;
