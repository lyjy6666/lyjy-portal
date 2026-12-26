'use client';

/**
 * 手机上的底部面板（通用版）：菜单从屏幕底下升上来，拇指够得着。
 * 挂在 <body> 下，不会被卡片、弹窗的层级和裁切压住；深色玻璃质感，换颜色覆盖 .ui-sheet 上的变量就行。
 * 点面板外面、按 Esc、点「关闭」、往下拖都能收起；收起后焦点回到打开它的那个按钮上。
 */
import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useSwipeDown } from '@/features/music/useSwipeDown';
import './BottomSheet.css';

interface BottomSheetProps {
  open: boolean;
  /** 无障碍名称（读屏读它） */
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** 自己画标题那一行；不传就是「标题 + 关闭」 */
  head?: ReactNode;
  /** 钉在面板最底下的那一块（按钮）：上面的内容再长、要滚，它也一直露着 */
  foot?: ReactNode;
  /** 挂到哪个元素下面（比如页面的根）：页面里「把某几个颜色换掉」的那些规则也管得到面板里的东西。找不到就挂到 <body> */
  mountSelector?: string;
}

export default function BottomSheet({ open, title, onClose, children, head, foot, mountSelector }: BottomSheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  // 面板是什么时候打开的：刚打开的一小会儿里的点击不算数（见下面 guardClick）
  const openedAt = useRef(0);
  const openerRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // 打开：记住是谁打开的、锁住页面滚动、焦点放到面板上；关掉的时候一一还原
  useEffect(() => {
    if (!open) return;
    openedAt.current = Date.now();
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

  // 长按打开的那种面板：手指松开时浏览器还会补一下 click，落点已经在遮罩或面板上了，
  // 不拦的话面板刚出来就被这一下关掉。打开后 300ms 内的点击一律不理
  const guardClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (Date.now() - openedAt.current >= 300) return false;
    event.preventDefault();
    event.stopPropagation();
    return true;
  };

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
    scrollSelector: '.ui-sheet-body',
    ignore: 'button, input, a, textarea, select, label',
  });

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="ui-sheet-scrim"
      onClick={(event) => {
        if (!guardClick(event)) onClose();
      }}
      ref={scrimRef}
    >
      <div
        className="ui-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        ref={panelRef}
        onClickCapture={guardClick}
        onClick={(event) => event.stopPropagation()}
      >
        <span className="ui-sheet-handle" aria-hidden />
        <div className="ui-sheet-head">
          <div className="ui-sheet-heading">{head ?? <h2 className="ui-sheet-title">{title}</h2>}</div>
          <button type="button" className="ui-sheet-close" aria-label="关闭" onClick={onClose}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="ui-sheet-body">{children}</div>
        {foot ? <div className="ui-sheet-foot">{foot}</div> : null}
      </div>
    </div>,
    // 没传选择器、或者页面上找不到那个元素（比如已经切走页面了），就挂到 <body>。
    // 不能直接 querySelector('')：空选择器会抛异常
    document.querySelector(mountSelector || 'body') || document.body,
  );
}
