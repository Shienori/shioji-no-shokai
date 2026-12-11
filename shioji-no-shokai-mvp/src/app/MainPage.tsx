import { useEffect, useRef, useState } from "react";
import { useGameStore } from "../state/gameStore";
import { NextVoyageBoundaryButton } from "../debug/NextVoyageBoundaryButton";
import { AppHeader } from "../ui/common/AppHeader";
import { TabBar } from "../ui/common/TabBar";
import { ContractBoard } from "../ui/contracts/ContractBoard";
import { PlannedContractDetailScreen } from "../ui/voyagePlan/PlannedContractDetailScreen";
import type { ConfirmedPlanReview } from "../domain/voyage/confirmedPlanReview";
import { WorldMapTab } from "../ui/map/WorldMapTab";
import { FleetPanel } from "../ui/fleet/FleetPanel";
import { ShipDetailScreen } from "../ui/fleet/ShipDetailScreen";
import { SettlementPage } from "../ui/settlement/SettlementPage";
import type { SettlementReturnTarget } from "../ui/settlement/SettlementPageTypes";
import { createSettlementSnapshot } from "../ui/settlement/settlementPreview";
import type { SettlementSnapshot } from "../ui/settlement/settlementPreview";
import { selectContractBoard, selectContractPlanning, selectVoyageProgress } from "../state/selectors";
import { getAcceptedContract, getActiveVoyage } from "../domain/voyage/assignment";

export function MainPage() {
  const gameState = useGameStore((state) => state.gameState);
  const displayClock = { realTimeMs: gameState.currentGameTime, operationTimeMs: gameState.operationTime };
  const activeTab = useGameStore((state) => state.activeTab);
  const selectedContractId = useGameStore((state) => state.selectedContractId);
  const selectedShipId = useGameStore((state) => state.selectedShipId);
  const setActiveTab = useGameStore((state) => state.setActiveTab);
  const selectContract = useGameStore((state) => state.selectContract);
  const selectShip = useGameStore((state) => state.selectShip);
  const selectPort = useGameStore((state) => state.selectPort);
  const acceptContract = useGameStore((state) => state.acceptContract);

  const [settlementReturnTo, setSettlementReturnTo] = useState<SettlementReturnTarget>("contracts");
  const [isSettlementOpen, setIsSettlementOpen] = useState(false);
  const [isSettlementCompleted, setIsSettlementCompleted] = useState(false);
  const [settlementSnapshot, setSettlementSnapshot] = useState<SettlementSnapshot | null>(null);

  const selectedPortId = gameState.selectedPortId;
  const board = selectContractBoard(gameState);
  const { contracts, fixedContract } = board;
  const { selectedOffer, selectedContract, selectedRewardAmount, eligibleShips, acceptReason } =
    selectContractPlanning(gameState, board, selectedContractId, Date.now());
  const selectedShip = selectedShipId === null ? null : gameState.ships.find((ship) => ship.id === selectedShipId) ?? null;
  const voyage = getActiveVoyage(gameState);
  const acceptedContract = getAcceptedContract(gameState);
  const progress = selectVoyageProgress(gameState);
  const planningOpen = selectedContract !== null && selectedContractId !== null && selectedRewardAmount !== null;
  const background = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = background.current;
    if (!element) return;
    if (planningOpen) element.setAttribute("inert", ""); else element.removeAttribute("inert");
    return () => element.removeAttribute("inert");
  }, [planningOpen]);

  const openSettlementFromContracts = () => {
    setSettlementReturnTo("contracts");
    setSettlementSnapshot(createSettlementSnapshot(gameState));
    setIsSettlementOpen(true);
  };

  const openSettlementFromFleet = () => {
    setSettlementReturnTo("fleet");
    setSettlementSnapshot(createSettlementSnapshot(gameState));
    setIsSettlementOpen(true);
  };

  const handleSettlement = () => {
    useGameStore.getState().settleContract();
    setIsSettlementCompleted(true);
  };

  const handleSettlementBack = () => {
    setIsSettlementOpen(false);
    setIsSettlementCompleted(false);
    setActiveTab(settlementReturnTo);
  };

  const handleAccept = (selectionId: string, shipId: string, selectedSpeedKnots: number, review: ConfirmedPlanReview) => {
    // 計画を開いたあとに港を切り替えていたら、受注せずに閉じる。
    if (useGameStore.getState().gameState.selectedPortId !== selectedPortId) { selectContract(null); return; }
    const result = acceptContract(selectionId, shipId, selectedSpeedKnots, review);
    if (result?.kind !== "accepted") return result;
    selectContract(null);
    selectShip(null);
    setActiveTab("fleet");
    return result;
  };

  if (selectedShip && !planningOpen) return <div className="phone">
    <ShipDetailScreen displayClock={displayClock} ship={selectedShip} voyage={voyage} contract={acceptedContract} operationTime={gameState.operationTime} voyageMemos={gameState.voyageMemos} onBack={() => selectShip(null)} />
  </div>;

  return <div className="phone">
    <div ref={background} aria-hidden={planningOpen ? true : undefined}>
      <AppHeader />
      <TabBar activeTab={activeTab} onChange={setActiveTab} />
      <main className="page"><div className="page-body">
        {isSettlementOpen && settlementSnapshot ? <SettlementPage voyageLabel={settlementSnapshot.voyageLabel} contractLabel={settlementSnapshot.contractLabel} shipName={settlementSnapshot.shipName} rewardAmount={settlementSnapshot.rewardAmount} amounts={settlementSnapshot.amounts} details={settlementSnapshot.details} status={isSettlementCompleted ? "settled" : "settlementPending"} returnTo={settlementReturnTo} onSettle={handleSettlement} onBack={handleSettlementBack} />
          : activeTab === "contracts" ? <ContractBoard selectedPortId={selectedPortId} onSelectPort={(portId) => { selectContract(null); selectPort(portId); }} fixedContract={fixedContract} contracts={contracts} nextRefreshAt={gameState.nextRefreshAt} currentTime={Date.now()} acceptedContract={acceptedContract} voyage={voyage} progress={progress} operationTime={gameState.operationTime} gameState={gameState} ships={gameState.ships} onSelectContract={selectContract} onOpenSettlement={openSettlementFromContracts} />
          : activeTab === "chart" ? <WorldMapTab ships={gameState.ships} voyage={voyage} contract={acceptedContract} />
          : <FleetPanel displayClock={displayClock} ships={gameState.ships} voyage={voyage} contract={acceptedContract} operationTime={gameState.operationTime} onSelectShip={selectShip} onOpenSettlement={openSettlementFromFleet} />}
      </div></main>
      <NextVoyageBoundaryButton voyage={voyage} planningOpen={planningOpen} />
      <button className="btn btn-secondary" type="button" onClick={() => useGameStore.getState().resetGame()}>デバッグ: 初期化</button>
    </div>
    {planningOpen && selectedContract && selectedContractId !== null && selectedRewardAmount !== null && <PlannedContractDetailScreen key={selectedContractId} offerId={selectedContractId} contract={selectedContract} rewardAmount={selectedRewardAmount} ships={gameState.ships} eligibleShips={eligibleShips} acceptReason={acceptReason} offeredDeadlineAt={selectedOffer?.deadlineAt ?? null} onAccept={(shipId, speed, review) => handleAccept(selectedContractId, shipId, speed, review)} onClose={() => selectContract(null)} />}
  </div>;
}
