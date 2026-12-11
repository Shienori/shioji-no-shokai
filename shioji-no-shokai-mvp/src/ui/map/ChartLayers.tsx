/*
 * 海図の絵を描く部品（地形・港・航路・船）。
 * 色はすべて CSS 変数（tokens.css の --chart-*）から取るので、テーマを差し替えると海図の見た目も変わる（将来の着せ替え用）。
 * 座標は mapGeometry の getMapCenter と同じ（HEX の中心、ピクセル単位）。
 */
import { worldMap } from "../../data/map/worldMap";
import { hexMap } from "../../data/map/hexMap";
import { getPortById } from "../../data/ports";
import { MAP_HEX_SIZE, getMapCenter, type MapPoint } from "./mapGeometry";
import { getWindAt } from "../../domain/weather/windTimeline";

const HEX_WIDTH = Math.sqrt(3) * MAP_HEX_SIZE;
const key = (q: number, r: number) => `${q},${r}`;
/** 画面上で 60°×i の向きにある隣の HEX（i=0 が右、時計回り）。 */
const NEIGHBORS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]] as const;

function corner(center: MapPoint, index: number, size = MAP_HEX_SIZE): MapPoint {
  const angle = ((60 * index - 30) * Math.PI) / 180;
  return { x: center.x + size * Math.cos(angle), y: center.y + size * Math.sin(angle) };
}
export function hexPoints(center: MapPoint, size = MAP_HEX_SIZE): string {
  return Array.from({ length: 6 }, (_, index) => {
    const point = corner(center, index, size);
    return `${point.x.toFixed(1)},${point.y.toFixed(1)}`;
  }).join(" ");
}
const pathOf = (points: readonly MapPoint[]) => points.map(point => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ");

const terrain = worldMap.terrain.map(cell => ({ cell, center: getMapCenter(cell) }));
const terrainKeys = new Set(worldMap.terrain.map(cell => key(cell.q, cell.r)));
const landKeys = new Set(worldMap.terrain.filter(cell => cell.kind === "land").map(cell => key(cell.q, cell.r)));
const portHexes = hexMap.filter(hex => hex.kind === "port").map(hex => ({ hex, center: getMapCenter(hex), name: getPortById(hex.portId!).name }));

/** 陸と海の境目（海岸線）。 */
const coastPath = worldMap.terrain.filter(cell => cell.kind === "land").flatMap(cell => {
  const center = getMapCenter(cell);
  return NEIGHBORS.flatMap(([dq, dr], index) => {
    if (landKeys.has(key(cell.q + dq, cell.r + dr))) return [];
    const a = corner(center, index);
    const b = corner(center, index + 1);
    return [`M${a.x.toFixed(1)},${a.y.toFixed(1)}L${b.x.toFixed(1)},${b.y.toFixed(1)}`];
  });
}).join("");

/** 地図データの外側（まだ知らない外洋）として薄く描く HEX。 */
const bounds = {
  minX: Math.min(...terrain.map(item => item.center.x)), maxX: Math.max(...terrain.map(item => item.center.x)),
  minY: Math.min(...terrain.map(item => item.center.y)), maxY: Math.max(...terrain.map(item => item.center.y)),
};
const FOG_MARGIN = HEX_WIDTH * 5;
const fogCells: MapPoint[] = [];
for (let q = -20; q <= 25; q += 1) for (let r = -20; r <= 15; r += 1) {
  if (terrainKeys.has(key(q, r))) continue;
  const center = getMapCenter({ q, r });
  if (center.x < bounds.minX - FOG_MARGIN || center.x > bounds.maxX + FOG_MARGIN || center.y < bounds.minY - FOG_MARGIN || center.y > bounds.maxY + FOG_MARGIN) continue;
  fogCells.push(center);
}
/** 陸の飾り（山）を置く HEX。毎回同じ場所になるよう座標から決める。 */
const hasMountain = (q: number, r: number) => ((q * 7 + r * 13) % 5 + 5) % 5 === 0;

/** 海・陸・海岸線・外洋。 */
export function ChartTerrain() {
  return <g aria-hidden="true">
    <rect x={bounds.minX - FOG_MARGIN * 3} y={bounds.minY - FOG_MARGIN * 3} width={bounds.maxX - bounds.minX + FOG_MARGIN * 6} height={bounds.maxY - bounds.minY + FOG_MARGIN * 6} style={{ fill: "var(--chart-bg)" }} />
    {fogCells.map(center => <polygon key={`fog-${center.x},${center.y}`} points={hexPoints(center)} style={{ fill: "var(--chart-fog)", stroke: "var(--chart-fog-line)" }} strokeWidth={0.6} />)}
    {terrain.map(({ cell, center }) => <polygon key={`t-${cell.q},${cell.r}`} points={hexPoints(center)} data-terrain={cell.kind}
      style={cell.kind === "land" ? { fill: "var(--chart-land)", stroke: "var(--chart-land-line)" } : { fill: cell.kind === "coastal_water" ? "var(--chart-coastal)" : "var(--chart-ocean)", stroke: "var(--chart-grid)" }} strokeWidth={0.8} />)}
    {terrain.filter(({ cell }) => cell.kind === "land" && hasMountain(cell.q, cell.r)).map(({ cell, center }) =>
      <path key={`m-${cell.q},${cell.r}`} d={`M${center.x - 7},${center.y + 4} l4,-7 l4,7 M${center.x},${center.y + 5} l4,-6 l4,6`} fill="none" strokeWidth={1.2} style={{ stroke: "var(--chart-land-mark)" }} />)}
    <path d={coastPath} fill="none" strokeWidth={1.4} strokeLinecap="round" style={{ stroke: "var(--chart-coast)" }} />
  </g>;
}

/** 港のあかりと名札。 */
export function ChartPorts({ labels = true }: { labels?: boolean }) {
  return <g>
    {portHexes.map(({ hex, center }) => <g key={hex.id} aria-hidden="true">
      <circle cx={center.x} cy={center.y} r={15} opacity={0.22} style={{ fill: "var(--chart-port-glow)" }} />
      <circle cx={center.x} cy={center.y} r={6.5} strokeWidth={1.2} style={{ fill: "var(--chart-port)", stroke: "var(--chart-port-ring)" }} />
      <path d={`M${center.x},${center.y - 3.5}v7 M${center.x - 3},${center.y + 1.5}q3,3 6,0`} fill="none" strokeWidth={1.2} style={{ stroke: "var(--chart-marker-bg)" }} />
    </g>)}
    {labels && portHexes.map(({ hex, center, name }) => {
      const width = name.length * 10 + 10;
      return <g key={`label-${hex.id}`} transform={`translate(${center.x} ${center.y + 17})`}>
        <rect x={-width / 2} y={-8} width={width} height={15} rx={7.5} strokeWidth={0.8} style={{ fill: "var(--chart-label-bg)", stroke: "var(--chart-port)" }} strokeOpacity={0.7} />
        <text y={3.5} textAnchor="middle" fontSize={9.5} fontWeight={700} style={{ fill: "var(--chart-label)" }}>{name}</text>
      </g>;
    })}
  </g>;
}

/** 航路。doneCount 個目の点までを「通った道」として濃く描き、残りは破線。 */
export function ChartRoute({ points, doneCount = 0, muted = false, dashed = false }: { points: readonly MapPoint[]; doneCount?: number; muted?: boolean; dashed?: boolean }) {
  if (points.length < 2) return null;
  const color = muted ? "var(--chart-route-other)" : "var(--chart-route)";
  const done = points.slice(0, Math.max(0, Math.min(points.length, doneCount)));
  return <g pointerEvents="none">
    <polyline points={pathOf(points)} fill="none" strokeWidth={2.4} strokeDasharray="5 4" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: color }} strokeOpacity={dashed ? 0.9 : 0.6} />
    {!dashed && done.length > 1 && <>
      <polyline points={pathOf(done)} fill="none" strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" style={{ stroke: color }} strokeOpacity={0.18} />
      <polyline points={pathOf(done)} fill="none" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" style={{ stroke: color }} />
    </>}
  </g>;
}

