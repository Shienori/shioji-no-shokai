import { useState } from "react";
import "../styles/shipDetail.css";
import "../styles/home.css";
import { ShipIllustration } from "../common/ShipIllustration";
import { getHomeShipView } from "../presenters/homeView";
import type { AcceptedContract, Ship, Voyage, VoyageMemo } from "../../domain/types";
import { getLotCapacityForDisplay, formatCargoMeasure } from "../presenters/cargoPresentation";
import { HexMap } from "../map/HexMap";
import { PortRefuelPanel } from "./PortRefuelPanel";
import type { PortRefuelControls } from "./PortRefuelPanel";
import { ShipDesignPanel } from "./ShipDesignPanel";
import { PlannedShipVoyageStatus } from "./PlannedShipVoyageStatus";
import { VoyageMemoModal } from "./VoyageMemoModal";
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
  const capacity = getLotCapacityForDisplay(ship);
  const shipMemos = voyageMemos
    .filter((memo) => memo.shipId === ship.id)
    .sort((a, b) => b.voyageNumber - a.voyageNumber);

  const summary = getHomeShipView(ship, voyage, contract, displayClock.realTimeMs);
  const fuelLabel = ship.fuel ? `${formatCargoMeasure(ship.fuel.remainingTons, "t")} / ${formatCargoMeasure(ship.fuel.capacityTons, "t")}` : "確認できません";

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

      <div className="ship-photo"><ShipIllustration sailing={summary.sailing} label={ship.name} /></div>

      <section className="home-card ship-summary" aria-label="いまの様子">
        <h3 className="home-headline">{summary.headline}</h3>
        <div className="kv"><span>いまの位置</span><span>{summary.card.currentLocation}</span></div>
        {summary.contract && <>
          <div className="progress-block">
            <div className="progress-heading"><span>航路の進み具合</span><span>{summary.card.progressPercent}%</span></div>
            <div className="progress"><div style={{ width: `${summary.card.progressPercent}%` }} /></div>
          </div>
          <div className="kv home-eta"><span>到着予定</span><span>{summary.card.etaLabel}</span></div>
          <div className="kv"><span>積荷</span><span>{summary.contract.cargoLabel}</span></div>
          <div className="kv"><span>到着期限</span><span>{summary.contract.deadlineLabel}</span></div>
          <div className="kv"><span>報酬</span><span className="home-reward">{summary.contract.rewardLabel}</span></div>
        </>}
        <div className="kv"><span>石炭</span><span>{fuelLabel}{summary.card.fuelWarning && <span className="fleet-badge fleet-badge--warning">燃料少</span>}</span></div>
        <div className="home-map"><HexMap fit="route" ships={[{ name: ship.name, hexId: summary.map.currentHexId }]} routeHexIds={summary.map.routeHexIds} currentHexId={summary.map.currentHexId} ariaLabel={`${ship.name}の航路といまの位置`} /></div>
      </section>

      {voyage && <details className="ship-detail-fold">
        <summary>航海の細かい記録</summary>
        <PlannedShipVoyageStatus clock={displayClock} ship={ship} voyage={voyage} contract={contract} />
      </details>}

      <details className="ship-detail-fold">
        <summary>石炭を積む・残りを見る</summary>
        <PortRefuelPanel key={ship.id} ship={ship} controls={refuelControls} />
      </details>

      <details className="ship-detail-fold">
        <summary>船の性能</summary>
        <ShipDesignPanel shipId={ship.id} />
      </details>

      <details className="ship-detail-fold">
        <summary>船の基本情報</summary>
        <section className="contract-card fleet-card">
          
          <div className="contract-facts">
            <div><span className="contract-fact-label">船種</span><span className="contract-fact-value">動力船</span></div>
            <div><span className="contract-fact-label">用途</span><span className="contract-fact-value">一般貨物船</span></div>
            <div><span className="contract-fact-label">積める容積</span><span className="contract-fact-value">{capacity ? formatCargoMeasure(capacity.maxCargoVolumeM3, "m³") : "未設定"}</span></div>
            <div><span className="contract-fact-label">積める重さ</span><span className="contract-fact-value">{capacity ? formatCargoMeasure(capacity.maxCargoWeightTons, "t") : "未設定"}</span></div>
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
