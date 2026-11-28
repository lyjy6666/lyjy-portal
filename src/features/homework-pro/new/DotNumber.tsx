'use client';

import { memo } from 'react';

/**
 * 3×5 点阵数字。每个数字映射成点阵矩阵，数值变化时只让状态不同的圆点过渡，
 * 而不是整块数字替换——局部状态变化本身就是动画。
 * 圆点用稳定的 key（位置索引），React 只更新真正变化的那些点。
 */
const GLYPHS: Record<string, string[]> = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '010', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'],
};

function DotNumber({
  value,
  digits = 2,
  unit,
}: {
  value: number;
  digits?: number;
  unit?: string;
}) {
  // 钳到非负整数，不足位数左侧补 0；超过位数就显示实际值（不截断）
  const safe = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  const raw = String(safe);
  const text = raw.length >= digits ? raw : raw.padStart(digits, '0');

  return (
    <div className="np-dots" aria-label={`${safe}${unit ?? ''}`}>
      <span className="np-digits" aria-hidden="true">
        {text.split('').map((ch, di) => {
          const glyph = GLYPHS[ch] ?? GLYPHS['0'];
          return (
            <span className="np-digit" key={di}>
              {glyph.flatMap((row, r) =>
                row.split('').map((cell, c) => (
                  <span
                    key={`${r}-${c}`}
                    className={`np-dot${cell === '1' ? ' on' : ''}`}
                  />
                )),
              )}
            </span>
          );
        })}
      </span>
      {unit ? <span className="np-dot-unit">{unit}</span> : null}
    </div>
  );
}

export default memo(DotNumber);
