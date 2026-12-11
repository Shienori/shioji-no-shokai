import { useState } from "react";
import type { AcceptedContract, Ship, Voyage } from "../../domain/types";
import { MapViewport } from "./MapViewport";
import { PlannedVoyageForecastMap } from "./PlannedVoyageForecastMap";
import "../styles/worldMap.css";

interface WorldMapTabProps {
  ships: Ship[];
  voyage: Voyage | null;
  contract: AcceptedContract | null;
  /** 計画船位と予報を出す基準の時刻。 */
  currentRealTime: number;
}

export function WorldMapTab({ ships, voyage, contract, currentRealTime }: WorldMapTabProps) {
  const [mode, setMode] = useState<"current" | "forecast">("current");
  return <section className="world-map-tab" aria-label="世界海図">
    <div role="group" aria-label="海図の表示モード">
      <button type="button" aria-pressed={mode === "current"} onClick={() => setMode("current")}>現在</button>
      <button type="button" aria-pressed={mode === "forecast"} onClick={() => setMode("forecast")}>予報</button>
    </div>
    {mode === "current" ? <MapViewport /> : voyage?.plannedNavigation !== undefined
      ? <PlannedVoyageForecastMap key={voyage.id} ships={ships} voyage={voyage} contract={contract} currentRealTime={currentRealTime} />
      : <p role="status">受注後、確定した航路の計画船位と予報を表示します。</p>}
  </section>;
}
