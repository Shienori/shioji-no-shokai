import { useMemo } from "react";
import type { ContractTemplate } from "../../domain/types";
import { calculateContractNet } from "../../domain/contract/contractExpenses";
import { getShortestSailingDistanceNm } from "../../domain/map/routeDistance";
import { ceilTo1Minute, formatDateTime } from "../../domain/time/time";
import { getRouteById } from "../../data/routes";
import { getPortById } from "../../data/ports";
import { findShipperById } from "../../data/shippers";
import { getContractConsignee } from "../../data/contracts";
import type { CargoPresentation } from "../presenters/cargoPresentation";
import { formatGold } from "../presenters/money";
import { isValidRewardAmount } from "./voyagePlanFlow";

interface Props {
  contract: ContractTemplate;
  cargo: CargoPresentation | null;
  rewardAmount: number;
  acceptance: { canAccept: boolean; reason: string };
  deadlineAt: number;
}

/** 受注計画1段目の依頼の概要（発荷主・着荷主・貨物・距離・期限・報酬と差引）。 */
export function ContractOverviewCard({ contract, cargo, rewardAmount, acceptance, deadlineAt }: Props) {
  const endpoints = getRouteById(contract.routeId);
  const distanceLabel = useMemo(() => {
    try { return `${getShortestSailingDistanceNm(endpoints.fromPortId, endpoints.toPortId).toLocaleString("ja-JP")} 海里`; }
    catch { return "計算できません"; }
  }, [endpoints.fromPortId, endpoints.toPortId]);
  const validReward = isValidRewardAmount(rewardAmount);
  return (
  <div className="card contract-detail-overview">
    <div className="contract-offer-main">
      <span className="contract-offer-icon" aria-hidden="true"><svg viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M4 9 16 3 28 9v14l-12 6-12-6V9Z" /><path d="m4 9 12 6 12-6M16 15v14M10 6l12 6v6" /></svg></span>
      <div className="contract-offer-content"><h3>{cargo?.cargoName ?? "貨物情報確認不可"}の輸送</h3><p className="contract-offer-meta">{getPortById(endpoints.fromPortId).name} → {getPortById(endpoints.toPortId).name}</p></div>
    </div>
    <span className={`contract-acceptance-badge ${acceptance.canAccept ? "is-available" : "is-unavailable"}`}>{acceptance.canAccept ? "受注可能" : "受注不可"}{!acceptance.canAccept && `：${acceptance.reason}`}</span>
    <div className="kv"><span>発荷主</span><span>{findShipperById(contract.shipperId)?.name ?? "不明な荷主"}</span></div>
    <div className="kv"><span>着荷主</span><span>{getContractConsignee(contract).name}（{getPortById(endpoints.toPortId).name}）</span></div>
    {contract.purpose && <div className="kv"><span>依頼の内容</span><span>{contract.purpose}</span></div>}
    <div className="kv"><span>貨物・数量</span><span>{cargo?.label ?? "貨物情報を確認できません"}</span></div>
    {cargo?.description ? <p className="contract-cargo-description">{cargo.description}</p> : null}
    <div className="kv"><span>距離</span><span>{distanceLabel}</span></div>
    <div className="kv"><span>到着期限</span><span>{formatDateTime(ceilTo1Minute(deadlineAt))}</span></div>
    <div className="requirement-grid contract-detail-capacity">
      <div className="requirement-item"><span className="requirement-label">必要重量</span><span className="requirement-value">{cargo?.weightLabel ?? "確認不可"}</span></div>
      <div className="requirement-item"><span className="requirement-label">必要容積</span><span className="requirement-value">{cargo?.volumeLabel ?? "確認不可"}</span></div>
    </div>
    <div className="contract-detail-reward"><span className="label">報酬</span><span className="value">{validReward ? formatGold(rewardAmount) : "報酬を確認できません"}</span></div>
    {validReward && (() => { const money = calculateContractNet(rewardAmount, contract); return <div className="contract-detail-net">
      {money.expenses.map((item) => <div key={item.id} className="kv"><span>{item.label}</span><span>-{formatGold(item.amount)}</span></div>)}
      <div className="kv"><span>経費</span><span>{money.expenseTotal > 0 ? "-" : ""}{formatGold(money.expenseTotal)}</span></div>
      <div className="kv"><span>差引（受取見込み）</span><span>{formatGold(money.net)}</span></div>
      <p className="contract-detail-note">期限に遅れると報酬は20%減ります。燃料代は別にかかります。</p>
    </div>; })()}
  </div>
  );
}
