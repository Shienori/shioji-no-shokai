// 港ごとの依頼板（3件・うち通常難度2件以上）の生成・補充・定時更新。
import type { ContractId, ContractTemplate, GameState, OfferedContract, PortId } from "../types";
import {
  getContractDifficulty,
  getContractPoolByPort,
  getContractTemplateById,
  tutorialWheatContract,
} from "../../data/contracts";
import { ports } from "../../data/ports";
import { getRouteById } from "../../data/routes";
import { getRecoveryStage } from "../../data/recovery";
import { createOfferedContract } from "./contractSchedule";
import { getAcceptedContract } from "../voyage/assignment";

export const CONTRACT_REFRESH_INTERVAL_MS = 60 * 60 * 1000;
export const OFFERS_PER_PORT = 3;
export const MIN_NORMAL_CONTRACTS = 2;
const FIXED_CONTRACT_ID = tutorialWheatContract.id;

export function getNextRefreshTime(now: number): number {
  return (
    Math.ceil((now + 1) / CONTRACT_REFRESH_INTERVAL_MS) *
    CONTRACT_REFRESH_INTERVAL_MS
  );
}

function shuffle<T>(items: T[]): T[] {
  const result = [...items];

  for (let index = 0; index < items.length; index += 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    const temporary = result[index];
    result[index] = result[swapIndex];
    result[swapIndex] = temporary;
  }

  return result;
}

export type PortRecovery = Partial<Record<PortId, number>>;

/** 届け先の港の復興段階で、その依頼が今出せるか（recovery_stages が空ならいつでも）。 */
export function isOfferableAtRecovery(template: ContractTemplate, recovery: PortRecovery = {}): boolean {
  if (!template.recoveryStages) return true;
  const toPortId = getRouteById(template.routeId).toPortId;
  return template.recoveryStages.includes(getRecoveryStage(toPortId, recovery[toPortId] ?? 0).stage);
}

export function pickPortOffers(
  portId: PortId,
  generatedAt: number,
  keepTemplateIds: ContractId[] = [],
  count = OFFERS_PER_PORT,
  requiredNormalCount = MIN_NORMAL_CONTRACTS,
  recovery: PortRecovery = {},
): OfferedContract[] {
  if (count <= 0) return [];

  const pool = getContractPoolByPort(portId).filter(
    (template) =>
      template.id !== FIXED_CONTRACT_ID &&
      !keepTemplateIds.includes(template.id) &&
      isOfferableAtRecovery(template, recovery),
  );

  const normalPool = shuffle(
    pool.filter((template) => getContractDifficulty(template) === "normal"),
  );
  const otherPool = shuffle(
    pool.filter((template) => getContractDifficulty(template) !== "normal"),
  );

  const normalCount = Math.min(
    count,
    Math.max(0, requiredNormalCount),
    normalPool.length,
  );
  const selectedTemplates = normalPool.slice(0, normalCount);
  const remainingSlots = Math.max(0, count - selectedTemplates.length);
  const remainingCandidates = shuffle([
    ...normalPool.slice(normalCount),
    ...otherPool,
  ]);

  selectedTemplates.push(...remainingCandidates.slice(0, remainingSlots));

  return selectedTemplates.map((template) =>
    createOfferedContract(template, getRouteById(template.routeId), generatedAt),
  );
}

export function createInitialPortOffers(now: number, recovery: PortRecovery = {}): Record<PortId, OfferedContract[]> {
  return Object.fromEntries(
    ports.map((port) => [port.id, pickPortOffers(port.id, now, [], OFFERS_PER_PORT, MIN_NORMAL_CONTRACTS, recovery)]),
  ) as Record<PortId, OfferedContract[]>;
}

/** 受注された依頼を板から外し、3件・通常2件以上になるよう補充する。 */
export function replenishAcceptedOffer(
  state: GameState,
  portId: PortId,
  acceptedOfferId: string,
  now: number,
): OfferedContract[] {
  const remainingOffers = (state.portOffers[portId] ?? []).filter(
    (offer) => offer.id !== acceptedOfferId,
  );
  const remainingNormalCount = remainingOffers.filter(
    (offer) =>
      getContractDifficulty(getContractTemplateById(offer.templateId)) === "normal",
  ).length;

  const slots = Math.max(0, OFFERS_PER_PORT - remainingOffers.length);
  const requiredNormalCount = Math.max(0, MIN_NORMAL_CONTRACTS - remainingNormalCount);
  const keepTemplateIds = remainingOffers.map((offer) => offer.templateId);
  const replacement = pickPortOffers(
    portId,
    now,
    keepTemplateIds,
    slots,
    requiredNormalCount,
    state.portRecovery ?? {},
  );

  return [...remainingOffers, ...replacement];
}

/** 更新時刻を過ぎていれば全港の依頼板を作り直す。受注中の依頼と同じテンプレートは残す。 */
export function refreshContractsIfDue(state: GameState, now: number): GameState {
  if (state.nextRefreshAt > now) return state;

  const acceptedTemplateId = getAcceptedContract(state)?.templateId ?? null;

  const portOffers = Object.fromEntries(
    ports.map((port) => {
      const currentOffers = state.portOffers[port.id] ?? [];
      const keepTemplateIds =
        acceptedTemplateId &&
        currentOffers.some((offer) => offer.templateId === acceptedTemplateId)
          ? [acceptedTemplateId]
          : [];

      return [port.id, pickPortOffers(port.id, now, keepTemplateIds, OFFERS_PER_PORT, MIN_NORMAL_CONTRACTS, state.portRecovery ?? {})];
    }),
  );

  return {
    ...state,
    portOffers,
    nextRefreshAt: getNextRefreshTime(now),
  };
}
