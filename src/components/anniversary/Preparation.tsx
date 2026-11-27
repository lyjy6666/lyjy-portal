'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import styles from './Preparation.module.css';
import { getAnniversaryPhase, type AnniversaryPhase } from '@/components/home/anniversaryPhase';

/**
 * 500 天纪念日的筹备占位页。
 * 线上默认显示这一页；本地在 .env.local 里设 NEXT_PUBLIC_ANNIVERSARY_OPEN=1 才能看到完整内容。
 * 三阶段：倒计时（12/18 前）→ 当天提醒 → 已陪伴天数（12/19 起），与首页胶囊共用口径。
 */
export default function Preparation() {
  const [phase, setPhase] = useState<AnniversaryPhase | null>(null);
  useEffect(() => {
    setPhase(getAnniversaryPhase());
  }, []);

  const counting = !!phase && phase.days > 0;
  const progress = counting ? Math.max(0, Math.min(100, ((500 - phase!.days) / 500) * 100)) : 100;

  return (
    <main className={styles.page}>
      <div className={styles.stars} aria-hidden="true" />
      <section className={styles.card}>
        <p className={styles.kicker}>500 · 纪念日</p>
        <h1 className={styles.title}>{phase?.title ?? '为什么你会找到这里。'}</h1>

        {counting ? (
          <div className={styles.countdown} role="timer" aria-label={`距 500 天还有 ${phase!.days} 天`}>
            <span className={styles.countNumber}>{phase!.value}</span>
            <span className={styles.countUnit}>天</span>
          </div>
        ) : phase ? (
          <div className={styles.countdown}>
            <span className={styles.countWord}>{phase.value}</span>
          </div>
        ) : null}

        <div className={styles.progress} aria-hidden="true"><span style={{ width: `${progress}%` }} /></div>

        <p className={styles.text}>{phase?.text ?? '此处正在筹备 500 天纪念日，过几天再来吧。'}</p>
        <p className={styles.date}>{counting ? '2026.12.18 · 倒计时中' : '2026.12.18 · 500 天'}</p>
        <Link href="/" className={styles.back}>← 回到门户</Link>
      </section>
    </main>
  );
}
