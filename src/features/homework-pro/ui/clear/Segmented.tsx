'use client';

import type { CSSProperties } from 'react';
import type { LucideIcon } from 'lucide-react';

export type SegmentedOption<T extends string> = {
  id: T;
  label: string;
  /** 选项名后面的小标签，比如「质量优先」 */
  tag?: string;
  icon?: LucideIcon;
  /** 鼠标悬停时的说明 */
  title?: string;
};

/**
 * 分段滑块：一条凹槽分成几段，一块玻璃停在选中的那一段，换选项时滑过去。
 * 澄澈玻璃里的模型选择、通透程度都用它（样式见 skins/clear.css 的 .cl-seg）。
 */
export function Segmented<T extends string>({ value, options, onChange, label, className = '' }: {
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (next: T) => void;
  /** 读屏软件用：这一组是在选什么 */
  label: string;
  className?: string;
}) {
  const index = Math.max(0, options.findIndex((o) => o.id === value));
  return (
    <div
      className={`cl-seg ${className}`}
      role="group"
      aria-label={label}
      style={{ '--seg-count': options.length } as CSSProperties}
    >
      {/* 每段一样宽，所以滑块只要按「第几段」平移 */}
      <span className="cl-seg-thumb" aria-hidden="true" style={{ transform: `translateX(${index * 100}%)` }} />
      {options.map((o) => {
        const Icon = o.icon;
        return (
          <button key={o.id} type="button" className="cl-seg-btn"
            data-active={o.id === value ? 'true' : undefined}
            aria-pressed={o.id === value} title={o.title} onClick={() => onChange(o.id)}>
            {Icon && <Icon size={13} aria-hidden="true" />}
            {o.label}
            {o.tag && <span className="cl-seg-tag">{o.tag}</span>}
          </button>
        );
      })}
    </div>
  );
}
