import { useCallback, useEffect, useRef, useState } from "react";
import { useGameStore } from "../state/gameStore";
import { DevPanel } from "../debug/DevPanel";
import { Toast } from "../ui/common/Toast";
import { SaveNoticeBanner } from "../ui/common/SaveNoticeBanner";
import { OtherTabOverlay } from "../ui/common/OtherTabOverlay";
import { exportSaveData } from "../persistence/save";
import { AppHeader } from "../ui/common/AppHeader";
import { TabBar } from "../ui/common/TabBar";
import { ContractBoard } from "../ui/contracts/ContractBoard";
import { PlannedContractDetailScreen } from "../ui/voyagePlan/PlannedContractDetailScreen";
import type { ConfirmedPlanReview } from "../domain/voyage/confirmedPlanReview";
import { HomeScreen } from "../ui/home/HomeScreen";
import { FleetPanel } from "../ui/fleet/FleetPanel";
import { ShipDetailScreen } from "../ui/fleet/ShipDetailScreen";
import { ArrivalReportPage } from "../ui/arrival/ArrivalReportPage";
import { createArrivalReportContent } from "../ui/arrival/arrivalReportContent";
import { selectUnreadArrivalReport } from "../state/arrivalReport";
import { selectContractBoard, selectContractPlanning } from "../state/selectors";
import { getFleetCardView } from "../ui/presenters/fleetCardView";
import { checkPortRefuel } from "../state/portRefuel";
import type { PortRefuelControls } from "../ui/fleet/PortRefuelPanel";
import { getAcceptedContract, getActiveVoyage } from "../domain/voyage/assignment";

