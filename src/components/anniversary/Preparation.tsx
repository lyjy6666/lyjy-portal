'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import styles from './Preparation.module.css';
import { getAnniversaryPhase, type AnniversaryPhase } from '@/components/home/anniversaryPhase';

type TimeSource = {
  id: string;
  name: string;
  url: string;
  ms: number;
  time: string;
  fromFallback: boolean;
};

type TimeData = {
  serverTime: string;
  sources: TimeSource[];
};

const FIVE_MIN_MS = 5 * 60 * 1000;

/** 与某一北京时间源的误差：返回「快/慢 X 分 X 秒」及是否在 5 分钟内 */
function diffText(systemMs: number, sourceMs: number): { ok: boolean; text: string } {
  const diff = systemMs - sourceMs;
  const abs = Math.abs(diff);
  const ok = abs <= FIVE_MIN_MS;
  const sign = diff >= 0 ? '快' : '慢';
  const mins = Math.floor(abs / 60000);
  const secs = Math.floor((abs % 60000) / 1000);
  return { ok, text: `${sign} ${mins} 分 ${secs} 秒` };
}

function fmtSystemTime(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`;
}

/**
 * 500 天纪念日的筹备占位页。
 * 线上默认显示这一页；本地设 NEXT_PUBLIC_ANNIVERSARY_OPEN=1 才能看完整内容。
 * 顶部三阶段倒计时，下方四源北京时间 + 本机系统时间对时校验。
 */
export default function Preparation() {
  const [phase, setPhase] = useState<AnniversaryPhase | null>(null);
  const [timeData, setTimeData] = useState<TimeData | null>(null);
  const [systemMs, setSystemMs] = useState(0);
  /** 收到接口数据的本地时刻，用于把四源快照时间推进到「现在」 */
  const [receivedAt, setReceivedAt] = useState(0);

  useEffect(() => {
    setPhase(getAnniversaryPhase());
    setSystemMs(Date.now());

    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch('/api/beijing-time', { cache: 'no-store' });
        const data: TimeData = await res.json();
        if (!cancelled && Array.isArray(data.sources)) {
          setTimeData(data);
          setReceivedAt(Date.now());
        }
      } catch {
        // 对时失败时保留空态，不伪造时间
      }
    };
    load();
    const fetchTimer = window.setInterval(load, 30_000);
    const clockTimer = window.setInterval(() => setSystemMs(Date.now()), 100);

    return () => {
      cancelled = true;
      window.clearInterval(fetchTimer);
      window.clearInterval(clockTimer);
    };
  }, []);

  const counting = !!phase && phase.days > 0;
  const progress = counting ? Math.max(0, Math.min(100, ((500 - phase!.days) / 500) * 100)) : 100;

  // 把四源快照按「收到数据后经过的时间」推进，避免误差数字随秒表一路爬升
  const elapsed = receivedAt ? systemMs - receivedAt : 0;
  const diffs = timeData && systemMs
    ? timeData.sources.map((s) => diffText(systemMs, s.ms + elapsed))
    : [];
  const allOk = diffs.length === 4 && diffs.every((d) => d.ok);

  return (
    <main className={styles.page}>
      <div className={styles.stars} aria-hidden="true" />
      <section className={styles.card}>
        <p className={styles.kicker}>500 · 纪念日</p>

        <p className={styles.lead}>{phase?.title ?? '距离 500 天纪念日还有：'}</p>
        <div className={styles.countdown} role="timer" aria-label={`${phase?.title ?? '距离 500 天纪念日还有'} ${phase?.value ?? '…'}`}>
          <span className={styles.countNumber}>{phase?.value ?? '…'}</span>
          {phase?.tail && <span className={styles.countUnit}>{phase.tail}</span>}
        </div>
        <div className={styles.progress} aria-hidden="true"><span style={{ width: `${progress}%` }} /></div>

        <p className={styles.text}>{phase?.text ?? '正在准备中。'}</p>

        <div className={styles.clockPanel}>
          <div className={styles.clockHead}>
            <span>北京时间校准</span>
            <span className={styles.clockHeadHint}>四个独立来源 · 精确到毫秒</span>
          </div>

          <ul className={styles.sourceList}>
            {timeData?.sources.map((s, i) => (
              <li key={s.id} className={styles.sourceRow}>
                <span className={styles.sourceName} title={s.url}>
                  {s.name}
                  {s.fromFallback && <span className={styles.fallbackTag}>本机兜底</span>}
                </span>
                <code className={styles.sourceTime}>{s.time}</code>
                <span className={`${styles.diff} ${diffs[i]?.ok ? styles.diffOk : styles.diffBad}`}>
                  {diffs[i] ? diffs[i].text : '—'}
                </span>
              </li>
            )) ?? (
              <li className={styles.sourceLoading}>正在连接时间源…</li>
            )}
          </ul>

          <div className={styles.systemRow}>
            <span className={styles.sourceName}>你的系统时间</span>
            <code className={styles.sourceTime}>{systemMs ? fmtSystemTime(systemMs) : '读取中…'}</code>
            <span className={styles.systemTag}>本机</span>
          </div>

          <p className={`${styles.rule} ${allOk ? styles.ruleOk : ''}`}>
            只有当你的系统时间与下列四个北京时间误差均在 5 分钟之内，才可正常进入 500 天纪念日。
          </p>
          {timeData && (
            <p className={`${styles.ruleStatus} ${allOk ? styles.rulePass : styles.ruleFail}`}>
              {allOk ? '✓ 本机时间校验通过' : '✕ 本机时间未通过校验，请校准后重试'}
            </p>
          )}
        </div>

        <Link href="/" className={styles.back}>← 回到门户</Link>
      </section>
    </main>
  );
}
