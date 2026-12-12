/** 別のタブで開かれたため、このタブを止めているときに画面全体を覆う。 */
export function OtherTabOverlay({ onResume }: { onResume: () => void }) {
  return <div className="other-tab-overlay" role="alertdialog" aria-modal="true" aria-labelledby="other-tab-title">
    <div className="other-tab-card">
      <p id="other-tab-title" className="other-tab-title">別のタブで開いています</p>
      <p className="other-tab-body">保存が上書きし合わないよう、このタブは止めています。このタブで遊ぶときは、下のボタンを押してください（もう一方のタブが止まります）。</p>
      <button type="button" className="btn btn-primary" onClick={onResume}>このタブで続ける</button>
    </div>
  </div>;
}
