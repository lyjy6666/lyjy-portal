'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

type ToolTab = { id: string; name: string; icon: string; desc: string };

/**
 * 分段菜单：一整条轨道 + 一个半透明玻璃胶囊标记选中项。
 *
 * 动效拆解（对应「近端先伸出、尾端追上、落位轻微回弹」）：
 *   · left 用较快的 spring —— 靠近目标的那一端先抵达
 *   · width 用稍慢的 spring —— 尾端随后追上
 *   · damping 略低于临界值 —— 落位时有一次轻微回弹
 *   · 两者都是 motion 的 animate，连续切换会从当前值接续，不重置
 *   · 文字始终在静态栅格里，不参与位移动画，保持稳定
 */
export default function SegmentedTabs({
  tabs,
  value,
  onChange,
}: {
  tabs: ToolTab[];
  value: string;
  onChange: (id: string) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const [box, setBox] = useState<{ left: number; width: number } | null>(null);
  const reduce = useReducedMotion();

  const measure = useCallback(() => {
    const track = trackRef.current;
    const btn = btnRefs.current.get(value);
    if (!track || !btn) return;
    const t = track.getBoundingClientRect();
    const b = btn.getBoundingClientRect();
    setBox({ left: b.left - t.left, width: b.width });
  }, [value]);

  // 选中项变化或容器尺寸变化（换行 / 窄屏）时重新测量
  useLayoutEffect(() => { measure(); }, [measure]);
  useEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(track);
    btnRefs.current.forEach((b) => ro.observe(b));
    return () => ro.disconnect();
  }, [measure]);

  // 放慢：近端与尾端都更从容，落位回弹轻而明显
  const springFast = reduce ? { duration: 0 } : { type: 'spring' as const, stiffness: 210, damping: 26, mass: 1.1 };
  const springSlow = reduce ? { duration: 0 } : { type: 'spring' as const, stiffness: 130, damping: 22, mass: 1.3 };

  return (
    <nav
      ref={trackRef}
      className="tb-seg"
      role="tablist"
      aria-label="选择工具"
    >
      {box && (
        <motion.span
          aria-hidden="true"
          className="tb-seg-pill"
          initial={false}
          animate={{ left: box.left, width: box.width }}
          transition={{ left: springFast, width: springSlow }}
        />
      )}
      {tabs.map((t) => (
        <button
          key={t.id}
          ref={(el) => { if (el) btnRefs.current.set(t.id, el); else btnRefs.current.delete(t.id); }}
          type="button"
          role="tab"
          aria-selected={t.id === value}
          onClick={() => onChange(t.id)}
          className={`tb-seg-item${t.id === value ? ' is-on' : ''}`}
        >
          <i className={`fa-solid ${t.icon} text-[11px]`} />
          <span>{t.name}</span>
        </button>
      ))}
    </nav>
  );
}
