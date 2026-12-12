// 同じ端末で複数のタブを開いたとき、保存を上書きし合わないようにする。
// 後から開いた（または「このタブで続ける」を押した）タブだけが動き、保存できる。
// 他のタブは止まり、画面に「別のタブで開いています」を出す。

export const ACTIVE_TAB_KEY = "shioji-no-shokai:active-tab";

interface ActiveTabRecord { tabId: string; claimedAt: number; }

export function createTabId(): string {
  const random = globalThis.crypto?.randomUUID?.();
  return random ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/** このタブを動かすタブにする。 */
export function claimActiveTab(tabId: string, now = Date.now()): void {
  const record: ActiveTabRecord = { tabId, claimedAt: now };
  try { localStorage.setItem(ACTIVE_TAB_KEY, JSON.stringify(record)); } catch { /* 書けなければ従来どおり動く */ }
}

/** このタブが動かしてよいタブか。記録がない・読めないときは動かしてよい。 */
export function isActiveTab(tabId: string): boolean {
  try {
    const raw = localStorage.getItem(ACTIVE_TAB_KEY);
    if (!raw) return true;
    const record = JSON.parse(raw) as Partial<ActiveTabRecord>;
    return typeof record.tabId !== "string" || record.tabId === tabId;
  } catch {
    return true;
  }
}
