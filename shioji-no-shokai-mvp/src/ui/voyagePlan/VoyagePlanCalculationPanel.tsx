import type { Ship } from "../../domain/types";
import type { ConfirmedPlanReview } from "../../domain/voyage/confirmedPlanReview";
import { calculateFuelPrepaymentSummary } from "../../domain/voyage/fuelPrepayment";
import { PLAN_FUEL_MESSAGES } from "../../domain/voyage/voyagePlanPrediction";
import { formatFuelTons } from "../presenters/fuelPresentation";
import { FUEL_PRICE_GOLD_PER_TON, GAME_TIME_MULTIPLIER } from "../../data/gameConstants";
import { getPortById } from "../../data/ports";
import { PlanSpeedSelector } from "./PlanSpeedSelector";
import "../styles/voyagePlanFlow.css";
import { formatGoldCompact } from "../presenters/money";
import { ceilTo1Minute, formatDateTime } from "../../domain/time/time";

const date = (time: number) => formatDateTime(ceilTo1Minute(time));
const fuelLabels = { insufficient: "不足", lowReserve: "予備燃料僅少", sufficient: "充足", unreachable: "前区間不足のため算出不可" };

export interface SpeedSelectionPanelProps {
  ship: Ship;
  speed: number;
  onSpeedChange: (speed: number) => void;
}

export function SpeedSelectionPanel({ ship, speed, onSpeedChange }: SpeedSelectionPanelProps) {
  return <section className="card" aria-label="速力の決定" data-selected-speed={speed}>
    <h3>速力の決定</h3>
    <PlanSpeedSelector
      economicalSpeedKnots={ship.economicalSpeedKnots}
      standardSpeedKnots={ship.standardSpeedKnots}
      maxSpeedKnots={ship.maxSpeedKnots}
      selectedSpeedKnots={speed}
      onChange={onSpeedChange}
    />
  </section>;
}

export interface FuelCalculationPanelProps {
  ship: Ship;
  speed: number;
  review: ConfirmedPlanReview | null;
  money?: number;
  onRefresh: () => void;
}

export function FuelCalculationPanel({ ship, speed, review, money, onRefresh }: FuelCalculationPanelProps) {
  const plan = review?.prediction;
  const matching = review === null || (review.shipId === ship.id && review.selectedSpeedKnots === speed);
  const fuelPrepayment = plan && review ? calculateFuelPrepaymentSummary(review.route, review.ship, plan) : null;
  return <section className="card" aria-label="到着予想と燃料" data-selected-speed={speed}>
    <h3>到着の目安と石炭</h3>
    {plan && review && matching ? <>
      <div className="kv plan-eta-row"><span>到着予想時刻</span><span data-plan-eta={plan.plannedEtaRealTime}>{date(plan.plannedEtaRealTime)}</span></div>
      <div className="kv"><span>使う石炭</span><span>{formatFuelTons(plan.totalRequiredFuelTons)}</span></div>
      <div className="kv"><span>着いたときの残り</span><span>{formatFuelTons(plan.finalFuelTons)}</span></div>
      {plan.sections.map((section, index) => section.fuelAssessment !== "sufficient" && <p key={index} role="alert">区間{index + 1}：{fuelLabels[section.fuelAssessment]}。{section.fuelAssessment === "unreachable" ? "前区間の燃料不足を確認してください。" : PLAN_FUEL_MESSAGES[section.fuelAssessment]}</p>)}
      {!plan.hasFuelShortage && plan.sections.every(section => section.fuelAssessment === "sufficient") && <p role="status" className="plan-fuel-ok">✓ 石炭は足ります</p>}
      {plan.hasFuelShortage && <p role="alert">燃料不足。到着時刻は条件付きの計画値です。</p>}
      {fuelPrepayment && <div className="kv"><span>途中補油前払金（合計）</span><span>{formatGoldCompact(fuelPrepayment.totalPrepaymentGold)}</span></div>}
      {fuelPrepayment && <div className="kv"><span>予想返金額（合計）</span><span>{formatGoldCompact(fuelPrepayment.sections.reduce((sum, section) => sum + section.estimatedRefundGold, 0))}</span></div>}
      {fuelPrepayment && money !== undefined && <div className="kv"><span>支払い後の残高</span><span>{formatGoldCompact(money - fuelPrepayment.totalPrepaymentGold)}</span></div>}
      <p className="route-editor-note">{`到着時刻・燃料は計画値です。途中補油は${FUEL_PRICE_GOLD_PER_TON}G/tで有料です。`}</p>
      <button type="button" className="route-tool plan-refresh" onClick={onRefresh}>いまの時刻で計算し直す</button>
      <details><summary>計算の詳細</summary>
        <p>{plan.notice}</p>
        <p>現在燃料 {formatFuelTons(review.ship.fuel?.remainingTons ?? null)} ／ 距離 {plan.totalDistanceNm}海里</p>
        <p>航海所要（積込別）{Math.ceil(plan.totalVoyageHours * 60 / GAME_TIME_MULTIPLIER)}分 ／ 出港予定 {date(plan.departureRealTime)}</p>
        {plan.sections.map((section, index) => <div key={index}>
          <h4>{getPortById(review.route.sections[index].fromPortId).name} → {getPortById(review.route.sections[index].toPortId).name}</h4>
          <p>開始 {formatFuelTons(section.startingFuelTons)} ／ 必要 {formatFuelTons(section.requiredFuelTons)} ／ 到着 {formatFuelTons(section.arrivalFuelTons)}</p>
          <p>{fuelLabels[section.fuelAssessment]}</p>
          {index < plan.sections.length - 1 && <p>補油目標 {review.route.sections[index].refuelTargetPercent}% ／ 追加 {formatFuelTons(section.refuelAddedTons)} ／ 補油後 {formatFuelTons(section.departureAfterRefuelTons)}</p>}
          {index < plan.sections.length - 1 && <p>前払金 {formatGoldCompact(fuelPrepayment?.sections[index]?.prepaymentGold ?? 0)} ／ 予想返金額 {formatGoldCompact(fuelPrepayment?.sections[index]?.estimatedRefundGold ?? 0)}</p>}
        </div>)}
      </details>
    </> : <>
      <p role="alert">航路・船・速力・燃料を確認してください。</p>
      <button type="button" className="route-tool plan-refresh" onClick={onRefresh}>いまの時刻で計算し直す</button>
    </>}
  </section>;
}
