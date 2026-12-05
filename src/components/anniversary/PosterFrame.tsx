'use client';

import type { CSSProperties, ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import styles from './PosterFrame.module.css';

/**
 * 一扇「浏览器窗口」：顶栏三个圆点加地址栏，里面是旧版本的定格截图。
 * 地址栏里写的就是这份快照现在的真实路径。
 */
export function PosterFrame({
  src,
  alt,
  address,
  tint = '#38bdf8',
  className = '',
  eager = false,
  children,
}: {
  src: string;
  alt: string;
  address: string;
  /** 窗口周围那一圈淡淡的光 */
  tint?: string;
  className?: string;
  eager?: boolean;
  children?: ReactNode;
}) {
  return (
    <figure className={`${styles.frame} ${className}`.trim()} style={{ '--tint': tint } as CSSProperties}>
      <div className={styles.chrome} aria-hidden="true">
        <i />
        <i />
        <i />
        <span className={styles.addr}>{address}</span>
      </div>
      <div className={styles.body}>
        {/* 旧版本的定格截图，尺寸和路径都是固定的，不走 next/image */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          className={styles.img}
        />
        {children}
      </div>
    </figure>
  );
}

/** 就地标注：一个小金点钉在画面的某个位置，旁边一句话说明它是什么 */
export function Callout({
  x,
  y,
  side = 'left',
  title,
  text,
  delay = 0,
  className = '',
}: {
  /** 相对画面宽高的百分比 */
  x: number;
  y: number;
  side?: 'left' | 'right';
  title: string;
  text: string;
  delay?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={`${styles.callout} ${side === 'right' ? styles.right : styles.left} ${className}`.trim()}
      style={{ left: `${x}%`, top: `${y}%` }}
      initial={reduce ? false : { opacity: 0, scale: 0.6 }}
      whileInView={{ opacity: 1, scale: 1 }}
      viewport={{ once: true }}
      transition={{ duration: 0.7, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      <span className={styles.dot} />
      <span className={styles.tag}>
        <strong>{title}</strong>
        <span>{text}</span>
      </span>
    </motion.div>
  );
}
