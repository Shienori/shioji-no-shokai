import { useEffect, useMemo, useRef, useState } from "react";
import type { AcceptedContract, Ship, Voyage } from "../../domain/types";
import { worldMap } from "../../data/map/worldMap";
import { hexMap } from "../../data/map/hexMap";
import { getPortById } from "../../data/ports";
import { createVoyagePlanForecast } from "../../domain/voyage/voyagePlanForecast";
import { getHomeShipView } from "../presenters/homeView";
import { getPlannedShipPresentation } from "../presenters/plannedShipPresentation";
import { getSeaPositionLabel } from "../presenters/locationLabel";
import { trapTabFocus, useModalBodyLock } from "../common/useModalDialog";
import { MAP_HEX_SIZE, getMapCenter, type MapPoint } from "./mapGeometry";
import { ChartPorts, ChartRoute, ChartShip, ChartTerrain, ChartWindField } from "./ChartLayers";
import { MapViewport, type MapCamera, type MapViewportHandle } from "./MapViewport";
import { computePlanWeatherView, PlanWeatherMarkers, PlanWeatherPanel } from "./PlanWeather";
import "../styles/worldMap.css";

interface Props {
  ships: Ship[];
  voyage: Voyage | null;
  contract: AcceptedContract | null;
  nowMs: number;
  onClose: () => void;
}

/** 全画面の海図の描画範囲：地図データのまわりに「未知の外洋」を広めにとり、縦長の画面でも余白が海になるようにする。 */
const HEX_WIDTH = Math.sqrt(3) * MAP_HEX_SIZE;
const centers = worldMap.terrain.map(getMapCenter);
const VIEW = {
  x: Math.min(...centers.map(point => point.x)) - HEX_WIDTH * 3,
  y: Math.min(...centers.map(point => point.y)) - MAP_HEX_SIZE * 1.5 * 6,
  width: Math.max(...centers.map(point => point.x)) - Math.min(...centers.map(point => point.x)) + HEX_WIDTH * 6,
  height: Math.max(...centers.map(point => point.y)) - Math.min(...centers.map(point => point.y)) + MAP_HEX_SIZE * 1.5 * 12,
};
const CONTENT_WIDTH = 900;
const SCALE = CONTENT_WIDTH / VIEW.width;
const toContent = (point: MapPoint) => ({ x: (point.x - VIEW.x) * SCALE, y: (point.y - VIEW.y) * SCALE });
const byId = new Map(hexMap.map(hex => [hex.id, hex]));
const ports = hexMap.filter(hex => hex.kind === "port").map(hex => ({ id: hex.id, name: getPortById(hex.portId!).name, content: toContent(getMapCenter(hex)) }));
const ARROWS = ["→", "↘", "↓", "↙", "←", "↖", "↑", "↗"];

/**
 * 海図を広げた画面。船を中心に開き、ドラッグ・ピンチで動かせる。
 * 「いまの海」はいま吹いている風、「風の予報」は受注時に決めた航路と時刻に予報を重ねる（つまみで時刻を動かす）。
 */
