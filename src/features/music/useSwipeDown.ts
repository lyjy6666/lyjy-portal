'use client';

/**
 * 「往下拖就收起」：手机上的底部面板和沉浸播放界面共用。
 *
 * - 手指按下先记位置；往下挪过一点才算在拖（轻轻一点不会抖）。
 * - 如果手指按在一个还能往上滚的滚动区域里（面板里的清单、歌词），那个区域没滚到顶之前，往下是在滚它，不算拖。
 * - 松手时拖过了一条线就收起，没过就弹回去。
 * - 触摸的 move 事件要自己挂：React 的是被动监听，拦不住页面跟着滚。
 */
import { useEffect, useRef, type RefObject } from 'react';

/** 松手时拖过这么多 px 就收起 */
const DISMISS_PX = 72;
/** 先挪过这么多 px，才算是在拖 */
const START_PX = 8;

interface SwipeDownOptions {
  enabled: boolean;
  onDismiss: () => void;
  /** 拖动中给当前的位移（≥ 0）；松手弹回去时给 null */
  onDrag?: (distance: number | null) => void;
  /** 这个选择器选中的滚动区域没滚到顶时，不拖 */
  scrollSelector?: string;
  /** 鼠标、触控笔按在这些东西上不算拖（手指不受这条限制：挪开了就不会再触发点击） */
  ignore?: string;
}

export function useSwipeDown(target: RefObject<HTMLElement | null>, options: SwipeDownOptions): void {
  const latest = useRef(options);
  latest.current = options;

  useEffect(() => {
    const el = target.current;
    if (!options.enabled || !el) return;
    const { scrollSelector, ignore } = options;

    let startY = 0;
    let startTop = 0;
    let distance = 0;
    let dragging = false;
    let pointerId = -1;

    const reset = () => {
      const wasDragging = dragging;
      dragging = false;
      pointerId = -1;
      if (wasDragging) latest.current.onDrag?.(null);
    };
    const begin = (target: EventTarget | null, y: number) => {
      const scroller = scrollSelector ? (target as Element | null)?.closest?.(scrollSelector) : null;
      startY = y;
      startTop = scroller ? scroller.scrollTop : 0;
      distance = 0;
      dragging = false;
    };
    const update = (y: number) => {
      distance = y - startY;
      if (!dragging) {
        if (distance < START_PX || startTop > 0) return false;
        dragging = true;
      }
      latest.current.onDrag?.(Math.max(0, distance));
      return true;
    };
    /** 鼠标拖完，浏览器还会在原地补一个点击：把它拦掉 */
    const swallowClick = () => {
      const swallow = (event: Event) => {
        event.stopPropagation();
        event.preventDefault();
      };
      window.addEventListener('click', swallow, { capture: true });
      window.setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0);
    };
    const finish = (withClick: boolean) => {
      if (!dragging) {
        reset();
        return;
      }
      const gone = distance > DISMISS_PX;
      reset();
      if (gone) latest.current.onDismiss();
      else if (withClick) swallowClick();
    };

    const onTouchStart = (event: globalThis.TouchEvent) => {
      if (event.touches.length !== 1) return;
      begin(event.target, event.touches[0].clientY);
    };
    const onTouchMove = (event: globalThis.TouchEvent) => {
      if (event.touches.length !== 1) return;
      if (update(event.touches[0].clientY)) event.preventDefault();
    };
    const onTouchEnd = () => finish(false);

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'touch' || event.button !== 0) return;
      if (ignore && (event.target as Element).closest?.(ignore)) return;
      pointerId = event.pointerId;
      begin(event.target, event.clientY);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      update(event.clientY);
    };
    const onPointerUp = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      finish(true);
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd);
    el.addEventListener('touchcancel', onTouchEnd);
    el.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [options.enabled, target]);
}
