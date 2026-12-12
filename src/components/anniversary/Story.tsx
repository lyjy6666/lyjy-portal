'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import Link from 'next/link';
import { CountUp } from '@/components/fx/Fx';
import {
  ANNIVERSARY_DAY,
  CATEGORY_COLORS,
  RELEASES,
  SITE_START,
  STEPS,
  STORY,
} from '@/data/anniversary';
import { formatDate } from '@/data/anniversaryDates';
import { flattenServices } from '@/data/services';
import { Content, default as Shell } from './Shell';
import Sky from './Sky';
import TopBar from './TopBar';
import ProgressRail, { type Check } from './ProgressRail';
import { Lines, Rise } from './Reveal';
import OrbitScene from './OrbitScene';
import { AutoPlayDock, PlayCta, useAutoPlay, useIdleCountdown, type IdleCountdown } from './AutoPlay';
import { DeviceNotice } from './DeviceNotice';
import { useMusic } from './Music';
import ui from './ui.module.css';
import styles from './Story.module.css';

const TINT_HERO = '#38bdf8';
const TINT_CAPSULE = '#fbbf24';

/**
 * 500 天 · 星轨（主页面）
 *
 * 一条线从头走到尾：封面 → 钉住的七步星轨 → 这一个月 → 时间胶囊 → 尾声。
 * 原生滚动，不劫持滚轮；右侧的时间进度轨一路显示读到哪一天。
 */
