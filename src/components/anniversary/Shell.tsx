import type { CSSProperties, ReactNode } from 'react';
import '@fontsource-variable/noto-serif-sc';
import { anniversaryFontVars } from './fonts';
import styles from './Shell.module.css';

/**
 * 纪念日各页面的外壳：装上字体变量与设计令牌（颜色、字体、缓动）。
 * tint 是当前章节的主题色，星空、光晕、小标题都会跟着它变。
 */
export default function Shell({
  children,
  tint,
  className = '',
}: {
  children: ReactNode;
  tint?: string;
  className?: string;
}) {
  return (
    <div
      className={`${anniversaryFontVars} ${styles.shell} ${className}`.trim()}
      style={tint ? ({ '--an-tint': tint } as CSSProperties) : undefined}
    >
      {children}
    </div>
  );
}

/** 正文容器：永远压在星空上面 */
export function Content({
  children,
  className = '',
  as = 'div',
}: {
  children: ReactNode;
  className?: string;
  as?: 'div' | 'main'
}) {
  const cls = `${styles.content} ${className}`.trim();
  return as === 'main' ? <main className={cls}>{children}</main> : <div className={cls}>{children}</div>;
}
