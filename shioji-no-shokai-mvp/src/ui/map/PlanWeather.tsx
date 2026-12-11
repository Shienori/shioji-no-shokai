/*
 * 受注時に決めた航路と時刻に、いま出ている風の予報を重ねる部品。
 * computePlanWeatherView で「つまみの位置（出港から到着まで何%）」に対する表示内容を計算し、
 * 海図の上の印（PlanWeatherMarkers）と下の情報欄（PlanWeatherPanel）で分けて描く。
 */
import type { ConfirmedVoyageRoute } from "../../domain/voyage/voyagePlanTypes";
import type { VoyagePlanForecast } from "../../domain/voyage/voyagePlanForecast";
import { buildPlanTimeline, getPlanPosition, getPlanSectionForecast, evaluatePlanWeather,
  PLAN_DELAY_NOTICE, PLAN_FORECAST_MISSING_NOTICE, PLAN_NO_DELAY_NOTICE } from "../../domain/weather/planWeather";
import { getNumericWindRows, NumericWindMarkers, NumericWindTable } from "./NumericWindDisplay";
import type { WindRows } from "./numericWindPresentation";
import { getMapCenter } from "./mapGeometry";
import { ceilTo1Minute, formatDateTime } from "../../domain/time/time";
import { formatClockTime } from "../presenters/arrivalTime";

export interface PlanWeatherInput {
  route: ConfirmedVoyageRoute; baseRealTime: number; departureRealTime: number; plannedEtaRealTime: number;
  selectedSpeedKnots: number; forecast: VoyagePlanForecast | null;
}
export type PlanWeatherView = NonNullable<ReturnType<typeof computePlanWeatherView>>;

/** 計画時刻を確かめられないときは null（別の航路や時刻で代用しない）。 */
export function computePlanWeatherView({ route, baseRealTime, departureRealTime, plannedEtaRealTime, selectedSpeedKnots, forecast }: PlanWeatherInput, percent: number) {
  let timeline;
  try {
    timeline = buildPlanTimeline(route, baseRealTime, departureRealTime, selectedSpeedKnots);
  } catch { return null; }
  if (Math.abs(timeline.plannedEtaRealTime - plannedEtaRealTime) > 1e-3) return null;
  const assessment = evaluatePlanWeather(timeline, forecast);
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
  return { target, position, point: getMapCenter(position.axial), rows, missingRows: rows.length < seen.size, assessment,
    issuedAt: forecast?.sections[0]?.issuedAt ?? null, plannedEtaRealTime, baseRealTime, sectionCount: route.sections.length };
}

/** 海図の上：航路の各マスの風と、選んだ時刻の予定位置（金の破線の丸）。 */
export function PlanWeatherMarkers({ view }: { view: PlanWeatherView }) {
  return <g pointerEvents="none">
    <NumericWindMarkers rows={view.rows} />
    <g transform={`translate(${view.point.x} ${view.point.y})`} data-planned-hex={view.position.hexId}>
      <title>{`計画上の位置：区間${view.position.sectionIndex + 1}`}</title>
      <circle r={15} strokeWidth={2.5} strokeDasharray="4 2" fill="none" style={{ stroke: "var(--chart-route)" }} />
    </g>
  </g>;
}

const format = (time: number) => formatDateTime(ceilTo1Minute(time));

/** 下の情報欄：時刻のつまみ、遅れそうか、詳しい表。 */
export function PlanWeatherPanel({ view, percent, onPercentChange, nowMs, onRefresh }: { view: PlanWeatherView; percent: number; onPercentChange: (value: number) => void; nowMs: number; onRefresh?: () => void }) {
  const { assessment } = view;
  const verdict = assessment.hasDelay ? { text: "遅れるおそれ", tone: "is-bad", note: PLAN_DELAY_NOTICE }
    : assessment.hasMissing ? { text: "予報が足りない", tone: "is-neutral", note: PLAN_FORECAST_MISSING_NOTICE }
    : { text: "遅れの心配なし", tone: "is-good", note: `${PLAN_NO_DELAY_NOTICE}。定刻到着を保証するものではありません。` };
  return <div className="plan-weather-panel">
    <label className="chart-time">
      <span className="chart-time-label">表示中の時刻 <strong>{formatClockTime(ceilTo1Minute(view.target), nowMs)}</strong>{view.sectionCount > 1 ? `（区間 ${view.position.sectionIndex + 1}/${view.sectionCount}）` : ""}</span>
      <input aria-label="計画基準時刻から計画ETAまでの時間バー" type="range" min={0} max={100} step={0.1} value={percent} onChange={event => onPercentChange(Number(event.target.value))} />
      <span className="chart-time-ends"><span>受注 {formatClockTime(view.baseRealTime, nowMs)}</span><span>つまみを動かすと、金の破線の丸（予定位置）と風が変わります</span><span>着 {formatClockTime(view.plannedEtaRealTime, nowMs)}</span></span>
    </label>
    <div role="status" aria-live="polite" className="chart-verdict-row">
      <span className={`chart-chip ${verdict.tone}`}>{verdict.text}</span>
      {view.missingRows && <span className="chart-chip is-neutral">この時刻は一部のマスに予報なし</span>}
      <p className="chart-verdict-note">{verdict.note}</p>
    </div>
    <details className="chart-details">
      <summary>風の予報を詳しく</summary>
      <p className="route-editor-note">予報の発表 {view.issuedAt === null ? "取得できません" : format(view.issuedAt)}{onRefresh && <> <button type="button" className="route-tool" onClick={onRefresh}>予報を取り直す</button></>}</p>
      <NumericWindTable rows={view.rows} />
      <p className="route-editor-note">金の破線の丸は、選んだ速力で風や積荷の重さの影響なしに進んだ場合の予定位置です。到着を約束するものではありません。途中の寄港で石炭を積む待ち時間は0として数えます。</p>
      <p className="route-editor-note">「遅れそうか」は、航路の各マスを通る時間帯の予報で、風のせいで速さが5%以上落ちるところがあれば注意を出します。予報のないマスは、ほかの時刻の風で補いません。予報を見るだけでは、航海・燃料・保存データは変わりません。</p>
    </details>
  </div>;
}
