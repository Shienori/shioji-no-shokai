import type { ContractTemplate } from "../../domain/types";
import type { BoardAcceptance } from "../../state/selectors";
import { getPortById } from "../../data/ports";
import { getRouteById } from "../../data/routes";
import { getCargoPresentation } from "../presenters/cargoPresentation";
import { calculateContractSchedule } from "../../domain/contract/contractSchedule";
import { formatDuration } from "../../domain/time/time";
import { formatClockTime } from "../presenters/arrivalTime";
import { calculateContractNet } from "../../domain/contract/contractExpenses";
import { getContractCargoLot } from "../../domain/cargo/lotContract";
import { GAME_TIME_MULTIPLIER } from "../../data/gameConstants";
import { ALREADY_ASSIGNED_REASON } from "../../domain/contract/contractAcceptance";
import "../styles/contractOffer.css";
import { formatGold } from "../presenters/money";

interface ContractCardProps {
  contract: ContractTemplate;
  onSelect: () => void;
  /** 受注できるか。省略すると受注可否の表示を出さない。 */
  acceptance?: BoardAcceptance;
  now?: number;
}

export function ContractCard({ contract, onSelect, acceptance, now = Date.now() }: ContractCardProps) {
  const route = getRouteById(contract.routeId);
  const display = getCargoPresentation(contract);
  if (!display) return <div className="contract-card" role="alert">貨物の数量・単位データを確認できません。</div>;
  const fromPort = getPortById(route.fromPortId);
  const toPort = getPortById(route.toPortId);
  const { voyageDurationMs, estimatedArrivalAt: sailingArrivalAt, deadlineAt } = calculateContractSchedule(contract, route, now);
  // 航海計画の到着予想と同じく、積込の時間を足した到着の目安にする。
  let loadingRealMs = 0;
  try { loadingRealMs = getContractCargoLot(contract).loadingDurationMs / GAME_TIME_MULTIPLIER; } catch { /* 積込時間が分からなければ航海時間だけで示す */ }
  const estimatedArrivalAt = sailingArrivalAt + loadingRealMs;
  const money = calculateContractNet(contract.offeredReward, contract);
  return <button className="contract-card contract-offer-card" type="button" onClick={onSelect}>
    <div className="contract-offer-main">
      <span className="contract-offer-icon" aria-hidden="true">
        <svg viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M4 9 16 3 28 9v14l-12 6-12-6V9Z" /><path d="m4 9 12 6 12-6M16 15v14M10 6l12 6v6" /></svg>
      </span>
      <div className="contract-offer-content">
        <div className="contract-card-heading"><h3>{display.cargoName}の輸送</h3><span className="contract-card-detail">詳細 ›</span></div>
        <p className="contract-offer-meta">{fromPort.name} → {toPort.name}</p>
        {contract.purpose && <p className="contract-offer-purpose">「{contract.purpose}」</p>}
        <p className="contract-offer-meta">{display.label}</p>
        <p className="contract-offer-meta">重量 {display.weightLabel} / 容積 {display.volumeLabel}</p>
        {acceptance && (acceptance.canAccept
          ? <span className="contract-acceptance-badge is-available">受注可能</span>
          : acceptance.reason === ALREADY_ASSIGNED_REASON
            ? <span className="contract-acceptance-badge is-waiting">船が戻れば受けられます</span>
            : <span className="contract-acceptance-badge is-unavailable">受注不可{acceptance.reason && `：${acceptance.reason}`}</span>)}
        <p className="contract-offer-timing">航海 {formatDuration(voyageDurationMs)}{acceptance?.canAccept === false ? "" : ` ・ いま受けると ${formatClockTime(estimatedArrivalAt, now)}ごろ着`}</p>
      </div>
    </div>
    <div className="contract-offer-footer">
      <div className="contract-offer-deadline"><span className="contract-fact-label">到着期限</span><span>{formatClockTime(deadlineAt, now)}</span></div>
      <div className="contract-offer-reward">
        <span className="contract-fact-label">報酬</span><span className="contract-offer-amount">{formatGold(money.offeredReward)}</span>
        <span className="contract-offer-net">経費 {formatGold(money.expenseTotal)} ／ 差引 {formatGold(money.net)}</span>
      </div>
    </div>
  </button>;
}
