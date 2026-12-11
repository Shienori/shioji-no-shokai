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
  /** 到着予定の「あと何分」を出す基準の時刻。 */
  nowMs: number;
}

export function FleetCard({
  ship,
  voyage,
  contract,
  onSelectShip,
  onCancelContract,
  nowMs,
}: FleetCardProps) {
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const { statusLabel, progressPercent, currentLocation, routeLabel, etaLabel, hasContract, fuelWarning, hasArrived, canCancel } =
    getFleetCardView(ship, voyage, contract, nowMs);

  return (
    <article className={`contract-card fleet-card fleet-card--${ship.status}`}>
      <div className="contract-card-heading">
        <h3>{ship.name}</h3>
        <span className="contract-card-detail">{statusLabel}</span>
        {hasArrived && <span className="fleet-badge fleet-badge--arrival">到着</span>}
        {fuelWarning && <span className="fleet-badge fleet-badge--warning">燃料少</span>}
      </div>

      {routeLabel && <p className="contract-card-route">{routeLabel}</p>}

      <div className="kv"><span>いまの位置</span><span>{currentLocation}</span></div>

      {hasContract && <>
        <div className="progress-block">
          <div className="progress-heading">
            <span>航路の進み具合</span>
            <span>{progressPercent}%</span>
          </div>
          <div className="progress">
            <div style={{ width: `${progressPercent}%` }} />
          </div>
        </div>
        <div className="kv"><span>到着予定</span><span>{etaLabel}</span></div>
      </>}
      {!hasContract && <p className="contract-card-detail">依頼を受けていません。依頼板から次の依頼を選べます。</p>}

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
