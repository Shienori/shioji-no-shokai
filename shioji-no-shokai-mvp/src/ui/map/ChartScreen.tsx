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
import { ChartPorts, ChartRoute, ChartShip, ChartTerrain } from "./ChartLayers";
import { MapViewport, type MapCamera, type MapViewportHandle } from "./MapViewport";
import { computePlanWeatherView, PlanWeatherMarkers, PlanWeatherVerdict } from "./PlanWeather";
import { PressureMarks, WEATHER_LEGEND, WeatherTint, WindFlow, systemsFor } from "./WeatherOverlay";
import { getWindForecastIssueTime, WIND_FORECAST_LOOKAHEAD_MS } from "../../domain/weather/windForecast";
import { getLocalHourOfDay } from "../../domain/weather/windTimeline";
import { formatClockTime } from "../presenters/arrivalTime";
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

type Layer = "wind" | "weather" | "pressure";
const LAYERS: { id: Layer; label: string }[] = [{ id: "wind", label: "風" }, { id: "weather", label: "天候" }, { id: "pressure", label: "気圧" }];
const STEP_MS = 10 * 60_000;
/** 海図の夜の暗さ（0〜1）。現実の時刻（日本時間）で、5〜7時に明け、17〜19時に暮れる。 */
export function nightDarkness(hour: number): number {
  if (hour >= 7 && hour < 17) return 0;
  if (hour >= 5 && hour < 7) return (7 - hour) / 2;
  if (hour >= 17 && hour < 19) return (hour - 17) / 2;
  return 1;
}
const formatOffset = (ms: number) => { const minutes = Math.round(ms / 60_000); const h = Math.floor(minutes / 60), m = minutes % 60; return h === 0 ? `${m}分後` : m === 0 ? `${h}時間後` : `${h}時間${m}分後`; };

/**
 * 海図を広げた画面。船を中心に開き、ドラッグ・ピンチで動かせる。
 * 上のボタンで「風・天候・気圧」の層を出し入れし、下のつまみで「いま」から1日先（予報）まで時刻を動かす。
 * 航海中は、選んだ時刻の予定位置と、予報どおりなら期限に間に合うかを出す。
 */
