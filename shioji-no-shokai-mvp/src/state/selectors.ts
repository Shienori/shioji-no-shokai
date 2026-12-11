// 画面が使う、ゲーム状態から導く値（依頼板・受注計画・航海進捗）。
import type { ContractTemplate, GameState, OfferedContract, Ship } from "../domain/types";
import { getContractTemplateById, tutorialWheatContract } from "../data/contracts";
import { getRouteById } from "../data/routes";
import { calculateTemplateOfferedReward } from "../domain/contract/contractSchedule";
import { evaluateContractAcceptance } from "../domain/contract/contractAcceptance";
import { calculateVoyageProgress } from "../domain/voyage/voyage";
import { getAcceptedContract, getActiveAssignment } from "../domain/voyage/assignment";

export interface BoardContract {
  offerId: string;
  template: ContractTemplate;
}

export interface ContractBoardView {
  offeredContracts: OfferedContract[];
  /** 選択中の港から出る通常依頼（報酬は依頼板に出た額）。 */
  contracts: BoardContract[];
  /** チュートリアル依頼。セレネ港で未受注のときだけ出す。 */
  fixedContract: ContractTemplate | null;
  tutorialReward: number | null;
}

export function selectContractBoard(gameState: GameState): ContractBoardView {
  const selectedPortId = gameState.selectedPortId;
  const offeredContracts = gameState.portOffers[selectedPortId] ?? [];
  const contracts = offeredContracts
    .map((offer) => ({
      offerId: offer.id,
      template: { ...getContractTemplateById(offer.templateId), offeredReward: offer.offeredReward },
    }))
    .filter((item) => getRouteById(item.template.routeId).fromPortId === selectedPortId);
  const tutorialAccepted =
    gameState.acceptedContractIds.includes(tutorialWheatContract.id) ||
    getAcceptedContract(gameState)?.templateId === tutorialWheatContract.id ||
    gameState.tutorialCompleted;
  const showTutorial = selectedPortId === "port_selene" && !tutorialAccepted;
  const tutorialReward = showTutorial ? calculateTemplateOfferedReward(tutorialWheatContract) : null;
  const fixedContract =
    showTutorial && tutorialReward !== null ? { ...tutorialWheatContract, offeredReward: tutorialReward } : null;

  return { offeredContracts, contracts, fixedContract, tutorialReward };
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
