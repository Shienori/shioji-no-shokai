import { useState } from "react";
import type { AcceptedContract, Ship, Voyage } from "../../domain/types";
import { getPlannedShipPresentation } from "../presenters/plannedShipPresentation";
import { PlanWeatherChart } from "./PlanWeatherChart";

interface Props { ships: Ship[]; voyage: Voyage; contract: AcceptedContract | null; currentRealTime: number; }
export function PlannedVoyageForecastMap({ ships, voyage, contract, currentRealTime }: Props) {
  const [capturedAt, setCapturedAt] = useState(() => Math.floor(currentRealTime));
  try {
    const ship = ships.find(item => item.id === voyage.shipId);
    if (!ship || !contract) throw new Error("Missing planned references");
    const model = getPlannedShipPresentation(ship, voyage, contract);
    const plan = voyage.plannedNavigation;
    return <section aria-label="確定航路の計画船位と閲覧用予報">
      <p className="route-editor-note">受注時に決めた航路と時刻で、いま出ている予報を重ねて表示します。</p>
      <button type="button" className="route-tool" onClick={() => setCapturedAt(Date.now())}>予報を取り直す</button>
      <PlanWeatherChart route={plan.route} baseRealTime={contract.acceptedAt} departureRealTime={plan.departureRealTime}
        plannedEtaRealTime={model.plannedEtaRealTime} selectedSpeedKnots={model.selectedSpeedKnots} forecastCapturedAt={capturedAt} ships={ships} />
    </section>;
  } catch {
    return <p role="alert">受注時に決めた航路と時刻を読み込めませんでした。</p>;
  }
}
