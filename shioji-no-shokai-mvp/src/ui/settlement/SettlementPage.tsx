import type { SettlementPageProps } from "./SettlementPageTypes";
import "./settlementPage.css";

export function SettlementPage({
  voyageLabel,
  shipName,
  amounts,
  details,
  onClose,
}: SettlementPageProps) {
  const hasFuel =
    details.fuelConsumedTons !== null &&
    details.fuelRemainingTons !== null;
  const yen = (value: number) => `${value.toLocaleString("ja-JP")} G`;

  return (
    <div className="settlement-page">
      <header className="settlement-header">
        <p className="settlement-report-label">
          航海報告 / {voyageLabel}
        </p>
        <h1 className="settlement-title">
          {shipName}が到着しました
        </h1>
      </header>

      <section className="settlement-detail-card">
        <div className="settlement-amounts-box">
          <h3>受け取った報酬</h3>
          <dl className="settlement-amount-list">
            <div>
              <dt>報酬</dt>
              <dd>{yen(amounts.offeredReward)}</dd>
            </div>
            {amounts.latePenalty > 0 && (
              <div>
                <dt>遅延による減額（20%）</dt>
                <dd>-{yen(amounts.latePenalty)}</dd>
              </div>
            )}
            {amounts.expenses.map((item) => (
              <div key={item.id}>
                <dt>{item.label}</dt>
                <dd>-{yen(item.amount)}</dd>
              </div>
            ))}
            <div>
              <dt>経費 合計</dt>
              <dd>-{yen(amounts.expense)}</dd>
            </div>
          </dl>
          <div className="settlement-final-payout">
            <span className="settlement-final-payout-label">受取額</span>
            <span className="settlement-final-payout-value">{yen(amounts.finalPayout)}</span>
          </div>
        </div>

        <div className="settlement-voyage-box">
          <h3>航海の詳細</h3>
          <dl className="settlement-detail-list">
            <div>
              <dt>航路</dt>
              <dd>{details.routeLabel}</dd>
            </div>
            <div>
              <dt>積荷</dt>
              <dd>{details.cargoLabel}</dd>
            </div>
            <div>
              <dt>到着状況</dt>
              <dd>{details.arrivedOnTime ? "期限内に到着" : "期限に遅れて到着"}</dd>
            </div>
          </dl>
        </div>

        {hasFuel && (
          <div className="settlement-fuel-box">
            <h3>燃料</h3>
            <p className="settlement-fuel-values">
              消費 {details.fuelConsumedTons!.toFixed(1)} t
              ／
              残量 {details.fuelRemainingTons!.toFixed(1)} t
            </p>
          </div>
        )}

        <div className="settlement-actions">
          <button type="button" className="btn btn-primary settlement-confirm-button" onClick={onClose}>
            確認した
          </button>
        </div>
      </section>
    </div>
  );
}
