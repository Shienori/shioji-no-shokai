import { useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";
import { trapTabFocus, useModalBodyLock } from "./useModalDialog";

interface SheetProps {
  title: ReactNode;
  /** 見出しの右に添える短い文字（状態など）。 */
  aside?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  /** 下に並べるボタン。 */
  footer?: ReactNode;
  className?: string;
}

/**
 * 画面の下から出る小さな画面。Esc・背景のタップで閉じ、Tab は中で一周する。
 * 閉じたら開く前の要素にフォーカスを戻す。
 */
export function Sheet({ title, aside, onClose, children, footer, className }: SheetProps) {
  const dialog = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useModalBodyLock();
  useEffect(() => { dialog.current?.focus(); }, []);
  // 中身が入れ替わってフォーカスが外れても Esc で閉じられるよう、文書全体で受ける。
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") { event.stopPropagation(); close.current(); } };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div className="sheet-backdrop" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={className ? `sheet ${className}` : "sheet"}
        onKeyDown={(event) => trapTabFocus(event, dialog)}
      >
        <div className="sheet-header">
          <h2 id={titleId}>{title}</h2>
          {aside && <span className="sheet-aside">{aside}</span>}
        </div>
        {children}
        {footer && <div className="sheet-footer">{footer}</div>}
      </div>
    </div>
  );
}
