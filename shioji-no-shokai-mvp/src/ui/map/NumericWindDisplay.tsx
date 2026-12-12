import type { WindRows } from "./numericWindPresentation";
import { getMapCenter as center } from "./mapGeometry";
import { getSeaPositionLabel } from "../presenters/locationLabel";

export {
  WIND_IMPACT_COLORS,
  describeNumericWind,
  getNumericWindRows,
} from "./numericWindPresentation";

export function NumericWindMarkers({ rows }: { rows: WindRows }) {
  return <g>{rows.map(row => {
    const point = center(row.axial);
    return <g key={row.hexId} transform={`translate(${point.x} ${point.y})`}>
      <title>{`${getSeaPositionLabel(row.hexId)}：${row.directionPlain}の${row.strengthLabel}風（${row.effectLabel}）`}</title>
      <circle r={8.5} fillOpacity={0.92} stroke={row.color} strokeWidth={1.2} style={{ fill: "var(--chart-marker-bg)" }} />
      {row.wind.fromDeg === null ? <circle r={2.5} fill="none" stroke={row.color} strokeWidth={1.8} /> : <path d="M 0 5.5 L 0 -5.5 M -3 -2 L 0 -5.5 L 3 -2" transform={`rotate(${(row.wind.fromDeg + 180) % 360})`} fill="none" stroke={row.color} strokeWidth={1.8} />}
      <text x={11} y={3.5} fontSize={8.5} fontWeight={700} fill={row.color} strokeWidth={2.5} paintOrder="stroke" style={{ stroke: "var(--chart-marker-bg)" }}>{row.directionShort} {row.strengthLabel}</text>
    </g>;
  })}</g>;
}
export function NumericWindTable({ rows }: { rows: WindRows }) {
  return <div style={{ overflowX: "auto" }}>
    <p className="route-editor-note">風向きは風が吹いてくる方角です。緑は船が速くなる、赤は遅くなる、灰はほぼ変わらない風です。</p>
    {rows.length === 0 ? <p>この表示時刻の風予報はありません。</p> : <table aria-label="航路の各マスの風の予報" style={{ width: "100%" }}>
      <thead><tr><th scope="col">場所</th><th scope="col">風向き</th><th scope="col">強さ</th><th scope="col">船への影響</th></tr></thead>
      <tbody>{rows.map((row, index) => <tr key={row.hexId} style={{ color: row.color }}><th scope="row">{index + 1}. {getSeaPositionLabel(row.hexId)}</th><td>{row.directionPlain}</td><td>{row.strengthLabel}</td><td>{row.effectLabel}</td></tr>)}</tbody>
    </table>}
  </div>;
}
