// 到着報告：自動精算の結果を、船長からの報告として一度だけ見せる。
import type { ArrivalReportContent } from "./arrivalReportTypes";
import "./arrivalReport.css";
import { formatGold } from "../presenters/money";

interface Props {
  report: ArrivalReportContent;
  onClose: () => void;
}

const minus = (value: number) => (value > 0 ? `-${formatGold(value)}` : formatGold(0));

export function ArrivalReportPage({ report, onClose }: Props) {
  const { amounts } = report;
  const hasFuel = report.fuelConsumedTons !== null && report.fuelRemainingTons !== null;

  return (
    <article className="arrival-report" aria-labelledby="arrival-report-title">
      <header className="arrival-report-header">
        <p className="arrival-report-label">到着報告 / {report.voyageLabel}</p>
        <h1 id="arrival-report-title" className="arrival-report-title">
          {report.shipName}、{report.portName ?? "目的港"}に到着
        </h1>
      </header>

      <section className="arrival-report-letter" aria-label="船長からの報告">
        <p className="arrival-report-from">船長より</p>
        <p className="arrival-report-captain">{report.captainLine}</p>
        {report.consignee && (
          <blockquote className="arrival-report-consignee">
            <p>「{report.consignee.line}」</p>
            <footer>— {report.consignee.role}</footer>
          </blockquote>
        )}
      </section>

      <section className="arrival-report-card" aria-label="受け取った報酬">
        <dl className="arrival-report-amounts">
          <div><dt>報酬</dt><dd>{formatGold(amounts.offeredReward)}</dd></div>
          {amounts.latePenalty > 0 && <div><dt>遅延による減額（20%）</dt><dd>{minus(amounts.latePenalty)}</dd></div>}
          {amounts.expenses.map((item) => <div key={item.id}><dt>{item.label}</dt><dd>{minus(item.amount)}</dd></div>)}
          <div><dt>経費</dt><dd>{minus(amounts.expense)}</dd></div>
        </dl>
        <div className="arrival-report-payout">
          <span>受取額</span>
          <span className="arrival-report-payout-value">{formatGold(amounts.finalPayout)}</span>
        </div>
      </section>

      <section className="arrival-report-card" aria-label="航海の記録">
        <dl className="arrival-report-details">
          <div><dt>航路</dt><dd>{report.routeLabel}</dd></div>
          <div><dt>積荷</dt><dd>{report.cargoLabel}</dd></div>
          <div><dt>到着</dt><dd>{report.arrivedOnTime ? "期限内" : "期限に遅れて到着"}</dd></div>
          {hasFuel && <div><dt>燃料</dt><dd>消費 {report.fuelConsumedTons!.toFixed(1)} t ／ 残り {report.fuelRemainingTons!.toFixed(1)} t</dd></div>}
        </dl>
      </section>

      <button type="button" className="btn btn-primary arrival-report-close" onClick={onClose}>確認した</button>
    </article>
  );
}
