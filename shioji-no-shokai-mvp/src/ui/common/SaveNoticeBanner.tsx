/** 保存まわりの知らせ（画面上部の帯）。読めない保存データを退避したとき、1秒ごとの更新が失敗しているときに出す。 */
export type SaveNoticeView =
  | { kind: "recovered" }
  | { kind: "tickFailed" };

interface Props {
  notice: SaveNoticeView;
  onExport: () => void;
  onReload: () => void;
  onDismiss: () => void;
}

export function SaveNoticeBanner({ notice, onExport, onReload, onDismiss }: Props) {
  const recovered = notice.kind === "recovered";
  return <div className="save-notice" role="alert">
    <p className="save-notice-title">{recovered ? "保存データを読み込めませんでした" : "ゲームを更新できませんでした"}</p>
    <p className="save-notice-body">{recovered
      ? "新しく始めています。元の保存データは消さずに残してあります。必要なら書き出してください。"
      : "時間が進まず、保存もされていません。再読み込みで直ることがあります。"}</p>
    <div className="save-notice-actions">
      {!recovered && <button type="button" className="btn btn-primary" onClick={onReload}>再読み込み</button>}
      <button type="button" className="btn btn-secondary" onClick={onExport}>データを書き出す</button>
      {recovered && <button type="button" className="btn btn-secondary" onClick={onDismiss}>閉じる</button>}
    </div>
  </div>;
}
