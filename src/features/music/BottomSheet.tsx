'use client';

/**
 * 手机上的底部面板：菜单从屏幕底下升上来，拇指够得着。
 * 挂到 body 上（不在音乐页那棵子树里），所以不会被页面的层级、圆角、裁切影响。
 * 点面板外面、按 Esc、点「关闭」都能收起；收起后焦点回到打开它的那个按钮上。
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface BottomSheetProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

export default function BottomSheet({ open, title, onClose, children }: BottomSheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    openerRef.current = document.activeElement as HTMLElement | null;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    panelRef.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKey);
      openerRef.current?.focus({ preventScroll: true });
    };
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className="cl-music-sheet-scrim" onClick={onClose}>
      <div
        className="cl-music-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        ref={panelRef}
        onClick={(event) => event.stopPropagation()}
      >
        <span className="cl-music-sheet-handle" aria-hidden />
        <div className="cl-music-sheet-head">
          <h2>{title}</h2>
          <button type="button" className="cl-music-sheet-close" aria-label="关闭" onClick={onClose}>
            <X size={18} aria-hidden />
          </button>
        </div>
        <div className="cl-music-sheet-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
