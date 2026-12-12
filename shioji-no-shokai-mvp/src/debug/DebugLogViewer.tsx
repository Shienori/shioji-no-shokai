import { useState, useSyncExternalStore } from "react";
import { clearDebugLogs, getDebugLogs, subscribeDebugLogs } from "./debugLog";
import { getJstParts } from "../domain/time/time";
import type { DebugLogEntry, DebugLogLevel } from "./debugLog";

const LEVEL_LABELS: Record<DebugLogLevel, string> = { error: "エラー", warn: "注意", info: "情報", debug: "記録" };
const SHOWN = 50;

function formatLogTime(at: number): string {
  const date = getJstParts(at);
  return [date.hours, date.minutes, date.seconds].map((part) => String(part).padStart(2, "0")).join(":");
}

function describeData(entry: DebugLogEntry): string | null {
  if (entry.error) return `${entry.error.name}: ${entry.error.message}`;
  if (entry.data === undefined) return null;
  try { return JSON.stringify(entry.data); } catch { return String(entry.data); }
}

/** 溜めたデバッグログを新しい順に読む。エラーと注意だけに絞れる。 */
export function DebugLogViewer() {
  const logs = useSyncExternalStore(subscribeDebugLogs, getDebugLogs);
  const [problemsOnly, setProblemsOnly] = useState(false);
  const shown = logs.filter((entry) => !problemsOnly || entry.level === "error" || entry.level === "warn").slice(-SHOWN).reverse();
  return <section className="debug-log" aria-label="デバッグログ">
    <div className="debug-log-toolbar">
      <label><input type="checkbox" checked={problemsOnly} onChange={(event) => setProblemsOnly(event.target.checked)} /> エラーと注意だけ</label>
      <button type="button" className="debug-log-clear" onClick={clearDebugLogs} disabled={logs.length === 0}>消す</button>
    </div>
    {shown.length === 0 ? <p className="debug-log-empty">ログはありません。</p>
      : <ol className="debug-log-list">{shown.map((entry) => {
        const data = describeData(entry);
        return <li key={entry.id} className={`debug-log-entry level-${entry.level}`}>
          <span className="debug-log-meta">{formatLogTime(entry.at)} {LEVEL_LABELS[entry.level]} ・ {entry.scope}</span>
          <span>{entry.message}</span>
          {data && <code>{data}</code>}
        </li>;
      })}</ol>}
    <p className="debug-log-note">最新{SHOWN}件まで表示（保持は200件、再読込で消えます）。</p>
  </section>;
}
