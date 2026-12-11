import { useState } from "react";
import type { AcceptedContract, Voyage, VoyageMemo } from "../../domain/types";
import { ceilTo1Minute, formatDateTime as formatExactDateTime } from "../../domain/time/time";

/** 船団・ホームの到着予定と同じく分を切り上げる。 */
const formatDateTime = (realTimeMs: number) => formatExactDateTime(ceilTo1Minute(realTimeMs));
import { formatCargoMeasure } from "../presenters/cargoPresentation";
import { getMemoCargoPresentation, getVoyageMemoStatus } from "../presenters/memoCargoPresentation";
import { getPortNameOrUnknown } from "../presenters/locationLabel";
import { formatGoldCompact } from "../presenters/money";
import { Sheet } from "../common/Sheet";

interface VoyageMemoModalProps {
  /** この船の航海メモ（新しい順）。 */
  memos: VoyageMemo[];
  voyage: Voyage | null;
  contract: AcceptedContract | null;
  onClose: () => void;
}

function getEtaDiffLabel(diffMinutes: number | null) {
  if (diffMinutes === null) return "-";
  if (diffMinutes === 0) return "予定どおり";
  return diffMinutes > 0 ? `${diffMinutes}分遅れ` : `${-diffMinutes}分早く着いた`;
}

/** 船の航海メモ。一覧から1件を選ぶと、その航海の内訳（精算・取り消し・燃料切れ）を出す。 */
export function VoyageMemoModal({ memos, voyage, contract, onClose }: VoyageMemoModalProps) {
  const [selectedVoyageNumber, setSelectedVoyageNumber] = useState<number | null>(null);
  const selectedMemo = selectedVoyageNumber === null
    ? null
    : memos.find((memo) => memo.voyageNumber === selectedVoyageNumber) ?? null;
  const memoCargo = selectedMemo ? getMemoCargoPresentation(selectedMemo, contract, voyage) : null;

  if (selectedMemo && memoCargo) {
    return (
      <Sheet
        key="detail"
        className="voyage-memo-modal"
        title={selectedMemo.label}
        aside={getVoyageMemoStatus(selectedMemo, voyage)}
        onClose={onClose}
        footer={<>
          <button className="btn btn-secondary" type="button" onClick={() => setSelectedVoyageNumber(null)}>一覧へ戻る</button>
          <button className="btn btn-secondary" type="button" onClick={onClose}>閉じる</button>
        </>}
      >
        <div className="voyage-memo-list">
          <div className="kv"><span>航路</span><span>{selectedMemo.routeLabel}</span></div>
          <div className="kv"><span>積荷</span><span>{memoCargo.label}</span></div>
          <div className="kv"><span>貨物重量</span><span>{memoCargo.weightLabel}</span></div>
          <div className="kv"><span>貨物容積</span><span>{memoCargo.volumeLabel}</span></div>
          <p className="contract-card-detail">{memoCargo.sourceLabel}</p>
          {selectedMemo.fuelConsumedTons !== undefined && <div className="kv"><span>使った石炭</span><span>{formatCargoMeasure(selectedMemo.fuelConsumedTons, "t")}</span></div>}
          <div className="kv"><span>受注した日時</span><span>{formatDateTime(selectedMemo.acceptedAt)}</span></div>
          <div className="kv"><span>到着予定</span><span>{formatDateTime(selectedMemo.plannedEtaRealTime)}</span></div>
          <div className="kv"><span>実際の到着</span><span>{selectedMemo.actualArrivalRealTime === null ? "-" : formatDateTime(selectedMemo.actualArrivalRealTime)}</span></div>
          <div className="kv"><span>予定との差</span><span>{getEtaDiffLabel(selectedMemo.etaDiffMinutes)}</span></div>
          {selectedMemo.fuelDepletionReturn ? <div className="voyage-memo-settlement">
            <p>燃料切れで依頼を果たせず、出発港へ戻って石炭を無料で満タンにしました。報酬は出ません。途中補油の前払いは返金し、評判は下がりません。</p>
            <div className="kv"><span>燃料切れ日時</span><span>{formatDateTime(selectedMemo.fuelDepletionReturn.occurredAtRealTime)}</span></div>
            <div className="kv"><span>復帰港</span><span>{getPortNameOrUnknown(selectedMemo.fuelDepletionReturn.returnedToPortId)}</span></div>
            <div className="kv"><span>無料補充量</span><span>{formatCargoMeasure(selectedMemo.fuelDepletionReturn.fuelRefilledTons, "t")}</span></div>
          </div> : selectedMemo.cancellation ? <div className="voyage-memo-settlement">
            <p>出発前に取り消しました。燃料の前払いは全額返金し、依頼主の評判が下がりました。</p>
            <div className="kv"><span>取り消し日時</span><span>{formatDateTime(selectedMemo.cancellation.cancelledAtRealTime)}</span></div>
            <div className="kv"><span>燃料前払いの返金</span><span>+{formatGoldCompact(selectedMemo.cancellation.fuelRefundGold)}</span></div>
            <div className="kv"><span>取り消し料</span><span>-{formatGoldCompact(selectedMemo.cancellation.cancellationFee)}</span></div>
          </div> : selectedMemo.settlement ? (
            <div className="voyage-memo-settlement">
              <div className="kv"><span>報酬</span><span>{formatGoldCompact(selectedMemo.settlement.offeredReward)}</span></div>
              <div className="kv"><span>遅延減額</span><span>-{formatGoldCompact(selectedMemo.settlement.latePenalty)}</span></div>
              <div className="kv"><span>減額後の報酬</span><span>{formatGoldCompact(selectedMemo.settlement.receivedReward)}</span></div>
              <div className="kv"><span>経費</span><span>-{formatGoldCompact(selectedMemo.settlement.expense)}</span></div>
              {selectedMemo.settlement.expenses.map((item) => <div key={item.id} className="kv"><span>・{item.label}</span><span>-{formatGoldCompact(item.amount)}</span></div>)}
              <div className="kv voyage-memo-final"><span>受け取った額</span><span>{formatGoldCompact(selectedMemo.settlement.finalPayout)}</span></div>
            </div>
          ) : (
            <p className="voyage-memo-empty">この記録には精算内訳がありません。</p>
          )}
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet key="list" className="voyage-memo-modal" title="航海メモ" onClose={onClose} footer={<button className="btn btn-secondary" type="button" onClick={onClose}>閉じる</button>}>
      {memos.length === 0 ? (
        <p className="voyage-memo-empty">航海記録はまだありません。</p>
      ) : (
        <div className="voyage-memo-list">
          {memos.map((memo) => (
            <button
              key={memo.voyageNumber}
              className="voyage-memo-row"
              type="button"
              onClick={() => setSelectedVoyageNumber(memo.voyageNumber)}
            >
              <span className="voyage-memo-row-label">{memo.label}</span>
              <span className="voyage-memo-row-route">{memo.routeLabel}</span>
              <span className="voyage-memo-row-status">{getVoyageMemoStatus(memo, voyage)}</span>
            </button>
          ))}
        </div>
      )}
    </Sheet>
  );
}
