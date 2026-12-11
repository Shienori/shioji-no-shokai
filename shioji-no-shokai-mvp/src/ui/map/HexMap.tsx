import { worldMap } from "../../data/map/worldMap";
import { hexMap } from "../../data/map/hexMap";
import { MAP_HEX_SIZE, getMapCenter, getMapViewBox, type MapPoint } from "./mapGeometry";
import { ChartPorts, ChartRoute, ChartShip, ChartTerrain } from "./ChartLayers";

interface ShipMarker { name: string; hexId: string; }
interface HexMapProps {
  ships?: ShipMarker[];
  routeHexIds?: string[];
  /** いま船がいる HEX。航路のうちここまでを「通った道」として描く。 */
  currentHexId?: string;
  /** all＝海図全体（横に広い）／route＝航路と船のまわりだけを切り出す（小さな海図用）。 */
  fit?: "all" | "route";
  ariaLabel?: string;
}

const byId = new Map(hexMap.map(hex => [hex.id, hex]));
const allViewBox = getMapViewBox(worldMap.terrain.map(getMapCenter));
const MINI_ASPECT = 1.4;
const MINI_MIN_WIDTH = 240;

/** 航路と船が収まる、横長の切り出し範囲。名札が切れないよう上下左右に余白をとる。 */
export function getRouteViewBox(points: readonly MapPoint[]): string {
  if (points.length === 0) return allViewBox;
  const minX = Math.min(...points.map(point => point.x)) - MAP_HEX_SIZE * 2.2;
  const maxX = Math.max(...points.map(point => point.x)) + MAP_HEX_SIZE * 2.2;
  const minY = Math.min(...points.map(point => point.y)) - MAP_HEX_SIZE * 2;
  const maxY = Math.max(...points.map(point => point.y)) + MAP_HEX_SIZE * 2;
  let width = Math.max(MINI_MIN_WIDTH, maxX - minX);
  let height = width / MINI_ASPECT;
  if (height < maxY - minY) { height = maxY - minY; width = height * MINI_ASPECT; }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  return `${(cx - width / 2).toFixed(1)} ${(cy - height / 2).toFixed(1)} ${width.toFixed(1)} ${height.toFixed(1)}`;
}

/** 船の向き：航路の次の点へ。最後の点にいれば直前の点から来た向き。航路がなければ上向き。 */
function getHeading(route: readonly MapPoint[], index: number): number {
  if (index < 0 || route.length < 2) return -90;
  const from = index < route.length - 1 ? route[index] : route[index - 1];
  const to = index < route.length - 1 ? route[index + 1] : route[index];
  return (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
}

export function HexMap({ ships = [], routeHexIds = [], currentHexId, fit = "all", ariaLabel = "海図" }: HexMapProps) {
  if (worldMap.terrain.length === 0) return <p>海図データがありません。</p>;
  const route = routeHexIds.flatMap(id => { const hex = byId.get(id); return hex ? [getMapCenter(hex)] : []; });
  const currentIndex = currentHexId ? routeHexIds.indexOf(currentHexId) : -1;
  const markers = ships.flatMap(ship => {
    const hex = byId.get(ship.hexId);
    if (!hex) return [];
    const center = getMapCenter(hex);
    const index = routeHexIds.indexOf(ship.hexId);
    // 港に止まっている船は、港のあかりと重ならないよう少し沖に描く
    const point = hex.kind === "port" ? { x: center.x + 12, y: center.y - 6 } : center;
    return [{ name: ship.name, point, center, angle: getHeading(route, index) }];
  });
  const viewBox = fit === "route" ? getRouteViewBox([...route, ...markers.map(marker => marker.center)]) : allViewBox;
  return (
    <div className={`chart chart--${fit}`} style={{ width: "100%", overflowX: fit === "all" ? "auto" : "hidden", borderRadius: 12, background: "var(--chart-bg)" }}>
      <svg viewBox={viewBox} role="img" aria-label={ariaLabel} style={{ display: "block", width: "100%", minWidth: fit === "all" ? 600 : undefined, height: "auto" }}>
        <ChartTerrain />
        <ChartRoute points={route} doneCount={currentIndex + 1} />
        <ChartPorts />
        {markers.map((marker, index) => <ChartShip key={`${marker.name}-${index}`} point={marker.point} angleDeg={marker.angle} name={marker.name} />)}
      </svg>
    </div>
  );
}
