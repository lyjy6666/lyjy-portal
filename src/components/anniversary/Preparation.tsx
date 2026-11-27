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
const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;
const FETCH_INTERVAL_MS = 10_000;

const pad = (n: number, len = 2) => String(n).padStart(len, '0');

/** 北京时间格式化（本地推进用，毫秒持续跳动） */
function fmtBeijingTime(ms: number): string {
  const d = new Date(ms + BEIJING_OFFSET_MS);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}.${pad(d.getUTCMilliseconds(), 3)}`;
}

/** 本机系统时间格式化（本地时区） */
function fmtSystemTime(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`;
}

/** 与某一北京时间源的误差：返回「快/慢 X 分 X 秒」及是否在 5 分钟内 */
function diffText(systemMs: number, sourceMs: number): { ok: boolean; text: string } {
  const diff = systemMs - sourceMs;
  const abs = Math.abs(diff);
  const ok = abs <= FIVE_MIN_MS;
  const sign = diff >= 0 ? '快' : '慢';
  return { ok, text: `${sign} ${Math.floor(abs / 60000)} 分 ${Math.floor((abs % 60000) / 1000)} 秒` };
}

/**
 * 500 天纪念日的筹备占位页。
 * 线上默认显示这一页；本地设 NEXT_PUBLIC_ANNIVERSARY_OPEN=1 才能看完整内容。
 * 顶部三阶段倒计时，下方四源北京时间 + 本机系统时间持续对时校验。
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
        // 对时失败时保留上一次数据，不伪造时间
      }
    };
    load();
    // 持续重新获取四源时间，每秒推进显示，直到组件卸载
    const fetchTimer = window.setInterval(load, FETCH_INTERVAL_MS);
    const clockTimer = window.setInterval(() => setSystemMs(Date.now()), 1000);

    return () => {
      cancelled = true;
      window.clearInterval(fetchTimer);
      window.clearInterval(clockTimer);
    };
  }, []);

  const counting = !!phase && phase.days > 0;
  const progress = counting ? Math.max(0, Math.min(100, ((500 - phase!.days) / 500) * 100)) : 100;

  // 四源时间 = 接口快照 + 距今经过时间，毫秒持续跳动；误差基于同一个推进后的值
  const elapsed = receivedAt ? systemMs - receivedAt : 0;
  const advanced = timeData?.sources.map((s) => s.ms + elapsed) ?? [];
  const diffs = advanced.map((ms) => diffText(systemMs, ms));
  const allOk = advanced.length === 4 && diffs.every((d) => d.ok);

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
            <span className={styles.clockHeadHint}>四个来源 · 持续对时 · 精确到毫秒</span>
          </div>

          <ul className={styles.sourceList}>
            {timeData?.sources.map((s, i) => (
              <li key={s.id} className={styles.sourceRow}>
                <span className={styles.sourceName} title={s.url}>
                  {s.name}
                  {s.fromFallback && <span className={styles.fallbackTag}>本站时间</span>}
                </span>
                <code className={styles.sourceTime}>{fmtBeijingTime(advanced[i])}</code>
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
          <p className={styles.sourceNote}>个别来源暂时连不上时，该行显示本站服务器时间（非该来源实时值）。</p>
        </div>

        <Link href="/" className={styles.back}>← 回到门户</Link>
      </section>
    </main>
  );
}
