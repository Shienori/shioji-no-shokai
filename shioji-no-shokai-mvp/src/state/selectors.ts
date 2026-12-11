// 画面が使う、ゲーム状態から導く値（依頼板・受注計画・航海進捗）。
import type { ContractTemplate, GameState, OfferedContract, Ship } from "../domain/types";
import { getContractTemplateById, tutorialWheatContract } from "../data/contracts";
import { getRouteById } from "../data/routes";
import { calculateTemplateOfferedReward } from "../domain/contract/contractSchedule";
import { evaluateContractAcceptance } from "../domain/contract/contractAcceptance";
import { calculateVoyageProgress } from "../domain/voyage/voyage";
import { getAcceptedContract, getActiveAssignment } from "../domain/voyage/assignment";

/** 依頼板に出す依頼を、いまの船団で受けられるか。 */
export interface BoardAcceptance {
  canAccept: boolean;
  /** 受けられないときの理由（どの船でも受けられない場合、最初の船の理由）。 */
  reason: string | null;
}

export interface BoardContract {
  offerId: string;
  template: ContractTemplate;
  acceptance: BoardAcceptance;
}

export interface ContractBoardView {
  offeredContracts: OfferedContract[];
  /** 選択中の港から出る通常依頼（報酬は依頼板に出た額）。 */
  contracts: BoardContract[];
  /** チュートリアル依頼。セレネ港で未受注のときだけ出す。 */
  fixedContract: ContractTemplate | null;
  fixedContractAcceptance: BoardAcceptance | null;
  tutorialReward: number | null;
}

export function selectBoardAcceptance(
  gameState: GameState,
  contract: ContractTemplate,
  now: number,
  offerId?: string,
): BoardAcceptance {
  const checks = gameState.ships.map((ship) => evaluateContractAcceptance(contract, ship, gameState, now, offerId));
  const canAccept = checks.some((check) => check.canAccept);
  return { canAccept, reason: canAccept ? null : checks.find((check) => check.reason)?.reason ?? null };
}

export function selectContractBoard(gameState: GameState, now: number): ContractBoardView {
  const selectedPortId = gameState.selectedPortId;
  const offeredContracts = gameState.portOffers[selectedPortId] ?? [];
  const contracts = offeredContracts
    .map((offer) => ({
      offerId: offer.id,
      template: { ...getContractTemplateById(offer.templateId), offeredReward: offer.offeredReward },
    }))
    .filter((item) => getRouteById(item.template.routeId).fromPortId === selectedPortId)
    .map((item) => ({ ...item, acceptance: selectBoardAcceptance(gameState, item.template, now, item.offerId) }));
  const tutorialAccepted =
    gameState.acceptedContractIds.includes(tutorialWheatContract.id) ||
    getAcceptedContract(gameState)?.templateId === tutorialWheatContract.id ||
    gameState.tutorialCompleted;
  const showTutorial = selectedPortId === "port_selene" && !tutorialAccepted;
  const tutorialReward = showTutorial ? calculateTemplateOfferedReward(tutorialWheatContract) : null;
  const fixedContract =
    showTutorial && tutorialReward !== null ? { ...tutorialWheatContract, offeredReward: tutorialReward } : null;

  const fixedContractAcceptance = fixedContract ? selectBoardAcceptance(gameState, fixedContract, now) : null;

  return { offeredContracts, contracts, fixedContract, fixedContractAcceptance, tutorialReward };
}

export interface ContractPlanningView {
  selectedOffer: OfferedContract | null;
  selectedContract: ContractTemplate | null;
  selectedRewardAmount: number | null;
  eligibleShips: Ship[];
  acceptReason: string | null;
}

export function selectContractPlanning(
  gameState: GameState,
  board: ContractBoardView,
  selectedContractId: string | null,
  now: number,
): ContractPlanningView {
  const selectedOffer = board.offeredContracts.find((offer) => offer.id === selectedContractId) ?? null;
  const selectedContract = selectedOffer
    ? getContractTemplateById(selectedOffer.templateId)
    : board.fixedContract && selectedContractId === tutorialWheatContract.id
      ? tutorialWheatContract
      : null;
  const selectedRewardAmount = selectedOffer?.offeredReward ?? board.tutorialReward;
  const selectedRoute = selectedContract ? getRouteById(selectedContract.routeId) : null;
  const acceptanceChecks = selectedContract
    ? gameState.ships.map((ship) => ({
        ship,
        check: evaluateContractAcceptance(selectedContract, ship, gameState, now, selectedOffer?.id),
      }))
    : [];
  const eligibleShips = acceptanceChecks.filter((item) => item.check.canAccept).map((item) => item.ship);
  const acceptReason =
    !selectedContract || !selectedRoute
      ? null
      : acceptanceChecks.find((item) => !item.check.canAccept)?.check.reason ?? null;

  return { selectedOffer, selectedContract, selectedRewardAmount, eligibleShips, acceptReason };
}

export function selectVoyageProgress(gameState: GameState): number {
  const assignment = getActiveAssignment(gameState);
  return assignment
    ? calculateVoyageProgress(assignment.voyage, assignment.contract, gameState.operationTime)
    : 0;
}
