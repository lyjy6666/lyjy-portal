'use client';

import { useLayoutEffect, useState, type RefObject } from 'react';

export type NavThumb = { x: number; w: number };

/**
 * 导航凹槽里那块会滑动的玻璃：量出当前选中项的位置和宽度。
 *
 * 只在打开时、换视图后、导航宽度变了（窗口缩放、字体加载完）的时候量，
 * 位置变化交给样式里的过渡去动。量不到选中项就不画。
 */
export function useNavThumb(
  navRef: RefObject<HTMLElement | null>,
  deps: readonly unknown[],
): NavThumb | null {
  const [thumb, setThumb] = useState<NavThumb | null>(null);

  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const measure = () => {
      const on = nav.querySelector<HTMLElement>('.hw-nav-item[data-active="true"]');
      if (!on) {
        setThumb(null);
        return;
      }
      const box = nav.getBoundingClientRect();
      const rect = on.getBoundingClientRect();
      setThumb({ x: rect.left - box.left, w: rect.width });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    return () => observer.disconnect();
    // 调用方决定什么时候重量（选中的视图变了）；这里只用得上导航节点
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navRef, ...deps]);

  return thumb;
}
