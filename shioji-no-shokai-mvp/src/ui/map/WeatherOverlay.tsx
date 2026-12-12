/*
 * 海図に重ねる天気の層（仮）。
 * - 風：風に沿って流れる細い線（アニメーション）。色の濃さで風の強さ。
 * - 天候：マスを薄く色分け（晴れ・くもり・雨・荒れ）。気圧と風の強さから決める。
 * - 気圧：低気圧・高気圧の「低」「高」の印と、この先の進路（点線と時刻の目盛り）。
 * 「いま」は実況、先の時刻は予報（気圧系の位置を少しずらしたもの）で描く。
 */
import { worldMap } from "../../data/map/worldMap";
import type { Vector } from "../../domain/weather/coastalWind";
import { getSystemsAt, nmToWorld, pressureAnomalyHpa, classifyWeather, realToGameHours, worldToNm, WEATHER_LABELS } from "../../domain/weather/pressureSystems";
import type { PressureSystem, WeatherKind } from "../../domain/weather/pressureSystems";
import { getSynopticWindAtPoint } from "../../domain/weather/windTimeline";
import { getForecastSystems, getWindForecastIssueTime, WIND_FORECAST_HORIZON_MS } from "../../domain/weather/windForecast";
import { MAP_HEX_SIZE, getMapCenter, type MapPoint } from "./mapGeometry";
import { hexPoints } from "./ChartLayers";

export interface WeatherSource { targetMs: number; issuedAt: number | null; }
export interface ViewBox { x: number; y: number; width: number; height: number; }

const HOUR_MS = 3_600_000;
const S = MAP_HEX_SIZE;
/** 画面（ピクセル）と海図座標の変換。getMapCenter と同じ向き（北が上）。 */
const toWorld = (point: MapPoint): Vector => ({ east: point.x / S, north: -point.y / S });
const toPixel = (point: Vector): MapPoint => ({ x: point.east * S, y: -point.north * S });

export function systemsFor(source: WeatherSource): PressureSystem[] {
  return source.issuedAt === null ? getSystemsAt(realToGameHours(source.targetMs)) : getForecastSystems(source.targetMs, source.issuedAt);
}

const landKeys = new Set(worldMap.terrain.filter(cell => cell.kind === "land").map(cell => `${cell.q},${cell.r}`));
function gridCells(view: ViewBox) {
  const cells: { key: string; center: MapPoint }[] = [];
  for (let q = -30; q <= 35; q++) for (let r = -30; r <= 25; r++) {
    if (landKeys.has(`${q},${r}`)) continue;
    const center = getMapCenter({ q, r });
    if (center.x < view.x - S || center.x > view.x + view.width + S || center.y < view.y - S || center.y > view.y + view.height + S) continue;
    cells.push({ key: `${q},${r}`, center });
  }
  return cells;
}

/** 天候の薄い色。晴れは塗らない。 */
export function WeatherTint({ source, view, systems }: { source: WeatherSource; view: ViewBox; systems: readonly PressureSystem[] }) {
  const cells = gridCells(view).flatMap(({ key, center }) => {
    const world = toWorld(center);
    const wind = getSynopticWindAtPoint(world, systems, source.targetMs);
    const kind = classifyWeather(pressureAnomalyHpa(systems, worldToNm(world)), Math.hypot(wind.east, wind.north));
    return kind === "clear" ? [] : [{ key, center, kind }];
  });
  return <g aria-hidden="true" pointerEvents="none" data-weather-cells={cells.length}>
    {cells.map(cell => <polygon key={cell.key} points={hexPoints(cell.center)} className={`weather-tint is-${cell.kind}`} />)}
  </g>;
}

/** 風の流れ：格子状に置いた点から、風に沿って線をのばす。 */
export function WindFlow({ source, view, systems }: { source: WeatherSource; view: ViewBox; systems: readonly PressureSystem[] }) {
  const spacing = S * 1.6;
  const lines: { key: string; d: string; band: string; delay: number }[] = [];
  let n = 0;
  for (let y = view.y + spacing / 2; y < view.y + view.height; y += spacing) {
    for (let x = view.x + spacing / 2; x < view.x + view.width; x += spacing) {
      n++;
      // 毎回同じ場所になるよう、格子の番号から少しずらす。
      const jx = ((n * 37) % 11 - 5) / 11 * spacing * 0.6, jy = ((n * 53) % 13 - 6) / 13 * spacing * 0.6;
      let point = { x: x + jx, y: y + jy };
      const points = [point];
      let total = 0;
      for (let step = 0; step < 9; step++) {
        const wind = getSynopticWindAtPoint(toWorld(point), systems, source.targetMs);
        const speed = Math.hypot(wind.east, wind.north);
        if (speed < 0.3) break;
        total += speed;
        const length = 2.2 + speed * 0.55;
        point = { x: point.x + wind.east / speed * length, y: point.y - wind.north / speed * length };
        points.push(point);
      }
      if (points.length < 3) continue;
      const mean = total / (points.length - 1);
      const band = mean >= 11 ? "strong" : mean >= 6 ? "fresh" : "light";
      lines.push({ key: `${x},${y}`, band, delay: (n * 0.37) % 3,
        d: points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join("") });
    }
  }
  return <g aria-hidden="true" pointerEvents="none" data-wind-lines={lines.length}>
    {lines.map(line => <path key={line.key} d={line.d} className={`wind-flow is-${line.band}`} style={{ animationDelay: `-${line.delay.toFixed(2)}s` }} />)}
  </g>;
}

