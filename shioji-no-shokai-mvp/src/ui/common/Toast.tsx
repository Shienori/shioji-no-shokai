import { useEffect } from "react";

/** 操作の結果を画面下に短く出すお知らせ。数秒で消える（タップでも消える）。 */
export function Toast({ message, onDone, durationMs = 5000 }: { message: string; onDone: () => void; durationMs?: number }) {
  useEffect(() => {
    const timer = setTimeout(onDone, durationMs);
    return () => clearTimeout(timer);
  }, [message, onDone, durationMs]);
  return <div className="toast" role="status" aria-live="polite" onClick={onDone}>{message}</div>;
}
