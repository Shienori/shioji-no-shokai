import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { ContractTemplate, Ship } from "../../domain/types";
import type { ConfirmedVoyageRoute } from "../../domain/voyage/voyagePlanTypes";
import type { ConfirmedPlanReview, PlanAcceptanceResult } from "../../domain/voyage/confirmedPlanReview";
import { createConfirmedPlanReview } from "../../domain/voyage/confirmedPlanReview";
import { calculateContractSchedule } from "../../domain/contract/contractSchedule";
import { getCargoPresentation } from "../presenters/cargoPresentation";
import { getContractCargoLot } from "../../domain/cargo/lotContract";
import { getRouteById } from "../../data/routes";
import { VoyageRouteEditor } from "./VoyageRouteEditor";
import { ContractOverviewCard } from "./ContractOverviewCard";
import { ShipSelectList } from "./ShipSelectList";
import { VoyagePlanReviewDetails } from "./VoyagePlanReviewDetails";
import { SpeedSelectionPanel, FuelCalculationPanel } from "./VoyagePlanCalculationPanel";
import { PortRefuelPanel } from "../fleet/PortRefuelPanel";
import type { PortRefuelControls } from "../fleet/PortRefuelPanel";
import "../styles/voyagePlanFlow.css";
import "../styles/contractOffer.css";
import { useModalBodyLock, trapTabFocus } from "../common/useModalDialog";
import {
  VOYAGE_PLAN_STEPS as steps, canConfirmPlan, canUseShipForPlan, getPlanOverviewAcceptance, getSpeedModeLabel,
  getVoyagePlanNextStep, getVoyagePlanPreviousStep, isValidRewardAmount,
} from "./voyagePlanFlow";
import type { PlanStep } from "./voyagePlanFlow";

export { getVoyagePlanNextStep, getVoyagePlanPreviousStep } from "./voyagePlanFlow";

