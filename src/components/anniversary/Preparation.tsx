'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { ANNIVERSARY_DAY } from '@/data/anniversary';
import { getAnniversaryPhase, type AnniversaryPhase } from '@/components/home/anniversaryPhase';
import { Content, default as Shell } from './Shell';
import Sky from './Sky';
import TopBar from './TopBar';
import { Rise } from './Reveal';
import { DeviceNotice } from './DeviceNotice';
import ui from './ui.module.css';
import styles from './Preparation.module.css';

/** 纪念日零点（北京时间） */
const TARGET = new Date(`${ANNIVERSARY_DAY}T00:00:00+08:00`).getTime();
const HOUR = 3_600_000;
const MINUTE = 60_000;
const pad = (n: number) => String(n).padStart(2, '0');

/**
 * 筹备页：纪念日开放之前显示的倒计时。
 * 线上默认显示这一页；开关打开（NEXT_PUBLIC_ANNIVERSARY_OPEN=1）才显示完整内容。
 * 时间以服务器为准（/api/anniversary-time），拿到之后靠浏览器自己的秒表往下走——
 * 改设备的时间不会让倒计时变样；取不到服务器时间时才退回设备时间。
 */
export default function Preparation() {
  const [phase, setPhase] = useState<AnniversaryPhase | null>(null);
  /** 离零点还有多少毫秒 */
  const [left, setLeft] = useState(0);

  useEffect(() => {
    /** 服务器给出的那一刻；还在取的时候是 null */
    let base: number | null = null;
    /** 拿到 base 时秒表的读数 */
    let start = 0;
    let refreshed = false;

    const tick = () => {
      if (base === null) return;
      const now = base + (performance.now() - start);
      const remain = TARGET - now;
      setPhase(getAnniversaryPhase(now));
      setLeft(Math.max(0, remain));
      // 倒数到零点：整页刷新一次，开关要是已经打开，回来的就是完整的纪念日
      if (remain <= 0 && !refreshed) {
        refreshed = true;
        window.setTimeout(() => window.location.reload(), 1200);
      }
    };

    const timer = window.setInterval(tick, 1000);
    (async () => {
      try {
        const res = await fetch('/api/anniversary-time', { cache: 'no-store' });
        const data: { now?: number } = await res.json();
        if (!res.ok || typeof data.now !== 'number') throw new Error('bad time');
        base = data.now;
      } catch {
        base = Date.now();
      }
      start = performance.now();
      tick();
    })();

    return () => window.clearInterval(timer);
  }, []);

  const counting = !!phase && phase.days > 0;
  const progress = counting ? Math.max(0, Math.min(100, ((500 - phase!.days) / 500) * 100)) : 100;
  const clock = [
    Math.floor(left / HOUR) % 24,
    Math.floor(left / MINUTE) % 60,
    Math.floor(left / 1000) % 60,
  ];

  return (
    <Shell>
      <Sky />
      <TopBar title="纪念日" />
      <Content as="main">
        <div className={`${styles.page} ${ui.wrap}`}>
          <section className={styles.card} aria-labelledby="prep-title">
            <Rise y={16}>
              <p className={ui.kicker}>500 · 纪念日</p>
              <h1 id="prep-title" className={styles.title}>
                {phase?.title ?? '距离 500 天纪念日还有：'}
              </h1>
              <div
                className={styles.countdown}
                role="timer"
                aria-label={`${phase?.title ?? '距离 500 天纪念日还有'} ${phase?.value ?? '…'}${phase?.tail ?? ''}`}
              >
                <span className={styles.countNumber}>{phase?.value ?? '…'}</span>
                {phase?.tail ? <span className={styles.countUnit}>{phase.tail}</span> : null}
              </div>
              {counting ? (
                <p className={styles.clock} aria-hidden="true">
                  <b>{pad(clock[0])}</b>
                  <i>时</i>
                  <b>{pad(clock[1])}</b>
                  <i>分</i>
                  <b>{pad(clock[2])}</b>
                  <i>秒</i>
                </p>
              ) : null}
              <div
                className={styles.progress}
                aria-hidden="true"
                style={{ '--p': (progress / 100).toFixed(4) } as CSSProperties}
              >
                <span />
              </div>
              {phase?.text ? <p className={styles.text}>{phase.text}</p> : null}
            </Rise>

            <DeviceNotice />

            <Link href="/" className={styles.back}>
              ← 回到门户
            </Link>
          </section>
        </div>
      </Content>
    </Shell>
  );
}
