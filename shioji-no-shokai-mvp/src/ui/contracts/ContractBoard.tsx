import { useState } from "react";
import type { AcceptedContract, ContractTemplate, GameState, PortId, Ship, Voyage } from "../../domain/types";
import { ContractCard } from "./ContractCard";
import { ports, getPortById } from "../../data/ports";
import { getRouteById } from "../../data/routes";
import { getCargoPresentation } from "../../domain/cargo/cargoPresentation";
import { ceilTo1Minute, formatDateTime, formatDuration } from "../../domain/time/time";

interface ContractBoardProps {
  selectedPortId: PortId;
  onSelectPort: (portId: PortId) => void;
  fixedContract: ContractTemplate | null;
  contracts: Array<{ offerId: string; template: ContractTemplate }>;
  nextRefreshAt: number;
  currentTime: number;
  acceptedContract: AcceptedContract | null;
  voyage: Voyage | null;
  progress: number;
  operationTime: number;
  gameState?: GameState;
  ships?: Ship[];
  // Normal requests use offer IDs; the fixed tutorial uses its template ID.
  onSelectContract: (selectionId: string) => void;
  onOpenSettlement: () => void;
}

function formatRefreshCountdown(remainingMs: number): string {
  const totalMinutes = Math.max(0, Math.ceil(remainingMs / (60 * 1000)));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours > 0 ? `${hours}時間${minutes}分` : `${minutes}分`;
}

export function ContractBoard({
  selectedPortId,
  onSelectPort,
  fixedContract,
  contracts,
  nextRefreshAt,
  currentTime,
  acceptedContract,
  voyage,
  progress,
  operationTime,
  gameState,
  ships,
  onSelectContract,
  onOpenSettlement,
}: ContractBoardProps) {
  const [showActiveContract, setShowActiveContract] = useState(false);
  const selectedPort = getPortById(selectedPortId);
  const route = acceptedContract ? getRouteById(acceptedContract.routeId) : null;
  const fromPort = route ? getPortById(route.fromPortId) : null;
  const toPort = route ? getPortById(route.toPortId) : null;
  const cargo = acceptedContract ? getCargoPresentation(acceptedContract) : null;
  const remainingOperationMs = voyage ? Math.max(0, voyage.estimatedArrivalAt - operationTime) : 0;
  const remainingMs = remainingOperationMs / 6;
  const deadlineLabel = acceptedContract ? formatDateTime(acceptedContract.deadlineAt) : "";
  const estimatedArrivalLabel = voyage?.phase === "sailing" ? formatDateTime(ceilTo1Minute(Date.now() + remainingMs)) : "";
  const sailingProgress = voyage?.phase === "sailing" ? progress : voyage && (voyage.phase === "unloading" || voyage.phase === "completed") ? 1 : 0;
  const refreshRemainingMs = Math.max(0, nextRefreshAt - currentTime);
  const canSettle = voyage?.phase === "completed" && !voyage.settled;

  return (
    <section className="contract-board">
      <header className="contract-board-header">
        <div><h2>依頼板</h2><p className="contract-board-subtitle">{selectedPort.name}発の輸送依頼</p></div>
        <span className="contract-count">{contracts.length + (fixedContract ? 1 : 0)}件</span>
      </header>
      <div className="port-tabs">
        {ports.map((port) => (
          <button key={port.id} type="button" className={`port-tab${port.id === selectedPortId ? " active" : ""}`} onClick={() => onSelectPort(port.id)}>{port.name}</button>
        ))}
      </div>
      <div className="refresh-note"><span>依頼更新</span><span>次まで {formatRefreshCountdown(refreshRemainingMs)}</span></div>
      <div className="contract-list">
        {acceptedContract && !cargo && <p role="alert">進行中依頼の貨物データを確認できません。旧単位へ置き換えず、保存データを保持しています。</p>}
        {acceptedContract && route && fromPort && toPort && cargo && (
          <div className="contract-card active-contract-card">
            <div className="contract-card-heading">
              <h3>進行中の依頼</h3>
              {canSettle ? (
                <button className="btn btn-primary" type="button" onClick={onOpenSettlement}>精算へ</button>
              ) : (
                <button className="btn btn-secondary" type="button" onClick={() => setShowActiveContract((value) => !value)}>{showActiveContract ? "閉じる" : "見る"}</button>
              )}
            </div>
            {showActiveContract && (<>
              <p className="contract-card-route">{fromPort.name}<span className="contract-route-arrow">→</span>{toPort.name}</p>
              <div className="contract-facts">
                <div><span className="contract-fact-label">貨物</span><span className="contract-fact-value">{cargo.label}</span></div>
                <div><span className="contract-fact-label">貨物重量</span><span className="contract-fact-value">{cargo.weightLabel}</span></div>
                <div><span className="contract-fact-label">貨物容積</span><span className="contract-fact-value">{cargo.volumeLabel}</span></div>
                <div><span className="contract-fact-label">到着期限</span><span className="contract-fact-value">{deadlineLabel}</span></div>
              </div>
              <div className="progress-block">
                <div className="progress-heading"><span>進捗状況</span><span>{Math.round(sailingProgress * 100)}%</span></div>
                <div className="progress"><div style={{ width: `${Math.round(progress * 100)}%` }} /></div>
              </div>
              <div className="contract-facts">
                <div><span className="contract-fact-label">到着まで</span><span className="contract-fact-value">{voyage?.phase === "sailing" ? formatDuration(remainingMs) : "-"}</span></div>
                <div><span className="contract-fact-label">ETA</span><span className="contract-fact-value">{estimatedArrivalLabel || "-"}</span></div>
              </div>
            </>)}
          </div>
        )}
        {fixedContract && (
          <div className="contract-card fixed-contract-card">
            <div className="contract-card-heading"><h3>固定依頼</h3><span className="contract-card-detail">チュートリアル</span></div>
            <ContractCard
              contract={fixedContract}
              onSelect={() => onSelectContract(fixedContract.id)}
              gameState={gameState}
              ships={ships}
              now={currentTime}
            />
          </div>
        )}
        {contracts.map(({ offerId, template }) => (
          <ContractCard
            key={offerId}
            contract={template}
            onSelect={() => onSelectContract(offerId)}
            gameState={gameState}
            ships={ships}
            offerId={offerId}
            now={currentTime}
          />
        ))}
      </div>
    </section>
  );
}
