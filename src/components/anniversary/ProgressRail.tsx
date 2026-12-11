'use client';

import { useEffect, useRef, useState } from 'react';
import { SITE_START, dayOffset } from '@/data/anniversaryDates';
import styles from './ProgressRail.module.css';

export type Check = {
  id: string;
  label: string;
  /** 这一站覆盖的时间段，读数在 from 和 to 之间走 */
  date: string;
  to?: string;
  /** 这一站从哪个滚动位置开始 */
  at: () => number;
};

const dateAt = (day: number) =>
  new Date(new Date(`${SITE_START}T00:00:00+08:00`).getTime() + day * 86_400_000)
    .toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' })
    .replaceAll('-', '.');

/**
 * 常驻的时间进度轨（宽屏在右侧，窄屏换成顶部进度线和右下角的日期）。
 * 往下滚，读数从建站那天一天天走到今天——随时知道自己读到哪一年。
 */
export default function ProgressRail({ checks }: { checks: Check[] }) {
  const [frac, setFrac] = useState(0);
  const [date, setDate] = useState(() => dateAt(0));
  const raf = useRef(0);
  const count = Math.max(1, checks.length - 1);

  useEffect(() => {
    const update = () => {
      raf.current = 0;
      const starts = checks.map((c) => c.at());
      const last = starts[starts.length - 1] ?? 1;
      const y = window.scrollY + 2;
      let k = 0;
      for (let i = 0; i < starts.length; i += 1) if (y >= starts[i]) k = i;
      const next = starts[k + 1] ?? last + 1;
      const t = Math.max(0, Math.min(1, (y - starts[k]) / Math.max(1, next - starts[k])));
      setFrac((k + t) / count);
      const from = dayOffset(checks[k].date);
      const to = dayOffset(checks[k].to ?? checks[Math.min(k + 1, checks.length - 1)].date);
      setDate(dateAt(Math.round(from + (to - from) * t)));
    };
    const onScroll = () => {
      if (!raf.current) raf.current = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(raf.current);
    };
  }, [checks]);

  return (
    <>
      <nav className={styles.rail} aria-label="阅读进度">
        <span className={styles.track} aria-hidden="true">
          <span className={styles.fill} style={{ transform: `scaleY(${frac})` }} />
        </span>
        {checks.map((check, i) => {
          const pos = i / count;
          return (
            <button
              key={check.id}
              type="button"
              className={`${styles.dot} ${frac >= pos - 0.001 ? styles.dotOn : ''}`}
              style={{ top: `${pos * 100}%` }}
              onClick={() => window.scrollTo({ top: check.at() + 2, behavior: 'smooth' })}
              aria-label={`跳到：${check.label}`}
            >
              <i />
              <span className={styles.tip}>{check.label}</span>
            </button>
          );
        })}
        <span className={styles.head} style={{ top: `${frac * 100}%` }} aria-hidden="true">
          <span className={styles.readout}>{date}</span>
        </span>
      </nav>
      <div className={styles.topline} aria-hidden="true">
        <span style={{ transform: `scaleX(${frac})` }} />
      </div>
      <div className={styles.chip} aria-hidden="true">
        {date}
      </div>
    </>
  );
}