export function PlannedContractDetailScreen({ offerId, contract, rewardAmount, ships, eligibleShips, acceptReason, offeredDeadlineAt, money, refuelControls, onAccept, onClose }: Props) {
  const [step, setStep] = useState<PlanStep>(1);
  const [shipId, setShipId] = useState<string | null>(null);
  const [selectedSpeed, setSelectedSpeed] = useState<number | null>(null);
  const [route, setRoute] = useState<ConfirmedVoyageRoute | null>(null);
  const [routeEdited, setRouteEdited] = useState(false);
  const [baseTime, setBaseTime] = useState(() => Date.now());
  const [confirmation, setConfirmation] = useState<ConfirmedPlanReview | null>(null);
  const [reviewedRewardAmount, setReviewedRewardAmount] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [discardOpen, setDiscardOpen] = useState(false);
  const [finished, setFinished] = useState(false);
  const [refuelShipId, setRefuelShipId] = useState<string | null>(null);
  const locked = useRef(false);
  const dialog = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const handleRoute = useCallback((edited: boolean, value: ConfirmedVoyageRoute) => {
    setRoute(value); setRouteEdited(edited); setConfirmation(null); setMessage("");
  }, []);
  const ship = ships.find(item => item.id === shipId) ?? null;
  const speed = selectedSpeed ?? ship?.standardSpeedKnots ?? ship?.cruisingSpeedKnots;
  const endpoints = getRouteById(contract.routeId);
  const cargo = getCargoPresentation(contract);
  const validReward = isValidRewardAmount(rewardAmount);
  const overview = getPlanOverviewAcceptance({ rewardAmount, hasCargo: !!cargo, ships, eligibleShips, acceptReason });
  const autoRefuelParams = ship && speed !== undefined ? {
    ship,
    speed,
    baseRealTime: baseTime,
    loadingDurationOperationMs: getContractCargoLot(contract).loadingDurationMs,
  } : undefined;
  const preview = useMemo(() => {
    if (!ship || !route || speed === undefined) return null;
    try {
      const deadline = offeredDeadlineAt ?? calculateContractSchedule(contract, endpoints, baseTime).deadlineAt;
      return createConfirmedPlanReview(offerId, contract, ship, route, speed, baseTime, deadline);
    } catch { return null; }
  }, [offerId, contract, ship, route, speed, offeredDeadlineAt, endpoints, baseTime]);
  const canUseShip = canUseShipForPlan(ship, eligibleShips);
  const canConfirm = canConfirmPlan(ship, eligibleShips, speed, preview);
  useModalBodyLock();
  useEffect(() => { dialog.current?.focus(); body.current?.scrollTo({ top: 0 }); }, [step, discardOpen]);
  function requestClose() {
    if (locked.current || finished) return;
    if (shipId !== null || routeEdited || selectedSpeed !== null) setDiscardOpen(true);
    else onClose();
  }
  function selectShip(nextShipId: string) {
    if (shipId === nextShipId) return;
    setShipId(nextShipId); setSelectedSpeed(null); setBaseTime(Date.now()); setConfirmation(null); setMessage("");
  }
  function back() { setStep(getVoyagePlanPreviousStep(step)); setConfirmation(null); setMessage(""); }
  function forward() {
    if (!validReward) { setMessage("報酬を確認できないため受注できません。"); return; }
    const next = getVoyagePlanNextStep(step, step === 1 ? canUseShip : canConfirm);
    if (next === step) return;
    if (next !== 3) { setStep(next); setMessage(""); return; }
    if (!preview || !ship || speed === undefined) return;
    try {
      const now = Date.now();
      const deadline = offeredDeadlineAt ?? calculateContractSchedule(contract, endpoints, now).deadlineAt;
      setConfirmation(createConfirmedPlanReview(offerId, contract, ship, preview.route, speed, now, deadline));
      setReviewedRewardAmount(rewardAmount);
      setBaseTime(now); setStep(3); setMessage("");
    } catch { setMessage("最終確認を作成できません。提示・航路・船・燃料を確認してください。"); }
  }
  function confirm() {
    if (step !== 3 || !confirmation || locked.current || !validReward) return;
    if (reviewedRewardAmount !== rewardAmount) {
      setConfirmation(null); setReviewedRewardAmount(null); setStep(2);
      setMessage("報酬が変更されました。最終確認を作り直してください。");
      return;
    }
    locked.current = true;
    let accepted = false;
    try {
      const result = onAccept(confirmation.shipId, confirmation.selectedSpeedKnots, confirmation);
      if (result?.kind === "reviewRequired") {
        setConfirmation(result.review); setReviewedRewardAmount(rewardAmount); setBaseTime(result.review.baseRealTime);
        setMessage("条件が変わりました。更新した計画を確認し、もう一度確定してください。まだ受注していません。");
        body.current?.scrollTo({ top: 0 }); dialog.current?.focus();
      } else if (result?.kind === "accepted") {
        accepted = true; setFinished(true); setMessage("受注・保存が完了しました。");
      } else setMessage("受注条件を確認してください。受注は成立していません。");
    } catch { setMessage("受注または保存に失敗しました。編集内容は保持しています。保存状態を確認してから再試行してください。"); }
    finally { if (!accepted) locked.current = false; }
  }
  const refuelShip = refuelShipId !== null ? ships.find(item => item.id === refuelShipId) ?? null : null;
  return <div className="voyage-flow-backdrop">
    <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="voyage-flow" data-active-step={step} onKeyDown={event => {
      if (event.key === "Escape") { event.preventDefault(); if (discardOpen) setDiscardOpen(false); else requestClose(); }
      trapTabFocus(event, dialog);
    }}>
      <header className="voyage-flow-header">
        <div><h2 id={titleId}>{discardOpen ? "計画を閉じますか" : steps[step - 1]}</h2><p>{cargo?.cargoName ?? "貨物情報確認不可"}の輸送依頼 ／ {step} / 3</p></div>
        <button type="button" className="btn btn-secondary" disabled={finished} onClick={requestClose}>閉じる</button>
        <ol aria-label="受注計画の3段階">{steps.map((label, index) => <li key={label} aria-current={step === index + 1 ? "step" : undefined}>{index + 1}. {label}</li>)}</ol>
      </header>
      <div ref={body} className="voyage-flow-body">
        {discardOpen && <section aria-label="編集内容の破棄確認"><h3>編集内容を破棄しますか？</h3><p>船・航路・補油設定・速力を破棄して依頼板へ戻ります。まだ受注していません。</p></section>}
        <section className="voyage-flow-panel" data-flow-step="1" hidden={discardOpen || step !== 1}>
          <ContractOverviewCard contract={contract} cargo={cargo} rewardAmount={rewardAmount} acceptance={overview}
            deadlineAt={offeredDeadlineAt ?? calculateContractSchedule(contract, endpoints, baseTime).deadlineAt} />
          <ShipSelectList ships={ships} eligibleShips={eligibleShips} cargo={cargo} selectedShipId={shipId} onSelect={selectShip} />
          {!canUseShip && <p role="status">{acceptReason ?? "受注可能な船を選択してください。"}</p>}
        </section>
        <section className="voyage-flow-panel" data-flow-step="2" hidden={discardOpen || step !== 2}>
          <VoyageRouteEditor departurePortId={endpoints.fromPortId} destinationPortId={endpoints.toPortId} onEditedChange={handleRoute} acceptanceEnabled autoRefuelParams={autoRefuelParams} onRefuelDeparture={() => { if (shipId !== null) setRefuelShipId(shipId); }} />
          {ship && speed !== undefined && <SpeedSelectionPanel ship={ship} speed={speed} onSpeedChange={value => { setSelectedSpeed(value); setConfirmation(null); setMessage(""); }} />}
          {ship && speed !== undefined && <FuelCalculationPanel ship={ship} speed={speed} review={preview} money={money} onRefresh={() => { setBaseTime(Date.now()); setConfirmation(null); setMessage(""); }} />}
        </section>
        <section className="voyage-flow-panel" data-flow-step="3" hidden={discardOpen || step !== 3}>
          <h3>最終受注確認</h3>{confirmation && <><p>速力：{getSpeedModeLabel(confirmation.ship, confirmation.selectedSpeedKnots)} · {confirmation.selectedSpeedKnots}ノット</p><VoyagePlanReviewDetails review={confirmation} money={money} rewardAmount={reviewedRewardAmount} /></>}
        </section>
        {!discardOpen && <p role="status" aria-live="polite">{message}</p>}
      </div>
      <footer className="voyage-flow-footer">
        <div className="voyage-flow-actions" hidden={!discardOpen}><button type="button" className="btn btn-secondary" onClick={() => setDiscardOpen(false)}>編集を続ける</button><button type="button" className="btn btn-primary" onClick={onClose}>破棄して閉じる</button></div>
        <div className="voyage-flow-actions" hidden={discardOpen || step !== 1}><button type="button" className="btn btn-secondary" onClick={requestClose}>依頼板へ戻る</button><button type="button" className="btn btn-primary" disabled={!canUseShip || !cargo || !validReward} onClick={forward}>航海計画へ</button></div>
        <div className="voyage-flow-actions" hidden={discardOpen || step !== 2}><button type="button" className="btn btn-secondary" onClick={back}>依頼詳細へ戻る</button><button type="button" className="btn btn-primary" disabled={!canConfirm || !validReward} onClick={forward}>最終確認へ</button></div>
        <div className="voyage-flow-actions" hidden={discardOpen || step !== 3}><button type="button" className="btn btn-secondary" disabled={finished} onClick={back}>航海計画へ戻る</button><button type="button" className="btn btn-primary" disabled={!confirmation || finished || !validReward} onClick={confirm}>{confirmation?.prediction.hasFuelShortage ? "燃料不足の警告を確認して受注を確定" : "この計画で受注を確定"}</button></div>
      </footer>
      {refuelShip && <div className="voyage-flow-backdrop" style={{ zIndex: 1300 }}>
        <div className="modal refuel-modal" role="dialog" aria-modal="true" aria-labelledby="refuel-modal-title">
          <h3 id="refuel-modal-title">出発港で補油</h3>
          <PortRefuelPanel key={refuelShip.id} ship={refuelShip} controls={refuelControls} />
          <button type="button" className="btn btn-secondary" onClick={() => setRefuelShipId(null)}>閉じる</button>
        </div>
      </div>}
    </div>
  </div>;
}

interface Props {
  offerId: string; contract: ContractTemplate; rewardAmount: number; ships: Ship[]; eligibleShips: Ship[];
  acceptReason: string | null; offeredDeadlineAt: number | null;
  /** 所持金。燃料の前払い後の残高を示すのに使う。 */
  money: number;
  refuelControls: PortRefuelControls;
  onAccept: (shipId: string, speed: number, review: ConfirmedPlanReview) => PlanAcceptanceResult | void;
  onClose: () => void;
}
