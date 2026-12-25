'use client';

import { useEffect } from 'react';

/**
 * 给玻璃按钮和入口块记下指针落点（--mx / --my，相对自身的百分比）。
 * 追光画在 :hover 的背景里，位置读这两个变量；没鼠标的设备上保持默认的正中。
 */
export function useClearGlow() {
  useEffect(() => {
    const track = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest?.('.cl-acc-btn, .cl-acc-tile');
      if (!(el instanceof HTMLElement)) return;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      el.style.setProperty('--mx', `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}%`);
      el.style.setProperty('--my', `${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
    };
    document.addEventListener('pointermove', track, { passive: true });
    return () => document.removeEventListener('pointermove', track);
  }, []);
}
