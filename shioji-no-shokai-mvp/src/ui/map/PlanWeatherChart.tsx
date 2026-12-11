import { useMemo, useState } from "react";
import type { Ship } from "../../domain/types";
import type { ConfirmedVoyageRoute } from "../../domain/voyage/voyagePlanTypes";
import type { VoyagePlanForecast } from "../../domain/voyage/voyagePlanForecast";
import { createVoyagePlanForecast } from "../../domain/voyage/voyagePlanForecast";
import { buildPlanTimeline, getPlanPosition, getPlanSectionForecast, evaluatePlanWeather,
  PLAN_DELAY_NOTICE, PLAN_FORECAST_MISSING_NOTICE, PLAN_NO_DELAY_NOTICE } from "../../domain/weather/planWeather";
import { getNumericWindRows, NumericWindMarkers, NumericWindTable } from "./NumericWindDisplay";
import type { WindRows } from "./numericWindPresentation";
import { worldMap } from "../../data/map/worldMap";
import { getMapCenter, getMapViewBox } from "./mapGeometry";
import { HexMap } from "./HexMap";
import { ceilTo1Minute, formatDateTime } from "../../domain/time/time";

interface Props {
  route: ConfirmedVoyageRoute; baseRealTime: number; departureRealTime: number; plannedEtaRealTime: number;
  selectedSpeedKnots: number; forecastCapturedAt: number; ships?: Ship[]; forecastOverride?: VoyagePlanForecast | null;
}
const format = (time: number) => formatDateTime(ceilTo1Minute(time));
const viewBox = getMapViewBox(worldMap.terrain.map(getMapCenter));
export function PlanWeatherChart({ route, baseRealTime, departureRealTime, plannedEtaRealTime, selectedSpeedKnots,
  forecastCapturedAt, ships = [], forecastOverride }: Props) {
  const [percent, setPercent] = useState(0);
  const [zoom, setZoom] = useState(1);
  const routeKey = JSON.stringify(route);
  const timeline = useMemo(() => {
    try {
      const value = buildPlanTimeline(route, baseRealTime, departureRealTime, selectedSpeedKnots);
      if (Math.abs(value.plannedEtaRealTime - plannedEtaRealTime) > 1e-3) return null;
      return value;
    } catch { return null; }
  }, [routeKey, baseRealTime, departureRealTime, selectedSpeedKnots, plannedEtaRealTime]);
  const forecast = useMemo(() => {
    if (forecastOverride !== undefined) return forecastOverride;
    try { return createVoyagePlanForecast(route, forecastCapturedAt); } catch { return null; }
  }, [routeKey, forecastCapturedAt, forecastOverride]);
  const assessment = useMemo(() => timeline ? evaluatePlanWeather(timeline, forecast) : null, [timeline, forecast]);
  if (!timeline || !assessment) return <p role="alert">編集航路の計画時刻を確認できません。別の航路や気象ETAで代用しません。</p>;
  const target = baseRealTime + (plannedEtaRealTime - baseRealTime) * percent / 100;
  const position = getPlanPosition(timeline, target);
  const order = [position.sectionIndex, ...route.sections.map((_, index) => index).filter(index => index !== position.sectionIndex)];
  const rows: WindRows = [];
  const seen = new Set<string>();
  for (const index of order) {
    const snapshot = getPlanSectionForecast(route, forecast, index);
    const sectionRows = new Map(getNumericWindRows(snapshot, route.sections[index].hexIds, target).map(row => [row.hexId, row]));
    for (const passage of timeline.passages.filter(item => item.sectionIndex === index)) {
      if (seen.has(passage.hexId)) continue;
      seen.add(passage.hexId);
      const row = sectionRows.get(passage.hexId);
      if (row) rows.push(row);
    }
  }
  const point = getMapCenter(position.axial);
  const path = route.sections.flatMap((section, index) => index === 0 ? [...section.hexIds] : section.hexIds.slice(1));
  return <section className="card detail-card" aria-label="編集航路の計画船位と予報" data-plan-eta={plannedEtaRealTime}>
    <h3>航路の風の予報</h3>
    <p className="route-editor-note">つまみを動かすと、その時刻に船がいる予定の場所（金の破線の丸）と、航路の風の予報が見られます。</p>
    <label className="forecast-slider">出港から到着まで {percent.toFixed(0)}%
      <input aria-label="計画基準時刻から計画ETAまでの時間バー" type="range" min={0} max={100} step={0.1} value={percent}
        onChange={event => setPercent(Number(event.target.value))} style={{ display: "block", width: "100%" }} />
    </label>
    <p className="route-editor-distance">表示中の時刻 <strong>{format(target)}</strong> ／ 到着予定 {format(plannedEtaRealTime)}{route.sections.length > 1 ? ` ／ 区間 ${position.sectionIndex + 1}/${route.sections.length}` : ""}</p>
    <p className="route-editor-note">予報の発表 {forecast?.sections[0] ? format(forecast.sections[0].issuedAt) : "取得できません"}（{format(forecastCapturedAt)} に取得）</p>
    <div role="group" aria-label="計画予報海図の倍率" className="route-editor-toolbar">
      <button type="button" className="route-tool" aria-label="縮小" disabled={zoom <= 1} onClick={() => setZoom(value => Math.max(1, value - 0.5))}>－</button>
      <output>{Math.round(zoom * 100)}%</output>
      <button type="button" className="route-tool" aria-label="拡大" disabled={zoom >= 3} onClick={() => setZoom(value => Math.min(3, value + 0.5))}>＋</button>
      <button type="button" className="route-tool" onClick={() => { setZoom(1); setPercent(0); }}>出港時に戻す</button>
    </div>
    <div style={{ overflow: "auto", maxHeight: "60vh" }}><div style={{ width: 600 * zoom, position: "relative" }}>
      <HexMap routeHexIds={path} ships={ships.map(ship => ({ name: ship.name, hexId: ship.currentHexId }))} ariaLabel="予定の航路と船のいまの位置" />
      <svg viewBox={viewBox} role="img" aria-label="計画上の位置と選択時刻の予報風" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}>
        <NumericWindMarkers rows={rows} />
        <g transform={`translate(${point.x} ${point.y})`} data-planned-hex={position.hexId}>
          <title>{`計画上の位置：区間${position.sectionIndex + 1}`}</title>
          <circle r={11} strokeWidth={3} strokeDasharray="4 2" style={{ fill: "var(--chart-marker-bg)", stroke: "var(--chart-route)" }} />
          <text y={-25} textAnchor="middle" fontSize={11} fontWeight={700} strokeWidth={3} paintOrder="stroke" style={{ fill: "var(--chart-route)", stroke: "var(--chart-marker-bg)" }}>この時刻の予定位置</text>
        </g>
      </svg>
    </div></div>
    {rows.length < seen.size && <p role="status" className="route-editor-note">この時刻は、航路の一部（または全部）のマスに予報がありません。</p>}
    <NumericWindTable rows={rows} />
    <div role="status" aria-live="polite">
      <h4>遅れそうか</h4>
      {assessment.hasDelay && <p>{PLAN_DELAY_NOTICE}</p>}
      {assessment.hasMissing && <p>{PLAN_FORECAST_MISSING_NOTICE}</p>}
      {!assessment.hasDelay && !assessment.hasMissing && <p>{PLAN_NO_DELAY_NOTICE}。定刻到着を保証するものではありません。</p>}
    </div>
    <details className="route-editor-help"><summary>この予報の見方</summary>
      <p>金の破線の丸は、選んだ速力で風や積荷の重さの影響なしに進んだ場合の予定位置です。到着を約束するものではありません。途中の寄港で石炭を積む待ち時間は0として数えます。</p>
      <p>「遅れそうか」は、航路の各マスを通る時間帯の予報で、風のせいで速さが5%以上落ちるところがあれば注意を出します。予報のないマスは、ほかの時刻の風で補いません。</p>
      <p>同じマスを2回通るときは、予定位置がいる区間の進む向きで色分けします。予報を見るだけでは、航海・燃料・保存データは変わりません。</p>
    </details>
  </section>;
}
