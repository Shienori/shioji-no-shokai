import { useState } from "react";

/** 出発前（積込中）の取り消し。押すと確認を出してから取り消す。 */
export function CancelBeforeDeparture({ onCancel }: { onCancel: () => void }) {
  const [confirming, setConfirming] = useState(false);
  if (!confirming) return <button className="btn btn-secondary" type="button" onClick={() => setConfirming(true)}>出発前に取り消す</button>;
  return <div className="fleet-cancel-confirm" role="group" aria-label="取り消しの確認">
    <p>取り消すと依頼主の評判が下がります。燃料の前払いは全額戻ります。</p>
    <button className="btn btn-primary" type="button" onClick={() => { setConfirming(false); onCancel(); }}>取り消す</button>
    <button className="btn btn-secondary" type="button" onClick={() => setConfirming(false)}>やめる</button>
  </div>;
}