export function ChartScreen({ ships, voyage, contract, nowMs, onClose }: Props) {
  const dialog = useRef<HTMLDivElement>(null);
  const hud = useRef<HTMLDivElement>(null);
  const handle = useRef<MapViewportHandle | null>(null);
  const [mode, setMode] = useState<"now" | "forecast">("now");
  const [camera, setCamera] = useState<MapCamera | null>(null);
  const [capturedAt, setCapturedAt] = useState(() => Math.floor(nowMs));
  useModalBodyLock();
  useEffect(() => { dialog.current?.focus(); }, []);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") { event.stopPropagation(); close.current(); } };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const mainShip = ships.find(ship => ship.id === voyage?.shipId) ?? ships[0];
  const shipVoyage = mainShip && voyage?.shipId === mainShip.id ? voyage : null;
  const shipContract = shipVoyage && contract?.id === shipVoyage.contractId ? contract : null;
  const view = mainShip ? getHomeShipView(mainShip, shipVoyage, shipContract, nowMs) : null;
  const route = (view?.map.routeHexIds ?? []).flatMap(id => { const hex = byId.get(id); return hex ? [getMapCenter(hex)] : []; });
  const currentIndex = view ? view.map.routeHexIds.indexOf(view.map.currentHexId) : -1;

  const plan = useMemo(() => {
    if (!mainShip || !shipVoyage || !shipContract) return null;
    try {
      const model = getPlannedShipPresentation(mainShip, shipVoyage, shipContract);
      const navigation = shipVoyage.plannedNavigation;
      return { route: navigation.route, baseRealTime: shipContract.acceptedAt, departureRealTime: navigation.departureRealTime,
        plannedEtaRealTime: model.plannedEtaRealTime, selectedSpeedKnots: model.selectedSpeedKnots };
    } catch { return null; }
  }, [mainShip, shipVoyage, shipContract]);
  const forecast = useMemo(() => {
    if (!plan) return null;
    try { return createVoyagePlanForecast(plan.route, capturedAt); } catch { return null; }
  }, [plan, capturedAt]);
  const [percent, setPercent] = useState(() => plan ? Math.max(0, Math.min(100, (nowMs - plan.baseRealTime) / (plan.plannedEtaRealTime - plan.baseRealTime) * 100)) : 0);
  const weather = useMemo(() => plan ? computePlanWeatherView({ ...plan, forecast }, percent) : null, [plan, forecast, percent]);

  const markers = ships.flatMap(ship => {
    const hexId = ship.id === mainShip?.id && view ? view.map.currentHexId : ship.currentHexId;
    const hex = byId.get(hexId);
    if (!hex) return [];
    const center = getMapCenter(hex);
    const index = ship.id === mainShip?.id ? currentIndex : -1;
    const from = index >= 0 && index < route.length - 1 ? route[index] : route[index - 1];
    const to = index >= 0 && index < route.length - 1 ? route[index + 1] : route[index];
    const angle = from && to ? (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI : -90;
    const point = hex.kind === "port" ? { x: center.x + 12, y: center.y - 6 } : center;
    return [{ name: ship.name, point, angle }];
  });
  const focus = markers[0] ? toContent(markers[0].point) : undefined;

  // 画面の外にある港は、端に「港名と向き」の札を出す。押すとその港へ移る。
  const offscreen = camera ? ports.flatMap(port => {
    const x = camera.x + port.content.x * camera.scale;
    const y = camera.y + port.content.y * camera.scale;
    const top = 56;
    const bottom = Math.min(camera.height, (hud.current?.offsetTop ?? camera.height)) - 8;
    if (x >= 0 && x <= camera.width && y >= top && y <= bottom) return [];
    const cx = camera.width / 2, cy = (top + bottom) / 2;
    const angle = Math.atan2(y - cy, x - cx);
    const arrow = ARROWS[((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8];
    return [{ ...port, arrow, left: Math.max(8, Math.min(camera.width - 104, x - 48)), top: Math.max(top, Math.min(bottom - 28, y - 14)) }];
  }) : [];

  return <div className="chart-screen" role="dialog" aria-modal="true" aria-label="海図" tabIndex={-1} ref={dialog} onKeyDown={event => trapTabFocus(event, dialog)}>
    <MapViewport contentWidth={CONTENT_WIDTH} initialCenter={focus} initialZoom={2.3} maxZoom={7} anchorY={0.38} onCameraChange={setCamera} handleRef={handle}>
      <svg viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`} role="img" aria-label="潮路の海図：航路と船の位置" style={{ display: "block", width: "100%", height: "auto" }}>
        <ChartTerrain />
        {mode === "now" && <ChartWindField nowMs={nowMs} />}
        <ChartRoute points={route} doneCount={currentIndex + 1} />
        <ChartPorts />
        {mode === "forecast" && weather && <PlanWeatherMarkers view={weather} />}
        {markers.map((marker, index) => <ChartShip key={`${marker.name}-${index}`} point={marker.point} angleDeg={marker.angle} name={marker.name} />)}
      </svg>
    </MapViewport>
    <div className="chart-topbar">
      <div role="group" aria-label="海図の表示" className="chart-modes">
        <button type="button" aria-pressed={mode === "now"} onClick={() => setMode("now")}>いまの海</button>
        <button type="button" aria-pressed={mode === "forecast"} onClick={() => setMode("forecast")}>風の予報</button>
      </div>
      <button type="button" className="chart-close" onClick={onClose}>✕ 閉じる</button>
    </div>
    {offscreen.map(port => <button key={port.id} type="button" className="chart-offscreen" style={{ left: port.left, top: port.top }} onClick={() => handle.current?.centerOn(port.content)}>
      {port.name} {port.arrow}
    </button>)}
    <div className="chart-hud" ref={hud}>
      {view && mainShip && <>
        <div className="chart-hud-head">
          <b>{mainShip.name}{view.contract ? ` ・ ${view.headline}` : ""}</b>
          {view.contract && <span className="chart-hud-eta">{view.card.etaLabel}</span>}
        </div>
        <p className="chart-hud-sub">{view.contract ? `いまの位置：${getSeaPositionLabel(view.map.currentHexId)}` : view.headline}</p>
        {view.contract && <div className="chart-progress" aria-label={`航路の進み具合 ${view.card.progressPercent}%`}><div style={{ width: `${view.card.progressPercent}%` }} /></div>}
      </>}
      {mode === "now" && <p className="chart-hud-legend">薄い矢印は、いま吹いている風（矢印の向きへ吹いています）。{route.length > 1 && "金の線は通った航路、破線はこの先の航路です。"}</p>}
      {mode === "forecast" && (weather
        ? <PlanWeatherPanel view={weather} percent={percent} onPercentChange={setPercent} nowMs={nowMs} onRefresh={() => setCapturedAt(Date.now())} />
        : <p role="status" className="chart-hud-legend">{plan ? "受注時に決めた航路と時刻を確認できないため、予報を重ねられません。" : "依頼を受けると、航路の風の予報をここで見られます。"}</p>)}
    </div>
  </div>;
}
