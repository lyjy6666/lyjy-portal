'use client';

/**
 * 手机上的底部面板：菜单从屏幕底下升上来，拇指够得着。
 * 挂到音乐页的根上（不在窗口、卡片的子树里），所以不会被它们的层级、圆角、裁切压住；皮肤和字色照常继承。
 * 点面板外面、按 Esc、点「关闭」、往下拖都能收起；收起后焦点回到打开它的那个按钮上。
 */
import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useSwipeDown } from './useSwipeDown';

interface BottomSheetProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** 自己画标题那一行（比如歌单操作面板顶上的封面和歌名）；不传就是「标题 + 关闭」 */
  head?: ReactNode;
  /** 钉在面板最底下的那一块（比如「去登录」「我知道了」）：上面的内容再长、要滚，它也一直露着 */
  foot?: ReactNode;
}

export default function BottomSheet({ open, title, onClose, children, head, foot }: BottomSheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // 打开：记住是谁打开的、锁住页面滚动、焦点放到面板上；关掉的时候一一还原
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

  // 往下拖：面板跟手往下走，后面那层遮罩跟着变淡；没拖过线就弹回原位
  const onDrag = useCallback((distance: number | null) => {
    const panel = panelRef.current;
    const scrim = scrimRef.current;
    if (!panel || !scrim) return;
    if (distance === null) {
      panel.style.transition = '';
      panel.style.transform = '';
      scrim.style.opacity = '';
      return;
    }
    panel.style.transition = 'none';
    panel.style.transform = `translateY(${distance}px)`;
    scrim.style.opacity = String(Math.max(0.3, 1 - distance / 520));
  }, []);

  useSwipeDown(panelRef, {
    enabled: open,
    onDismiss: () => onCloseRef.current(),
    onDrag,
    scrollSelector: '.cl-music-sheet-body',
    ignore: 'button, input, a, textarea',
  });

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className="cl-music-sheet-scrim" onClick={onClose} ref={scrimRef}>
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
          <div className="cl-music-sheet-heading">{head ?? <h2>{title}</h2>}</div>
          <button type="button" className="cl-music-sheet-close" aria-label="关闭" onClick={onClose}>
            <X size={18} aria-hidden />
          </button>
        </div>
        <div className="cl-music-sheet-body">{children}</div>
        {foot ? <div className="cl-music-sheet-foot">{foot}</div> : null}
      </div>
    </div>,
    document.querySelector('[data-cl-music]') ?? document.body,
  );
}
