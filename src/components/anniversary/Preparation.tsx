'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import styles from './Preparation.module.css';
import { getAnniversaryPhase, type AnniversaryPhase } from '@/components/home/anniversaryPhase';

type SourceResult = {
  id: string;
  name: string;
  url: string;
  ok: boolean;
  ms: number | null;
  precision?: 'ms' | 's';
  error?: string;
};

const FIVE_MIN_MS = 5 * 60 * 1000;
const FETCH_INTERVAL_MS = 1000;

/**
 * 各源与本机系统时间的偏差。
 * 注意：四个时间值全部来自网络接口（见 /api/beijing-time），
 * 这里比较用的系统时间只是被校验的对象，不是卡片时间的来源。
 */
function diffText(systemMs: number, sourceMs: number): { ok: boolean; text: string } {
  const diff = systemMs - sourceMs;
  const abs = Math.abs(diff);
  const ok = abs <= FIVE_MIN_MS;
  const sign = diff >= 0 ? '快' : '慢';
  const mins = Math.floor(abs / 60000);
  const secs = Math.floor((abs % 60000) / 1000);
  return { ok, text: `${sign} ${mins} 分 ${secs} 秒` };
}

/**
 * 500 天纪念日的筹备占位页。
 * 线上默认显示这一页；本地设 NEXT_PUBLIC_ANNIVERSARY_OPEN=1 才能看完整内容。
 * 顶部三阶段倒计时，下方四张卡片显示系统时间相对四个网络时间源的偏差，每秒刷新。
 */
export default function Preparation() {
  const [phase, setPhase] = useState<AnniversaryPhase | null>(null);
  const [results, setResults] = useState<SourceResult[]>([]);
  const [systemMs, setSystemMs] = useState(0);
  const [loading, setLoading] = useState(false);
  const [offline, setOffline] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const t0 = Date.now();
    try {
      const res = await fetch('/api/beijing-time', { cache: 'no-store' });
      const data: { sources: SourceResult[] } = await res.json();
      const t1 = Date.now();
      // 用请求往返的中点作为「此刻」的系统时间，抵消网络往返带来的偏差
      setSystemMs(Math.round((t0 + t1) / 2));
      setResults(Array.isArray(data.sources) ? data.sources : []);
      setOffline(false);
    } catch {
      // 取不到就标记离线，绝不填本地时间冒充网络结果
      setOffline(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setPhase(getAnniversaryPhase());
    load();
    const timer = window.setInterval(load, FETCH_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  const counting = !!phase && phase.days > 0;
  const progress = counting ? Math.max(0, Math.min(100, ((500 - phase!.days) / 500) * 100)) : 100;

  // 四个源里只要有 2 个在 5 分钟内即算通过——部分源偶发取不到时也能校验
  const passCount = results.reduce((n, s) => {
    if (!s.ok || s.ms === null) return n;
    return n + (diffText(systemMs, s.ms).ok ? 1 : 0);
  }, 0);
  const allOk = passCount >= 2;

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
            <span className={styles.clockHeadHint}>四个网络来源 · 每秒刷新</span>
          </div>

          <div className={styles.sourceCards}>
            {results.length ? results.map((s) => {
              const ok = s.ok && s.ms !== null;
              const d = ok ? diffText(systemMs, s.ms!) : null;
              return (
                <div key={s.id} className={`${styles.timeCard} ${!ok ? styles.timeCardFail : ''}`}>
                  <span className={styles.timeCardName} title={s.url}>
                    <span className={`${styles.dot} ${ok ? (d?.ok ? styles.dotOk : styles.dotBad) : styles.dotFail}`} />
                    {s.name}
                    {ok && s.precision === 's' && <span className={styles.precisionTag}>秒级</span>}
                  </span>
                  {ok ? (
                    <span className={`${styles.timeCardValue} ${d?.ok ? styles.valueOk : styles.valueBad}`}>
                      {d?.text}
                    </span>
                  ) : (
                    <button type="button" onClick={load} className={styles.retryBtn}>
                      获取失败 · 点击刷新
                    </button>
                  )}
                </div>
              );
            }) : (
              <div className={styles.timeCardEmpty}>
                {offline ? '网络不可用' : '正在连接时间源…'}
                <button type="button" onClick={load} className={styles.retryBtn} disabled={loading}>刷新</button>
              </div>
            )}
          </div>

          <p className={`${styles.rule} ${allOk ? styles.ruleOk : ''}`}>
            你的系统时间与下列北京时间只要有 2 个误差在 5 分钟之内，即可正常进入 500 天纪念日。
          </p>
          {results.length > 0 && (
            <p className={`${styles.ruleStatus} ${allOk ? styles.rulePass : styles.ruleFail}`}>
              {allOk ? `✓ 已通过 ${passCount} 个来源校验` : `✕ 仅 ${passCount} 个来源通过，请校准后重试`}
            </p>
          )}
          <p className={styles.sourceNote}>以上为你的系统时间相对各来源的偏差，时间值均来自网络，不使用本机时间。标注「秒级」的来源只返回到秒，其余精确到毫秒。</p>
        </div>

        <Link href="/" className={styles.back}>← 回到门户</Link>
      </section>
    </main>
  );
}
