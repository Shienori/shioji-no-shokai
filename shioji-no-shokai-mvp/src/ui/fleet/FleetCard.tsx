import { useState } from "react";
import type { AcceptedContract, Ship, Voyage } from "../../domain/types";
import { getFleetCardView } from "../presenters/fleetCardView";
import "./FleetCard.css";

interface FleetCardProps {
  ship: Ship;
  voyage: Voyage | null;
  contract: AcceptedContract | null;
  onSelectShip: (shipId: string) => void;
  onCancelContract: (shipId: string) => void;
}

export function FleetCard({
  ship,
  voyage,
  contract,
  onSelectShip,
  onCancelContract,
}: FleetCardProps) {
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const { statusLabel, progressPercent, currentLocation, routeLabel, etaLabel, fuelWarning, hasArrived, canCancel } =
    getFleetCardView(ship, voyage, contract);

  return (
    <article className={`contract-card fleet-card fleet-card--${ship.status}`}>
      <div className="contract-card-heading">
        <h3>{ship.name}</h3>
        <span className="contract-card-detail">{statusLabel}</span>
        {hasArrived && <span className="fleet-badge fleet-badge--arrival">到着</span>}
        {fuelWarning && <span className="fleet-badge fleet-badge--warning">燃料少</span>}
      </div>

      <div className="contract-card-route">
        <span>{routeLabel}</span>
      </div>

      <div className="contract-card-route">
        <span>現在位置</span>
        <span className="contract-route-arrow">→</span>
        <span>{currentLocation}</span>
      </div>

      <div className="progress-block">
        <div className="progress-heading">
          <span>進捗</span>
          <span>{progressPercent}%</span>
        </div>
        <div className="progress">
          <div style={{ width: `${progressPercent}%` }} />
        </div>
      </div>

      <div className="contract-card-route">
        <span>到着予想</span>
        <span className="contract-route-arrow">→</span>
        <span>{etaLabel}</span>
      </div>

      <div className="fleet-card-actions">
        {canCancel && !confirmingCancel && (
          <button className="btn btn-secondary" type="button" onClick={() => setConfirmingCancel(true)}>
            出発前に取り消す
          </button>
        )}
        {canCancel && confirmingCancel && (
          <div className="fleet-cancel-confirm" role="group" aria-label="取り消しの確認">
            <p>取り消すと依頼主の評判が下がります。燃料の前払いは全額戻ります。</p>
            <button className="btn btn-primary" type="button" onClick={() => { setConfirmingCancel(false); onCancelContract(ship.id); }}>
              取り消す
            </button>
            <button className="btn btn-secondary" type="button" onClick={() => setConfirmingCancel(false)}>
              やめる
            </button>
          </div>
        )}
        <button
          className="ship-detail-button"
          type="button"
          onClick={() => onSelectShip(ship.id)}
        >
          詳細
        </button>
      </div>
    </article>
  );
}