/** 文字列をファイルとして端末に保存させる。 */
function downloadText(fileName: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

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
  const refuelShip = useGameStore((state) => state.refuelShip);

  const cancelContract = useGameStore((state) => state.cancelContract);
  const markArrivalReportRead = useGameStore((state) => state.markArrivalReportRead);
  const saveNotice = useGameStore((state) => state.saveNotice);
  const dismissSaveNotice = useGameStore((state) => state.dismissSaveNotice);
  const otherTabActive = useGameStore((state) => state.otherTabActive);
  const resumeInThisTab = useGameStore((state) => state.resumeInThisTab);
  const otherTabOverlay = otherTabActive && <OtherTabOverlay onResume={resumeInThisTab} />;
  const saveBanner = saveNotice && <SaveNoticeBanner
    notice={{ kind: saveNotice.kind }}
    onExport={() => downloadText(`shioji-no-shokai-save-${Date.now()}.json`,
      exportSaveData(Date.now(), saveNotice.kind === "recovered" ? saveNotice.record : undefined))}
    onReload={() => window.location.reload()}
    onDismiss={dismissSaveNotice} />;

  const [notice, setNotice] = useState<string | null>(null);
  const clearNotice = useCallback(() => setNotice(null), []);
  const handleCancel = (shipId: string) => {
    const shipName = gameState.ships.find((ship) => ship.id === shipId)?.name ?? "船";
    setNotice(cancelContract(shipId)
      ? `依頼を取り消しました。${shipName}は港に残り、燃料の前払いは戻りました。`
      : "取り消せませんでした。すでに出港しているか、保存に失敗しました。");
  };
  const selectedPortId = gameState.selectedPortId;
  // 依頼の期限・受注可否・到着目安は、この描画の時刻ひとつで判定する。
  const now = Date.now();
  const board = selectContractBoard(gameState, now);
  const { contracts, fixedContract, fixedContractAcceptance } = board;
  const { selectedOffer, selectedContract, selectedRewardAmount, eligibleShips, acceptReason } =
    selectContractPlanning(gameState, board, selectedContractId, now);
  const refuelControls: PortRefuelControls = {
    check: (shipId, targetTons) => checkPortRefuel(gameState, shipId, targetTons),
    refuel: refuelShip,
  };
  const selectedShip = selectedShipId === null ? null : gameState.ships.find((ship) => ship.id === selectedShipId) ?? null;
  const voyage = getActiveVoyage(gameState);
  const acceptedContract = getAcceptedContract(gameState);
  const acceptableCount = contracts.filter((item) => item.acceptance.canAccept).length + (fixedContractAcceptance?.canAccept ? 1 : 0);
  const activeShip = voyage ? gameState.ships.find((ship) => ship.id === voyage.shipId) ?? null : null;
  const activeShipView = activeShip ? getFleetCardView(activeShip, voyage, acceptedContract, gameState.currentGameTime) : null;
  const planningOpen = selectedContract !== null && selectedContractId !== null && selectedRewardAmount !== null;
  const background = useRef<HTMLDivElement>(null);
  // 到着して自動精算された航海は、到着報告として一度だけ見せる。
  const unreadReport = selectUnreadArrivalReport(gameState);
  const arrivalReport = unreadReport ? createArrivalReportContent(gameState, unreadReport) : null;

  // タブを切り替えたら（受注後にホームへ戻ったときも）画面の先頭から見せる。
  useEffect(() => { window.scrollTo(0, 0); }, [activeTab]);

  useEffect(() => {
    const element = background.current;
    if (!element) return;
    if (planningOpen) element.setAttribute("inert", ""); else element.removeAttribute("inert");
    return () => element.removeAttribute("inert");
  }, [planningOpen]);

  const handleAccept = (selectionId: string, shipId: string, selectedSpeedKnots: number, review: ConfirmedPlanReview) => {
    // 計画を開いたあとに港を切り替えていたら、受注せずに閉じる。
    if (useGameStore.getState().gameState.selectedPortId !== selectedPortId) { selectContract(null); return; }
    const result = acceptContract(selectionId, shipId, selectedSpeedKnots, review);
    if (result?.kind !== "accepted") return result;
    selectContract(null);
    selectShip(null);
    setActiveTab("home");
    const shipName = gameState.ships.find((ship) => ship.id === shipId)?.name ?? "船";
    setNotice(`受注しました。${shipName}が積み込みを始めます。積み終えたら自動で出港します。`);
    return result;
  };

  if (selectedShip && !planningOpen) return <div className="phone" data-theme="night">
    {saveBanner}
    {otherTabOverlay}
    <ShipDetailScreen displayClock={displayClock} ship={selectedShip} voyage={voyage} contract={acceptedContract} voyageMemos={gameState.voyageMemos} refuelControls={refuelControls} onBack={() => selectShip(null)} />
  </div>;

  return <div className="phone" data-theme="night">
    <div ref={background} aria-hidden={planningOpen ? true : undefined}>
      <AppHeader money={gameState.money} currentGameTime={gameState.currentGameTime} />
      {saveBanner}
      <main className="page"><div className="page-body">
        {arrivalReport ? <ArrivalReportPage report={arrivalReport} onClose={() => markArrivalReportRead(arrivalReport.voyageNumber)} />
          : activeTab === "contracts" ? <ContractBoard selectedPortId={selectedPortId} onSelectPort={(portId) => { selectContract(null); selectPort(portId); }} fixedContract={fixedContract} fixedContractAcceptance={fixedContractAcceptance} contracts={contracts} nextRefreshAt={gameState.nextRefreshAt} currentTime={now} acceptedContract={acceptedContract} activeShipView={activeShipView} onSelectContract={selectContract} />
          : activeTab === "fleet" ? <FleetPanel ships={gameState.ships} voyage={voyage} contract={acceptedContract} onSelectShip={selectShip} onCancelContract={handleCancel} nowMs={gameState.currentGameTime} />
          : <HomeScreen ships={gameState.ships} voyage={voyage} contract={acceptedContract} nowMs={gameState.currentGameTime} onOpenShip={selectShip} onCancelContract={handleCancel} onOpenBoard={(portId) => { selectContract(null); selectPort(portId); setActiveTab("contracts"); }} />}
      </div></main>
      <TabBar activeTab={activeTab} onChange={setActiveTab} contractsBadge={acceptableCount} />
      {notice && <Toast message={notice} onDone={clearNotice} />}
      <DevPanel voyage={voyage} planningOpen={planningOpen} onReset={() => useGameStore.getState().resetGame()} />
    </div>
    {otherTabOverlay}
    {planningOpen && selectedContract && selectedContractId !== null && selectedRewardAmount !== null && <PlannedContractDetailScreen key={selectedContractId} offerId={selectedContractId} contract={selectedContract} rewardAmount={selectedRewardAmount} ships={gameState.ships} eligibleShips={eligibleShips} acceptReason={acceptReason} offeredDeadlineAt={selectedOffer?.deadlineAt ?? null} money={gameState.money} refuelControls={refuelControls} onAccept={(shipId, speed, review) => handleAccept(selectedContractId, shipId, speed, review)} onClose={() => selectContract(null)} />}
  </div>;
}
