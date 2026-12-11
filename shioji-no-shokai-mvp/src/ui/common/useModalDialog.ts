import { useEffect } from "react";
import type { KeyboardEvent, RefObject } from "react";

/** 開いているあいだ背景のスクロールを止め、閉じたら開く前の要素にフォーカスを戻す。 */
export function useModalBodyLock(): void {
  useEffect(() => {
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      if (previous instanceof HTMLElement && previous.isConnected) requestAnimationFrame(() => { if (previous.isConnected) previous.focus(); });
    };
  }, []);
}

/** Tab キーのフォーカスをダイアログの中で一周させる。 */
export function trapTabFocus(event: KeyboardEvent, dialog: RefObject<HTMLElement>): void {
  if (event.key !== "Tab") return;
  const controls = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not([disabled]), summary, input:not([disabled]), select:not([disabled]), [href], [tabindex="0"]') ?? []).filter(item => item.getClientRects().length > 0);
  const first = controls[0], last = controls[controls.length - 1];
  if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last?.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
}
