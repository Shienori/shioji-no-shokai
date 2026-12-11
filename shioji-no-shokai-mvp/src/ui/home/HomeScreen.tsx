import { useState } from "react";
import type { AcceptedContract, PortId, Ship, Voyage } from "../../domain/types";
import { getHomeShipView } from "../presenters/homeView";
import { ShipIllustration } from "../common/ShipIllustration";
import { HexMap } from "../map/HexMap";
import { ChartScreen } from "../map/ChartScreen";
import { CancelBeforeDeparture } from "../fleet/CancelBeforeDeparture";
import "../styles/home.css";

interface HomeScreenProps {
  ships: Ship[];
  voyage: Voyage | null;
  contract: AcceptedContract | null;
  nowMs: number;
  onOpenShip: (shipId: string) => void;
  onOpenBoard: (portId: PortId) => void;
  onCancelContract: (shipId: string) => void;
}

/**
 * ホーム。開いたら最初に「船がどこで、いつ着くか」が分かる画面。
 * 上の船の枠は、のちに3Dの船を眺める場所になる（今は仮の絵）。
 */
export function HomeScreen({ ships, voyage, contract, nowMs, onOpenShip, onOpenBoard, onCancelContract }: HomeScreenProps) {
  const [chartOpen, setChartOpen] = useState(false);
  return <section className="home" aria-label="ホーム">
    {ships.map((ship) => {
      const shipVoyage = voyage?.shipId === ship.id ? voyage : null;
      const shipContract = shipVoyage && contract?.id === shipVoyage.contractId ? contract : null;
      const view = getHomeShipView(ship, shipVoyage, shipContract, nowMs);
      return <article key={ship.id} className="home-ship">
        <div className="home-stage">
          <ShipIllustration sailing={view.sailing} label={ship.name} />
          <span className="home-stage-status">{view.card.statusLabel}</span>
        </div>
        <div className="home-card">
          <p className="home-ship-name">{ship.name}{view.card.fuelWarning && <span className="fleet-badge fleet-badge--warning">燃料少</span>}</p>
          <h2 className="home-headline">{view.headline}</h2>
          {view.contract ? <>
            <div className="progress-block">
              <div className="progress-heading"><span>航路の進み具合</span><span>{view.card.progressPercent}%</span></div>
              <div className="progress"><div style={{ width: `${view.card.progressPercent}%` }} /></div>
            </div>
            <div className="kv home-eta"><span>到着予定</span><span>{view.card.etaLabel}</span></div>
            <div className="kv"><span>積荷</span><span>{view.contract.cargoLabel}</span></div>
            <div className="kv"><span>到着期限</span><span>{view.contract.deadlineLabel}</span></div>
            <div className="kv"><span>報酬</span><span className="home-reward">{view.contract.rewardLabel}</span></div>
            <button type="button" className="home-map" aria-label="海図を広げる" onClick={() => setChartOpen(true)}><HexMap fit="route" ships={[{ name: ship.name, hexId: view.map.currentHexId }]} routeHexIds={view.map.routeHexIds} currentHexId={view.map.currentHexId} ariaLabel={`${ship.name}の航路といまの位置`} /></button>
            {view.card.canCancel && <CancelBeforeDeparture onCancel={() => onCancelContract(ship.id)} />}
          </> : <>
            <p className="home-idle">依頼を受けていません。依頼板で次の仕事を選びましょう。</p>
            <button className="btn btn-primary" type="button" onClick={() => onOpenBoard(view.boardPortId)}>依頼板を見る</button>
          </>}
          <button className="btn btn-secondary" type="button" onClick={() => onOpenShip(ship.id)}>船の詳細</button>
        </div>
      </article>;
    })}
    <button type="button" className="btn btn-secondary home-chart-open" onClick={() => setChartOpen(true)}>海図を広げる（風と予報）</button>
    {chartOpen && <ChartScreen ships={ships} voyage={voyage} contract={contract} nowMs={nowMs} onClose={() => setChartOpen(false)} />}
  </section>;
}