export function ChartScreen({ ships, voyage, contract, nowMs, onClose }: Props) {
  const dialog = useRef<HTMLDivElement>(null);
  const hud = useRef<HTMLDivElement>(null);
  const handle = useRef<MapViewportHandle | null>(null);
  const [layers, setLayers] = useState<Record<Layer, boolean>>({ wind: true, weather: true, pressure: true });
  const [offsetMs, setOffsetMs] = useState(0);
  const [detail, setDetail] = useState(false);
  const [camera, setCamera] = useState<MapCamera | null>(null);
  const [capturedAt] = useState(() => Math.floor(nowMs));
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
        plannedEtaRealTime: model.plannedEtaRealTime, selectedSpeedKnots: model.selectedSpeedKnots,
        loadSpeedFactor: navigation.settings.loadSpeedFactor, deadlineRealTime: shipContract.deadlineAt };
    } catch { return null; }
  }, [mainShip, shipVoyage, shipContract]);
  const forecast = useMemo(() => {
    if (!plan) return null;
    try { return createVoyagePlanForecast(plan.route, capturedAt); } catch { return null; }
  }, [plan, capturedAt]);
  // 10分刻みにそろえると、つまみを動かさない間は描き直さずにすむ。
  const baseMs = Math.floor(nowMs / STEP_MS) * STEP_MS;
  const targetMs = offsetMs === 0 ? baseMs : baseMs + offsetMs;
  const source = useMemo(() => ({ targetMs, issuedAt: offsetMs === 0 ? null : getWindForecastIssueTime(baseMs) }), [targetMs, offsetMs, baseMs]);
  const systems = useMemo(() => systemsFor(source), [source]);
  const weather = useMemo(() => plan ? computePlanWeatherView({ ...plan, forecast }, Math.max(targetMs, plan.baseRealTime)) : null, [plan, forecast, targetMs]);
  const night = nightDarkness(getLocalHourOfDay(targetMs));
  const severe = systems.find(system => system.severe && system.strength > 0.5 && Math.hypot(system.eastNm, system.northNm) < 600);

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
        {layers.weather && <WeatherTint source={source} view={VIEW} systems={systems} />}
        {layers.wind && <WindFlow source={source} view={VIEW} systems={systems} />}
        {night > 0 && <rect x={VIEW.x} y={VIEW.y} width={VIEW.width} height={VIEW.height} className="chart-night" style={{ opacity: night * 0.5 }} data-night={night.toFixed(2)} pointerEvents="none" />}
        <ChartRoute points={route} doneCount={currentIndex + 1} />
        <ChartPorts />
        {layers.pressure && <PressureMarks source={source} view={VIEW} systems={systems} />}
        {weather && offsetMs > 0 && <PlanWeatherMarkers view={weather} />}
        {markers.map((marker, index) => <ChartShip key={`${marker.name}-${index}`} point={marker.point} angleDeg={marker.angle} name={marker.name} />)}
      </svg>
    </MapViewport>
    <div className="chart-topbar">
      <div role="group" aria-label="海図に重ねる層" className="chart-modes">
        {LAYERS.map(layer => <button key={layer.id} type="button" aria-pressed={layers[layer.id]} onClick={() => setLayers(current => ({ ...current, [layer.id]: !current[layer.id] }))}>{layer.label}</button>)}
      </div>
      <button type="button" className="chart-close" onClick={onClose}>✕ 閉じる</button>
    </div>
    {offscreen.map(port => <button key={port.id} type="button" className="chart-offscreen" style={{ left: port.left, top: port.top }} onClick={() => handle.current?.centerOn(port.content)}>
      {port.name} {port.arrow}
    </button>)}
    <div className={`chart-hud${detail ? " is-detail" : ""}`} ref={hud}>
      {view && mainShip && <>
        <div className="chart-hud-head">
          <b>{mainShip.name}{view.contract ? ` ・ ${view.headline}` : ""}</b>
          {view.contract && <span className="chart-hud-eta">{view.card.etaLabel}</span>}
        </div>
        {detail && <p className="chart-hud-sub">{view.contract ? `いまの位置：${getSeaPositionLabel(view.map.currentHexId)}` : view.headline}</p>}
        {detail && view.contract && <div className="chart-progress" aria-label={`航路の進み具合 ${view.card.progressPercent}%`}><div style={{ width: `${view.card.progressPercent}%` }} /></div>}
      </>}
      <label className="chart-time">
        <span className="chart-time-label">{offsetMs === 0 ? "いまの海" : `予報（${formatOffset(offsetMs)}）`} <strong>{formatClockTime(targetMs, nowMs)}</strong></span>
        <input aria-label="表示する時刻（いまから1日先まで）" type="range" min={0} max={WIND_FORECAST_LOOKAHEAD_MS} step={STEP_MS} value={offsetMs} onChange={event => setOffsetMs(Number(event.target.value))} />
        {detail && <span className="chart-time-ends"><span>いま</span><span>つまみを動かすと予報の風・天候・気圧に変わります</span><span>1日先</span></span>}
      </label>
      <div className="chart-hud-summary">
        {severe && <span className="chart-chip is-bad">大きな低気圧が近くにあります</span>}
        {weather && !detail && <PlanWeatherVerdict view={weather} nowMs={nowMs} compact />}
        <button type="button" className="chart-detail-toggle" aria-expanded={detail} onClick={() => setDetail(value => !value)}>{detail ? "たたむ ▴" : "詳しく ▾"}</button>
      </div>
      {detail && <>
        <p className="chart-hud-legend weather-legend">
          {layers.wind && <span><i className="legend-line is-light" />弱い風 <i className="legend-line is-fresh" />やや強い <i className="legend-line is-strong" />強い</span>}
          {layers.weather && <span>{WEATHER_LEGEND.map(item => <span key={item.kind}><i className={`legend-swatch is-${item.kind}`} />{item.label} </span>)}</span>}
          {layers.pressure && <span>「低」低気圧・「高」高気圧、点線はこの先の進路</span>}
        </p>
        {weather
          ? <PlanWeatherVerdict view={weather} nowMs={nowMs} />
          : plan && <p role="status" className="chart-hud-legend">受注時に決めた航路と時刻を確認できないため、予報を重ねられません。</p>}
      </>}
    </div>
  </div>;
}