/** 低気圧・高気圧の印と、この先の進路。trackHours は進路に打つ目盛り（実時間、時間後）。 */
export function PressureMarks({ source, systems, view, trackHours = [0.5, 1, 1.5, 2, 3] }: { source: WeatherSource; systems: readonly PressureSystem[]; view: ViewBox; trackHours?: number[] }) {
  const inside = (p: MapPoint, margin = 0) => p.x >= view.x - margin && p.x <= view.x + view.width + margin && p.y >= view.y - margin && p.y <= view.y + view.height + margin;
  const shown = systems.filter(system => system.strength > 0.15);
  return <g pointerEvents="none" data-pressure-systems={shown.length}>
    {shown.map(system => {
      const center = toPixel(nmToWorld({ east: system.eastNm, north: system.northNm }));
      const radiusPx = system.radiusNm / (15 / Math.sqrt(3)) * S;
      const later = trackHours.flatMap(hours => {
        const target = source.targetMs + hours * HOUR_MS;
        const issuedAt = source.issuedAt ?? getWindForecastIssueTime(Math.floor(source.targetMs));
        if (target >= issuedAt + WIND_FORECAST_HORIZON_MS) return [];
        const next = getForecastSystems(target, issuedAt).find(item => item.kind === system.kind && item.index === system.index);
        return next ? [{ hours, point: toPixel(nmToWorld({ east: next.eastNm, north: next.northNm })) }] : [];
      });
      const isLow = system.kind === "low";
      const label = isLow ? "低" : "高";
      const badge = system.severe ? 17 : 13;
      const hpa = Math.round(1013 + system.centerHpa);
      // 中心が描画範囲の外なら、範囲の端に寄せて向きの矢印をつける。
      const clamped = { x: Math.max(view.x + 18, Math.min(view.x + view.width - 18, center.x)), y: Math.max(view.y + 18, Math.min(view.y + view.height - 18, center.y)) };
      const offView = !inside(center);
      return <g key={`${system.kind}-${system.index}`} className={`pressure-mark is-${system.kind}${system.severe ? " is-severe" : ""}`} data-pressure={system.kind}>
        {!offView && [1, 1.8, 2.6].map(scale => <circle key={scale} cx={center.x} cy={center.y} r={radiusPx * scale * 0.55} className="pressure-ring" />)}
        {later.length > 0 && <polyline points={[center, ...later.map(item => item.point)].map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")} className="pressure-track" />}
        {later.filter(item => inside(item.point, -10)).map(item => <g key={item.hours} transform={`translate(${item.point.x} ${item.point.y})`}>
          <circle r={3} className="pressure-tick" />
          <text x={5} y={-5} className="pressure-tick-label">{item.hours}時間後</text>
        </g>)}
        <g transform={`translate(${(offView ? clamped : center).x} ${(offView ? clamped : center).y})`}>
          <title>{`${system.severe ? "大きく強い低気圧" : isLow ? "低気圧" : "高気圧"} ${hpa}hPa（中心${offView ? "は海図の外" : ""}）`}</title>
          <circle r={badge} className={`pressure-badge${system.severe ? " is-severe" : ""}`} />
          <text y={5} textAnchor="middle" className="pressure-badge-text">{label}</text>
          <text y={badge + 11} textAnchor="middle" className="pressure-hpa">{hpa}{offView ? ` ${arrowTo(clamped, center)}` : ""}</text>
        </g>
      </g>;
    })}
  </g>;
}
const ARROWS = ["→", "↘", "↓", "↙", "←", "↖", "↑", "↗"];
function arrowTo(from: MapPoint, to: MapPoint): string {
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  return ARROWS[((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8];
}

export const WEATHER_LEGEND: { kind: WeatherKind; label: string }[] = (["cloudy", "rain", "storm"] as const).map(kind => ({ kind, label: WEATHER_LABELS[kind] }));
