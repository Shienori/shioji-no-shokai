import { useState } from "react";
import "../styles/shipDetail.css";
import type { AcceptedContract, Ship, Voyage, VoyageMemo } from "../../domain/types";
import { getPortById } from "../../data/ports";
import { getRouteById } from "../../data/routes";
import { getCargoPresentation, getLotCapacityForDisplay, formatCargoMeasure } from "../presenters/cargoPresentation";
import { HexMap } from "../map/HexMap";
import { PortRefuelPanel } from "./PortRefuelPanel";
import type { PortRefuelControls } from "./PortRefuelPanel";
import { ShipDesignPanel } from "./ShipDesignPanel";
import { PlannedShipVoyageStatus } from "./PlannedShipVoyageStatus";
import { VoyageMemoModal } from "./VoyageMemoModal";
import { getSeaPositionLabel } from "../presenters/locationLabel";
import { SHIP_STATUS_LABELS } from "../presenters/shipStatus";

import type { VoyageDisplayClock } from "../presenters/voyageTimePresentation";

interface ShipDetailScreenProps {
  displayClock: VoyageDisplayClock;
  ship: Ship;
  voyage: Voyage | null;
  contract: AcceptedContract | null;
  voyageMemos: VoyageMemo[];
  refuelControls: PortRefuelControls;
  onBack: () => void;
  onBackToContract?: () => void;
}


export function ShipDetailScreen({ ship, voyage: activeVoyage, contract: activeContract, displayClock, voyageMemos, refuelControls, onBack, onBackToContract }: ShipDetailScreenProps) {
  const [showVoyageMemo, setShowVoyageMemo] = useState(false);
  const voyage = activeVoyage?.shipId === ship.id ? activeVoyage : null;
  const contract = voyage && activeContract?.id === voyage.contractId ? activeContract : null;
  const route = contract ? getRouteById(contract.routeId) : null;
  const cargo = contract ? getCargoPresentation(contract) : null;
  const capacity = getLotCapacityForDisplay(ship);
  const fromPort = route ? getPortById(route.fromPortId) : null;
  const toPort = route ? getPortById(route.toPortId) : null;
  const shipMemos = voyageMemos
    .filter((memo) => memo.shipId === ship.id)
    .sort((a, b) => b.voyageNumber - a.voyageNumber);

  const currentLocation = voyage ? "確認不可" : getSeaPositionLabel(ship.currentHexId);

  return (
    <div className="ship-detail-screen">
      <header className="ship-detail-header">
        <div>
          <h2>{ship.name}</h2>
          <p className="contract-board-subtitle">{SHIP_STATUS_LABELS[ship.status]}</p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {onBackToContract && <button className="btn btn-primary" type="button" onClick={onBackToContract}>依頼画面に戻る</button>}
          <button className="btn btn-secondary" type="button" onClick={onBack}>戻る</button>
        </div>
      </header>

      <div className="ship-photo" aria-hidden="true">🚢</div>

      {voyage ? <PlannedShipVoyageStatus clock={displayClock} ship={ship} voyage={voyage} contract={contract} /> : <section className="contract-card fleet-card">
        <h3>現在状況</h3>
        <div className="contract-card-route"><span>現在位置</span><span className="contract-route-arrow">→</span><span>{currentLocation}</span></div>
      </section>}

      <details className="ship-detail-fold">
        <summary>依頼と航路を表示</summary>
        <section className="contract-card fleet-card">
          <div className="contract-card-route"><span>受注依頼</span><span className="contract-route-arrow">→</span><span>{contract ? cargo && fromPort && toPort ? `${cargo.label}／${fromPort.name}→${toPort.name}` : "貨物データ確認不可" : "なし"}</span></div>
          {contract && <>
            <div className="contract-facts">
              <div><span className="contract-fact-label">貨物重量</span><span className="contract-fact-value">{cargo?.weightLabel ?? "確認不可"}</span></div>
              <div><span className="contract-fact-label">貨物容積</span><span className="contract-fact-value">{cargo?.volumeLabel ?? "確認不可"}</span></div>
            </div>
          </>}
          <div className="voyage-route-map">
            <HexMap
              ships={[{ name: ship.name, hexId: ship.currentHexId }]}
              currentHexId={ship.currentHexId}
            />
          </div>
        </section>
      </details>

      <details className="ship-detail-fold">
        <summary>燃料を表示</summary>
        <PortRefuelPanel key={ship.id} ship={ship} controls={refuelControls} />
      </details>

      <details className="ship-detail-fold">
        <summary>船の性能を表示</summary>
        <ShipDesignPanel shipId={ship.id} />
      </details>

      <details className="ship-detail-fold">
        <summary>船の基本情報を表示</summary>
        <section className="contract-card fleet-card">
          <h3>現在の運用データ</h3>
          <div className="contract-facts">
            <div><span className="contract-fact-label">船種</span><span className="contract-fact-value">動力船</span></div>
            <div><span className="contract-fact-label">用途</span><span className="contract-fact-value">一般貨物船</span></div>
            <div><span className="contract-fact-label">新規受注の貨物容積上限</span><span className="contract-fact-value">{capacity ? formatCargoMeasure(capacity.maxCargoVolumeM3, "m³") : "未設定"}</span></div>
            <div><span className="contract-fact-label">新規受注の貨物重量上限</span><span className="contract-fact-value">{capacity ? formatCargoMeasure(capacity.maxCargoWeightTons, "t") : "未設定"}</span></div>
            <div><span className="contract-fact-label">巡航速度</span><span className="contract-fact-value">{ship.cruisingSpeedKnots}ノット</span></div>
            <div><span className="contract-fact-label">最大速度</span><span className="contract-fact-value">{ship.maxSpeedKnots}ノット</span></div>
            <div><span className="contract-fact-label">機関</span><span className="contract-fact-value">{ship.engineType}／{ship.engineOutput}</span></div>
          </div>
        </section>
      </details>

      <button className="btn btn-secondary voyage-memo-btn" type="button" onClick={() => setShowVoyageMemo(true)}>
        航海メモ
      </button>

      {showVoyageMemo && <VoyageMemoModal memos={shipMemos} voyage={voyage} contract={contract} onClose={() => setShowVoyageMemo(false)} />}
    </div>
  );
}
