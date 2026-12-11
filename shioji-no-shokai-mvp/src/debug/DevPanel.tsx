import type { Voyage } from "../domain/types";
import { NextVoyageBoundaryButton } from "./NextVoyageBoundaryButton";
import { DebugLogViewer } from "./DebugLogViewer";
import { version } from "../../package.json";

const BUILD_LABEL = `v${version} / ${import.meta.env.VITE_BUILD_NAME ?? "local"}`;

interface DevPanelProps {
  voyage: Voyage | null;
  planningOpen: boolean;
  onReset: () => void;
}

/** 開発・確認用の操作をまとめた折りたたみ。ふだんは閉じていて、ゲームの画面には混ざらない。 */
export function DevPanel({ voyage, planningOpen, onReset }: DevPanelProps) {
  return <details className="dev-panel">
    <summary>開発者メニュー <span className="dev-panel-build">{BUILD_LABEL}</span></summary>
    <NextVoyageBoundaryButton voyage={voyage} planningOpen={planningOpen} />
    <div className="dev-panel-section">
      <button className="btn btn-secondary" type="button" onClick={onReset}>デバッグ: 初期化</button>
    </div>
    <div className="dev-panel-section">
      <h3>デバッグログ</h3>
      <DebugLogViewer />
    </div>
  </details>;
}
