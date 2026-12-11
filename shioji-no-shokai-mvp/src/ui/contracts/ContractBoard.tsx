import { useState } from "react";
import type { AcceptedContract, ContractTemplate, PortId } from "../../domain/types";
import type { BoardAcceptance, BoardContract } from "../../state/selectors";
import { ContractCard } from "./ContractCard";
import { ports, getPortById } from "../../data/ports";
import { getRouteById } from "../../data/routes";
import { getCargoPresentation } from "../presenters/cargoPresentation";
import type { FleetCardView } from "../presenters/fleetCardView";
import { formatClockTime } from "../presenters/arrivalTime";

interface ContractBoardProps {
  selectedPortId: PortId;
  onSelectPort: (portId: PortId) => void;
  fixedContract: ContractTemplate | null;
  fixedContractAcceptance: BoardAcceptance | null;
  contracts: BoardContract[];
  nextRefreshAt: number;
  currentTime: number;
  acceptedContract: AcceptedContract | null;
  /** 進行中の依頼を運んでいる船の表示（船団カードと同じ進捗・到着予定）。 */
  activeShipView: FleetCardView | null;
  // Normal requests use offer IDs; the fixed tutorial uses its template ID.
  onSelectContract: (selectionId: string) => void;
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
  fixedContractAcceptance,
  contracts,
  nextRefreshAt,
  currentTime,
  acceptedContract,
  activeShipView,
  onSelectContract,
}: ContractBoardProps) {
  const [showActiveContract, setShowActiveContract] = useState(false);
  const selectedPort = getPortById(selectedPortId);
  const route = acceptedContract ? getRouteById(acceptedContract.routeId) : null;
  const fromPort = route ? getPortById(route.fromPortId) : null;
  const toPort = route ? getPortById(route.toPortId) : null;
  const cargo = acceptedContract ? getCargoPresentation(acceptedContract) : null;
  const deadlineLabel = acceptedContract ? formatClockTime(acceptedContract.deadlineAt, currentTime) : "";
  const refreshRemainingMs = Math.max(0, nextRefreshAt - currentTime);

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
              <button className="btn btn-secondary" type="button" onClick={() => setShowActiveContract((value) => !value)}>{showActiveContract ? "閉じる" : "見る"}</button>
            </div>
            {showActiveContract && (<>
              <p className="contract-card-route">{fromPort.name}<span className="contract-route-arrow">→</span>{toPort.name}</p>
              <div className="contract-facts">
                <div><span className="contract-fact-label">貨物</span><span className="contract-fact-value">{cargo.label}</span></div>
                <div><span className="contract-fact-label">貨物重量</span><span className="contract-fact-value">{cargo.weightLabel}</span></div>
                <div><span className="contract-fact-label">貨物容積</span><span className="contract-fact-value">{cargo.volumeLabel}</span></div>
                <div><span className="contract-fact-label">到着期限</span><span className="contract-fact-value">{deadlineLabel}</span></div>
              </div>
              {activeShipView && <>
                <div className="progress-block">
                  <div className="progress-heading"><span>航路の進み具合</span><span>{activeShipView.progressPercent}%</span></div>
                  <div className="progress"><div style={{ width: `${activeShipView.progressPercent}%` }} /></div>
                </div>
                <div className="kv"><span>到着予定</span><span>{activeShipView.etaLabel}</span></div>
              </>}
            </>)}
          </div>
        )}
        {fixedContract && (
          <div className="contract-card fixed-contract-card">
            <div className="contract-card-heading"><h3>固定依頼</h3><span className="contract-card-detail">チュートリアル</span></div>
            <ContractCard
              contract={fixedContract}
              onSelect={() => onSelectContract(fixedContract.id)}
              acceptance={fixedContractAcceptance ?? undefined}
              now={currentTime}
            />
          </div>
        )}
        {contracts.map(({ offerId, template, acceptance }) => (
          <ContractCard
            key={offerId}
            contract={template}
            onSelect={() => onSelectContract(offerId)}
            acceptance={acceptance}
            now={currentTime}
          />
        ))}
      </div>
    </section>
  );
}