export default function AnniversaryStory() {
  const [tint, setTint] = useState(TINT_HERO);
  const orbitRef = useRef<HTMLElement>(null);
  const recentRef = useRef<HTMLElement>(null);
  const capsuleRef = useRef<HTMLElement>(null);
  const endingRef = useRef<HTMLElement>(null);
  // 星轨的自动播放：按配好的节奏替读者滚动整页
  const tailRefs = useMemo(
    () => [recentRef, capsuleRef, endingRef],
    // 引用对象本身不会变，只需要固定这个数组的身份
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const autoPlay = useAutoPlay(orbitRef, tailRefs);
  const music = useMusic();
  // useAutoPlay 每次渲染返回新对象：用 ref 拿最新函数，保持 playWithMusic 身份稳定，
  // 否则 useIdleCountdown 的 effect 会因为 onFire 变化而反复重置，10 秒倒计时永远走不完。
  const playRef = useRef(autoPlay.play);
  playRef.current = autoPlay.play;
  const musicPlayRef = useRef(music.play);
  musicPlayRef.current = music.play;
  /** 播放星轨时把背景音乐一并启动；音乐是否出声仍由开关和用户手势决定 */
  const playWithMusic = useCallback(() => {
    musicPlayRef.current();
    playRef.current();
  }, []);
  // 进页面后一直没动：封面上倒数十秒，到点自己开始放
  const idle = useIdleCountdown(autoPlay.playable, playWithMusic);

  // 星轨之外的段落：谁的顶端越过了视口中线，就用谁的颜色
  useEffect(() => {
    let raf = 0;
    const sync = () => {
      raf = 0;
      const mid = window.innerHeight * 0.5;
      const orbit = orbitRef.current;
      if (orbit) {
        const rect = orbit.getBoundingClientRect();
        if (rect.top <= mid && rect.bottom > mid) return; // 星轨自己按步骤报颜色
      }
      let next = TINT_HERO;
      if (capsuleRef.current && capsuleRef.current.getBoundingClientRect().top <= mid) next = TINT_CAPSULE;
      if (endingRef.current && endingRef.current.getBoundingClientRect().top <= mid) next = TINT_HERO;
      setTint(next);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(sync);
    };
    sync();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  const checks = useMemo<Check[]>(() => {
    const top = (ref: RefObject<HTMLElement | null>) => () => {
      const el = ref.current;
      if (!el) return 0;
      return el.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.5;
    };
    // 星轨钉在屏幕上，每一步的起点是「段落顶端 + 已滚过的钉住距离」
    const orbitAt = (i: number) => () => {
      const el = orbitRef.current;
      if (!el) return 0;
      const rect = el.getBoundingClientRect();
      const pinned = el.offsetHeight - window.innerHeight;
      return rect.top + window.scrollY + (pinned * i) / STEPS.length;
    };
    return [
      { id: 'hero', label: '封面', date: SITE_START, at: () => 0 },
      ...STEPS.map((s, i) => ({ id: s.id, label: s.kicker, date: s.date, to: s.to, at: orbitAt(i) })),
      // 星轨走完就到了今天，后面三段读数停在纪念日
      { id: 'recent', label: '这一个月', date: ANNIVERSARY_DAY, at: top(recentRef) },
      { id: 'capsule', label: '时间胶囊', date: ANNIVERSARY_DAY, at: top(capsuleRef) },
      { id: 'ending', label: '尾声', date: ANNIVERSARY_DAY, at: top(endingRef) },
    ];
  }, []);

  return (
    <Shell tint={tint}>
      <Sky />
      <TopBar
        title="星轨"
        links={[
          { href: '/anniversary/machine', label: '时光机' },
          { href: '/anniversary/capsule', label: '时间胶囊' },
        ]}
      />
      <ProgressRail checks={checks} />
      <AutoPlayDock ctrl={autoPlay} />
      <Content as="main">
        <Hero onPlay={playWithMusic} seconds={autoPlay.seconds} playable={autoPlay.playable} count={idle} />
        <OrbitScene sectionRef={orbitRef} onTint={setTint} />
        <Recent ref={recentRef} />
        <CapsuleBridge ref={capsuleRef} />
        <Ending ref={endingRef} />
      </Content>
    </Shell>
  );
}

/* ============================================================
   封面
   ============================================================ */

function Hero({
  onPlay,
  seconds,
  playable,
  count,
}: {
  onPlay: () => void;
  seconds: number;
  playable: boolean;
  /** 进页面后的倒计时（没在倒的时候是 null） */
  count: IdleCountdown | null;
}) {
  const services = useMemo(() => flattenServices(), []);

  return (
    <section className={styles.hero}>
      {/* 今天的门户：23 个入口绕成一圈，慢慢转 */}
      <div className={styles.heroRing} aria-hidden="true">
        <svg viewBox="0 0 400 400" className={styles.heroSvg}>
          <circle cx="200" cy="200" r="198" className={styles.heroOrbit} />
          <circle cx="200" cy="200" r="146" className={styles.heroOrbitDash} />
          {services.map((s, i) => {
            const a = ((-90 + (i * 360) / services.length) * Math.PI) / 180;
            return (
              <circle
                key={s.id}
                className={styles.heroNode}
                cx={(200 + 172 * Math.cos(a)).toFixed(2)}
                cy={(200 + 172 * Math.sin(a)).toFixed(2)}
                r="3"
                fill={CATEGORY_COLORS[s.color] ?? '#9abafa'}
                style={{ animationDelay: `${0.7 + i * 0.07}s` }}
              />
            );
          })}
        </svg>
      </div>

      <div className={styles.heroInner}>
        <Rise y={12}>
          <p className={ui.kicker}>
            {formatDate(SITE_START)} — {formatDate(ANNIVERSARY_DAY)}
          </p>
        </Rise>
        <h1 className={styles.heroTitle} aria-label="建站 500 天">
          <span className={styles.heroNum} aria-hidden="true">
            <CountUp value={500} start duration={2600} power={5} />
          </span>
          <span className={styles.heroUnit} aria-hidden="true">
            天
          </span>
        </h1>
        <Lines text={STORY.hero.lead} className={styles.heroLead} delay={0.9} />
        <ul className={styles.heroStats} aria-label="总览">
          {STORY.hero.stats.map((stat, i) => (
            <li key={stat.label}>
              <strong>
                <CountUp value={stat.value} start duration={1800} power={4} delay={700 + i * 160} />
              </strong>
              <span>{stat.label}</span>
            </li>
          ))}
        </ul>

        {/* 手机、平板、太窄的窗口：提示电脑上才完整 */}
        <DeviceNotice compact className={styles.heroNotice} />
      </div>

      {/* 推荐的看法：不点的话倒数十秒也会自己开始；点了立刻开始 */}
      {playable ? (
        <div className={styles.heroCue}>
          <PlayCta onClick={onPlay} seconds={seconds} count={count} />
          <span className={styles.heroHint}>{count ? '动一下就不自动播了' : '或者自己往下翻'}</span>
        </div>
      ) : null}
    </section>
  );
}

/* ============================================================
   这一个月
   ============================================================ */

function Recent({ ref }: { ref?: RefObject<HTMLElement | null> }) {
  return (
    <section ref={ref} className={`${styles.section} ${ui.wrap}`} aria-labelledby="recent-title">
      <Rise className={styles.head}>
        <p className={ui.kicker}>{STORY.recent.kicker}</p>
        <h2 id="recent-title" className={ui.title}>
          {STORY.recent.title}
        </h2>
        <p className={ui.lead}>{STORY.recent.lead}</p>
      </Rise>
      <ol className={styles.list}>
        {RELEASES.map((r, i) => (
          <li key={r.title}>
            <Rise delay={Math.min(i, 5) * 0.06} y={18}>
              <Link href={r.href} className={styles.row}>
                <time dateTime={r.date} className={styles.date}>
                  {formatDate(r.date)}
                </time>
                <span className={styles.ver}>{r.version}</span>
                <span className={styles.rowBody}>
                  <strong>{r.title}</strong>
                  <span>{r.text}</span>
                </span>
                <span className={styles.cta}>
                  {r.cta}
                  <i aria-hidden="true">→</i>
                </span>
              </Link>
            </Rise>
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ============================================================
   时间胶囊
   ============================================================ */

function CapsuleBridge({ ref }: { ref?: RefObject<HTMLElement | null> }) {
  return (
    <section ref={ref} className={styles.capsule} aria-labelledby="capsule-title">
      <Rise y={0} className={styles.capsuleVisual}>
        <span className={styles.core} />
        <span className={styles.orbit} />
        <span className={`${styles.orbit} ${styles.orbit2}`} />
      </Rise>
      <Rise y={12}>
        <p className={ui.kicker}>{STORY.capsule.kicker}</p>
      </Rise>
      <Rise y={16}>
        <h2 id="capsule-title" className={ui.title}>
          {STORY.capsule.title}
        </h2>
      </Rise>
      <Rise y={16} delay={0.1}>
        <p className={`${ui.lead} ${styles.center}`}>{STORY.capsule.lead}</p>
      </Rise>
      <Rise y={16} delay={0.2} className={styles.actions}>
        <Link href="/anniversary/capsule" className={`${ui.btn} ${ui.gold}`}>
          去写一封<span className={ui.arrow} aria-hidden="true">→</span>
        </Link>
        <Link href="/anniversary/machine?v=v8.4" className={ui.btn}>
          去时光机，亲手打开 {formatDate(SITE_START)}
        </Link>
      </Rise>
    </section>
  );
}

/* ============================================================
   尾声
   ============================================================ */

function Ending({ ref }: { ref?: RefObject<HTMLElement | null> }) {
  return (
    <section ref={ref} className={styles.ending} aria-labelledby="ending-title">
      <h2 id="ending-title" className={styles.endTitle}>
        <Lines text={STORY.ending.lines.join('\n')} stagger={0.32} />
      </h2>
      <p className={styles.endNote}>{STORY.ending.note}</p>
      <p className={styles.truth}>{STORY.truth}</p>
      <nav className={styles.endLinks} aria-label="继续逛">
        <Link href="/anniversary/machine" className={ui.btn}>
          时光机
        </Link>
        <Link href="/anniversary/capsule" className={ui.btn}>
          时间胶囊
        </Link>
        <Link href="/" className={`${ui.btn} ${ui.gold}`}>
          回到门户<span className={ui.arrow} aria-hidden="true">→</span>
        </Link>
      </nav>
    </section>
  );
}