/** 船（上から見た形）。angleDeg は画面上の進む向き（0=右、90=下）。 */
export function ChartShip({ point, angleDeg, name }: { point: MapPoint; angleDeg: number; name?: string }) {
  const tagWidth = name ? name.length * 9.5 + 12 : 0;
  return <g data-chart-ship={name ?? ""}>
    {name && <title>{name}</title>}
    <g transform={`translate(${point.x} ${point.y}) rotate(${angleDeg + 90})`}>
      <path d="M0,10 q-4,8 -7,16 M0,10 q4,8 7,16" fill="none" strokeWidth={1.2} style={{ stroke: "var(--chart-wake)" }} />
      <circle r={16} fill="none" strokeWidth={1} strokeDasharray="2 3" style={{ stroke: "var(--chart-route)" }} strokeOpacity={0.7} />
      <path d="M0,-11 C5,-6 5,4 4,9 L-4,9 C-5,4 -5,-6 0,-11Z" strokeWidth={1.3} style={{ fill: "var(--chart-ship)", stroke: "var(--chart-route)" }} />
      <rect x={-2.2} y={-3} width={4.4} height={5} fill="#c0392b" />
    </g>
    {name && <g transform={`translate(${point.x} ${point.y - 26})`}>
      <rect x={-tagWidth / 2} y={-8} width={tagWidth} height={15} rx={4} style={{ fill: "var(--chart-ship-tag)" }} />
      <text y={3.5} textAnchor="middle" fontSize={9} fontWeight={800} style={{ fill: "var(--chart-ship-tag-text)" }}>{name}</text>
    </g>}
  </g>;
}

/** いま吹いている風を、海のマスごとに薄い矢印で描く（矢印は風が吹いていく向き、長さは風の強さ）。 */
export function ChartWindField({ nowMs }: { nowMs: number }) {
  const arrows = hexMap.filter(hex => hex.kind === "sea").flatMap(hex => {
    try { return [{ hex, wind: getWindAt(hex.id, nowMs).wind }]; } catch { return []; }
  });
  return <g aria-hidden="true" pointerEvents="none" data-wind-field={arrows.length}>
    {arrows.map(({ hex, wind }) => {
      const center = getMapCenter(hex);
      if (wind.fromDeg === null || wind.speedMps <= 0) return <circle key={hex.id} cx={center.x} cy={center.y} r={2} fill="none" strokeWidth={1} style={{ stroke: "var(--chart-wake)" }} />;
      const length = 3 + Math.min(10, wind.speedMps) * 0.5;
      return <path key={hex.id} transform={`translate(${center.x} ${center.y}) rotate(${(wind.fromDeg + 180) % 360})`}
        d={`M0,${length} L0,${-length} M-2.5,${-length + 3} L0,${-length} L2.5,${-length + 3}`} fill="none" strokeWidth={1.1} strokeLinecap="round" style={{ stroke: "var(--chart-wake)" }} />;
    })}
  </g>;
}
