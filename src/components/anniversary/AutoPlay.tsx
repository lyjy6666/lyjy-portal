'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useTransform,
  type MotionValue,
} from 'framer-motion';
import { STEPS } from '@/data/anniversary';
import ui from './ui.module.css';
import styles from './AutoPlay.module.css';

/* ============================================================
   节奏：时间轴上的一串「停靠点」，第 t 秒页面应该滚到 y
   ============================================================ */

const N = STEPS.length;

/** 星轨一步之内的三个节点，各占这一步进度的多少：文字换完、主动画收尾、停留结束 */
const ENTER_K = 0.14;
const HOLD_K = 0.86;
const EXIT_K = 0.92;
/** 进场、退场各用多久（秒） */
const ENTER_T = 0.45;
const EXIT_T = 0.4;

type Pace = { body: number; hold: number; bodyEnd?: number; holdEnd?: number };

/**
 * 星轨每一步用几秒：主动画走多久、画完停多久。
 * 按每一步要读的字数和动画的长短配的；最后一步没有退场，动画一直走到头再停。
 */
const PACE: Pace[] = [
  { body: 3.2, hold: 2.6 }, // 起点
  { body: 4.4, hold: 2.8 }, // 三条线
  { body: 4, hold: 2.2 }, // 空窗
  { body: 4.4, hold: 2, bodyEnd: 0.965, holdEnd: 0.975 }, // 回归：工具线到 0.95 才画完
  { body: 4, hold: 2.6 }, // 爆发
  { body: 4.2, hold: 2.6 }, // 合并
  { body: 6.2, hold: 3, bodyEnd: 1, holdEnd: 1 }, // 现在
];

/** 星轨之后的三段：滑到位 → 比屏幕高就慢慢推过去 → 停下来读 */
const TAIL: { label: string; cruise: number; hold: number }[] = [
  { label: '这一个月', cruise: 10, hold: 1 }, // 六行更新，一行一行读过去
  { label: '时间胶囊', cruise: 6, hold: 4.5 },
  // 尾声在页面最底部，控制条会压住那排按钮：到位就收，不多停
  { label: '尾声', cruise: 6, hold: 0 },
];
/** 每进入一段，滑过去用几秒 */
const TAIL_ENTER_T = 1.8;

/** 整页大约放多久：星轨 + 三段的进入、推移、停留（按桌面尺寸估） */
const EST_SECONDS =
  Math.round(
    (PACE.reduce((sum, pace) => sum + ENTER_T + pace.body + pace.hold + EXIT_T, 0) +
      TAIL.reduce((sum, sec) => sum + TAIL_ENTER_T + sec.cruise + sec.hold, 0)) /
      5,
  ) * 5;

type Stop = { t: number; y: number; curved: boolean };
/** 一段（星轨的一步，或后面的一个段落）在时间轴上占多久、从哪滚起 */
export type Chapter = { label: string; t0: number; t1: number; y: number };
type Timeline = { stops: Stop[]; total: number; chapters: Chapter[] };
type Geometry = { top: number; pinned: number; vh: number };

const easeInOut = (u: number) => 0.5 - 0.5 * Math.cos(Math.PI * u);
const easeInOutInv = (u: number) => Math.acos(1 - 2 * u) / Math.PI;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** 按此刻的页面尺寸，把整页的停靠点量出来 */
function buildTimeline(g: Geometry, tailRefs: RefObject<HTMLElement | null>[]): Timeline {
  const stops: Stop[] = [];
  const chapters: Chapter[] = [];
  let t = 0;
  const push = (y: number, curved: boolean) => stops.push({ t, y, curved });

  PACE.forEach((pace, i) => {
    const y = (k: number) => g.top + ((i + k) / N) * g.pinned;
    chapters.push({ label: STEPS[i].kicker, t0: t, t1: t, y: y(0) });
    push(y(0), false);
    t += ENTER_T;
    push(y(ENTER_K), false);
    t += pace.body;
    push(y(pace.bodyEnd ?? HOLD_K), true);
    t += pace.hold;
    push(y(pace.holdEnd ?? EXIT_K), false);
    if (i < N - 1) {
      t += EXIT_T;
      push(y(1), false);
    }
    chapters[i].t1 = t;
  });

  const docMax = document.documentElement.scrollHeight - g.vh;
  let reached = g.top + g.pinned;
  TAIL.forEach((sec, i) => {
    const rect = tailRefs[i]?.current?.getBoundingClientRect();
    const top = rect ? rect.top + window.scrollY : reached;
    // 放得下一屏就居中，放不下就让标题贴着顶栏
    const startY = Math.max(reached, Math.min(docMax, top - Math.max(g.vh * 0.1, (g.vh - (rect?.height ?? 0)) / 2)));
    const endY = rect && rect.height > g.vh * 0.92 ? Math.min(docMax, top + rect.height - g.vh * 0.92) : startY;
    const t0 = t;
    t += TAIL_ENTER_T;
    push(startY, true);
    if (endY - startY > 8) {
      t += sec.cruise;
      push(endY, false);
    }
    t += sec.hold;
    push(Math.max(endY, startY), false);
    chapters.push({ label: sec.label, t0, t1: t, y: startY });
    reached = Math.max(endY, startY);
  });

  return { stops, total: t, chapters };
}

function yAt(tl: Timeline, t: number): number {
  const s = tl.stops;
  if (t <= 0) return s[0].y;
  for (let i = 0; i < s.length - 1; i++) {
    const a = s[i];
    const b = s[i + 1];
    if (t < b.t) {
      const u = (t - a.t) / (b.t - a.t);
      return a.y + (b.y - a.y) * (b.curved ? easeInOut(u) : u);
    }
  }
  return s[s.length - 1].y;
}

/** 从位置反查时间：从这一刻开始播，画面和手动滚到这里时一模一样 */
function timeAt(tl: Timeline, y: number): number {
  const s = tl.stops;
  if (y <= s[0].y) return 0;
  for (let i = 0; i < s.length - 1; i++) {
    const a = s[i];
    const b = s[i + 1];
    if (y < a.y - 1e-6 || y > b.y + 1e-6) continue;
    if (b.y - a.y < 1e-6) return a.t; // 停留段：从停留的开头算，让人把这段读完
    const u = clamp((y - a.y) / (b.y - a.y), 0, 1);
    return a.t + (b.t - a.t) * (b.curved ? easeInOutInv(u) : u);
  }
  return tl.total;
}

const chapterAt = (chapters: Chapter[], t: number) => {
  let i = 0;
  for (let k = 0; k < chapters.length; k++) if (chapters[k].t0 <= t) i = k;
  return i;
};

const SCROLL_KEYS = ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '];

/* ============================================================
   控制器：播放 = 按节奏替读者滚动页面
   ============================================================ */

export type PlayMode = 'idle' | 'glide' | 'play' | 'paused';

type Run = {
  tl: Timeline;
  /** glide：先滑到出发点；timeline：按时间轴走 */
  phase: 'glide' | 'timeline';
  /** 滑到出发点以后：接着播 / 停在那儿 */
  after: 'play' | 'paused';
  y0: number;
  y1: number;
  glideT: number;
  glideDur: number;
  /** 时间轴上播到第几秒 */
  t: number;
};

/**
 * 自动播放不另做一套动画，而是按配好的节奏替读者滚动整页——
 * 从头到尾只有「滚动位置」一个真相，进度轨、日期读数、配色全都自然跟上。
 * 每一帧都核对滚动位置：一旦对不上，就是读者自己在滚，播放立刻停手、绝不抢回来。
 * 标签页切到后台时浏览器会冻结动画，回来时从原地接着放。
 */
export function useAutoPlay(sectionRef: RefObject<HTMLElement | null>, tailRefs: RefObject<HTMLElement | null>[]) {
  const reduce = useReducedMotion() ?? false;
  const [mode, setMode] = useState<PlayMode>('idle');
  const [inView, setInView] = useState(false);
  const [chapter, setChapter] = useState(0);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const time = useMotionValue(0);
  const chaptersRef = useRef<Chapter[]>([]);
  const run = useRef<Run | null>(null);
  const modeRef = useRef<PlayMode>('idle');
  const raf = useRef(0);
  const last = useRef(0);
  /** 上一帧我们把滚动位置设成了多少；下一帧对不上，就是读者自己在滚 */
  const expect = useRef<number | null>(null);

  const set = useCallback((m: PlayMode) => {
    modeRef.current = m;
    setMode(m);
  }, []);

  const halt = useCallback(() => {
    cancelAnimationFrame(raf.current);
    run.current = null;
    expect.current = null;
    set('idle');
  }, [set]);

  /** 量一下星轨这一段：顶端在哪、钉住多长；顺便把整页的停靠点排好 */
  const plan = useCallback(() => {
    const el = sectionRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const vh = window.innerHeight;
    const pinned = el.offsetHeight - vh;
    if (pinned <= 0) return null;
    return buildTimeline({ top: rect.top + window.scrollY, pinned, vh }, tailRefs);
  }, [sectionRef, tailRefs]);

  const adopt = useCallback((tl: Timeline) => {
    chaptersRef.current = tl.chapters;
    setChapters(tl.chapters);
  }, []);

  const frame = useCallback(
    (now: number) => {
      const r = run.current;
      if (!r) return;
      if (expect.current !== null && Math.abs(window.scrollY - expect.current) > 2) {
        halt();
        return;
      }
      // 掉帧的时候宁可放慢一点，也不要跳
      const dt = clamp((now - last.current) / 1000, 0, 0.064);
      last.current = now;

      let y = window.scrollY;
      if (r.phase === 'glide') {
        r.glideT += dt;
        const u = Math.min(1, r.glideT / r.glideDur);
        y = r.y0 + (r.y1 - r.y0) * easeInOut(u);
        if (u >= 1) {
          if (r.after === 'paused') {
            expect.current = window.scrollY;
            set('paused');
            return;
          }
          r.phase = 'timeline';
          set('play');
        }
      }
      if (r.phase === 'timeline') {
        r.t = Math.min(r.tl.total, r.t + dt);
        time.set(r.t);
        y = yAt(r.tl, r.t);
      }
      window.scrollTo({ top: y, left: 0, behavior: 'instant' as ScrollBehavior });
      expect.current = y;
      if (r.phase === 'timeline' && r.t >= r.tl.total) {
        halt();
        return;
      }
      raf.current = requestAnimationFrame(frame);
    },
    [halt, set, time],
  );

  /** 滑到页面上的某个位置，到了以后接着播 / 停在那儿。已经在原地就直接开始 */
  const seek = useCallback(
    (target: number, after: Run['after']) => {
      const tl = plan();
      if (!tl) return;
      const cur = window.scrollY;
      const goal = clamp(target, tl.stops[0].y, tl.stops[tl.stops.length - 1].y);
      const t = timeAt(tl, goal);
      const dist = Math.abs(goal - cur);
      cancelAnimationFrame(raf.current);
      adopt(tl);
      time.set(t);
      const next: Run = { tl, phase: 'timeline', after, y0: cur, y1: goal, glideT: 0, glideDur: 1, t };
      if (dist < 4) {
        if (after === 'paused') {
          expect.current = cur;
          run.current = next;
          set('paused');
          return;
        }
        run.current = next;
        set('play');
      } else {
        run.current = { ...next, phase: 'glide', glideDur: clamp(0.4 + dist / 3000, 0.5, 1.3) };
        set('glide');
      }
      expect.current = null;
      last.current = performance.now();
      raf.current = requestAnimationFrame(frame);
    },
    [adopt, frame, plan, set, time],
  );

  const play = useCallback(() => {
    if (reduce) return;
    const cur = window.scrollY;
    const r = run.current;
    // 滑向出发点的路上按了暂停：接着滑
    if (
      modeRef.current === 'paused' &&
      r &&
      r.phase === 'glide' &&
      expect.current !== null &&
      Math.abs(cur - expect.current) <= 2
    ) {
      r.after = 'play';
      expect.current = null;
      last.current = performance.now();
      set('play');
      raf.current = requestAnimationFrame(frame);
      return;
    }
    const tl = plan();
    if (!tl) return;
    const first = tl.stops[0].y;
    const lastStop = tl.stops[tl.stops.length - 1].y;
    // 还没走进星轨、或者页面已经到底：从头放
    seek(cur < first - 4 || cur > lastStop - 4 ? first : cur, 'play');
  }, [frame, plan, reduce, seek, set]);

  const jumpTo = useCallback(
    (i: number) => {
      if (reduce) return;
      const c = chaptersRef.current[i];
      if (c) seek(c.y, modeRef.current === 'paused' ? 'paused' : 'play');
    },
    [reduce, seek],
  );

  const toggle = useCallback(() => {
    if (modeRef.current === 'play' || modeRef.current === 'glide') {
      cancelAnimationFrame(raf.current);
      set('paused');
    } else {
      play();
    }
  }, [play, set]);

  useEffect(() => {
    if (reduce) return;
    let queued = 0;
    const sync = () => {
      queued = 0;
      const el = sectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight;
      // 星轨还在屏幕中段：控制条才出来
      setInView(rect.top <= vh * 0.45 && rect.bottom >= vh * 0.5);
      // 暂停的时候读者自己滚走了：回到没播放过的样子
      if (modeRef.current === 'paused') {
        const e = expect.current;
        if (e === null || Math.abs(window.scrollY - e) > 2) halt();
      }
    };
    const onScroll = () => {
      if (!queued) queued = requestAnimationFrame(sync);
    };
    const onResize = () => {
      // 视口变了（比如手机地址栏收起）：按新尺寸重新排停靠点，播放不中断
      const r = run.current;
      const fresh = plan();
      if (r && fresh) {
        const goal = r.phase === 'glide' ? r.y1 : yAt(r.tl, r.t);
        r.t = timeAt(fresh, goal);
        r.y1 = yAt(fresh, r.t);
        r.tl = fresh;
        adopt(fresh);
      }
      onScroll();
    };
    const onKey = (e: KeyboardEvent) => {
      if (!SCROLL_KEYS.includes(e.key)) return;
      // 焦点在按钮上时，空格和回车是点按钮，不是翻页
      if (
        (e.key === ' ' || e.key === 'Enter') &&
        e.target instanceof HTMLElement &&
        e.target.closest('button, a, input, textarea')
      ) {
        return;
      }
      halt();
    };
    sync();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(queued);
      cancelAnimationFrame(raf.current);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKey);
    };
  }, [adopt, halt, plan, reduce, sectionRef]);

  useMotionValueEvent(time, 'change', (t) => setChapter(chapterAt(chaptersRef.current, t)));

  return {
    mode,
    /** 平铺模式（减少动效）下没有可播的东西 */
    playable: !reduce,
    active: (inView || mode !== 'idle') && !reduce,
    chapter,
    chapters,
    time,
    play,
    toggle,
    jumpTo,
    restart: () => seek(chaptersRef.current[0]?.y ?? 0, 'play'),
    seconds: EST_SECONDS,
  };
}

export type AutoPlay = ReturnType<typeof useAutoPlay>;

/* ============================================================
   进页面后的倒计时：一直没动就自己开始放
   ============================================================ */

/** 进页面后一直没动，这么多秒就自己开始放 */
export const IDLE_SECONDS = 10;

export type IdleCountdown = {
  /** 还剩几秒（整数，给文字用） */
  left: number;
  /** 1 → 0，给那一圈走的环用 */
  progress: MotionValue<number>;
};

/** 这些都算「读者动了」：滚轮、触摸、按下、按键（有的动作滚不动页面，所以不只看滚动位置） */
const IDLE_BREAKS = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/**
 * 进页面后读者一直没动：倒计时走完就自己开始播。
 * 一有动作就作罢，回到「想看再点」；只倒这一次。标签页切到后台时倒计时也停。
 */
export function useIdleCountdown(active: boolean, onFire: () => void): IdleCountdown | null {
  const [left, setLeft] = useState<number | null>(null);
  const progress = useMotionValue(1);

  useEffect(() => {
    if (!active) return;
    // 刷新后浏览器把滚动位置还原到了半路：人不在封面上，不倒计时
    if (window.scrollY > 40) return;

    let remain = IDLE_SECONDS;
    let shown = IDLE_SECONDS;
    let last = performance.now();
    let raf = 0;
    let over = false;
    const detach = () => {
      for (const type of IDLE_BREAKS) window.removeEventListener(type, stop);
    };
    const stop = () => {
      if (over) return;
      over = true;
      cancelAnimationFrame(raf);
      detach();
      setLeft(null);
    };
    const tick = (now: number) => {
      // 从后台回来的那一帧不算时间
      remain -= clamp((now - last) / 1000, 0, 0.25);
      last = now;
      progress.set(Math.max(0, remain / IDLE_SECONDS));
      // 自己滚走了（拖滚动条、键盘翻页）也算动了
      if (window.scrollY > 40) {
        stop();
        return;
      }
      if (remain <= 0) {
        over = true;
        detach();
        setLeft(null);
        onFire();
        return;
      }
      const whole = Math.max(1, Math.ceil(remain));
      if (whole !== shown) {
        shown = whole;
        setLeft(whole);
      }
      raf = requestAnimationFrame(tick);
    };
    for (const type of IDLE_BREAKS) window.addEventListener(type, stop, { passive: true });
    setLeft(IDLE_SECONDS);
    raf = requestAnimationFrame(tick);

    return () => {
      over = true;
      cancelAnimationFrame(raf);
      detach();
    };
  }, [active, onFire, progress]);

  return left === null ? null : { left, progress };
}

/* ============================================================
   界面
   ============================================================ */

function IconPlay() {
  return (
    <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
      <path d="M3.4 1.9v8.2L10.2 6z" fill="currentColor" />
    </svg>
  );
}

function IconPause() {
  return (
    <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
      <path d="M3 2h2.2v8H3zM6.8 2H9v8H6.8z" fill="currentColor" />
    </svg>
  );
}

/** 封面上的入口：和底部控制条是同一个播放器。倒计时在的时候，播放键外面那圈环一边走一边变短 */
export function PlayCta({
  onClick,
  seconds,
  count,
}: {
  onClick: () => void;
  seconds: number;
  count?: IdleCountdown | null;
}) {
  return (
    <button
      type="button"
      className={`${ui.btn} ${styles.cta}`}
      onClick={(e) => {
        e.currentTarget.blur();
        onClick();
      }}
    >
      <span className={styles.ctaIcon}>
        <IconPlay />
        {count ? (
          <svg className={styles.ctaRing} viewBox="0 0 40 40" aria-hidden="true">
            <motion.circle className={styles.ctaRingLine} cx="20" cy="20" r="18" style={{ pathLength: count.progress }} />
          </svg>
        ) : null}
      </span>
      自动播放
      <span className={styles.ctaMeta} aria-hidden="true">
        {count ? `${count.left} 秒后自动开始` : `约 ${seconds} 秒`}
      </span>
    </button>
  );
}

function Segment({
  index,
  current,
  time,
  range,
  label,
  onPick,
}: {
  index: number;
  /** 现在播到第几段 */
  current: number;
  time: MotionValue<number>;
  range: { t0: number; t1: number };
  label: string;
  onPick: (i: number) => void;
}) {
  const fill = useTransform(time, [range.t0, range.t1], [0, 1]);
  return (
    <button
      type="button"
      className={`${styles.seg} ${index < current ? styles.segDone : ''}`}
      onClick={() => onPick(index)}
      aria-label={`跳到「${label}」`}
      title={label}
    >
      <motion.span className={styles.segFill} style={{ scaleX: fill }} />
    </button>
  );
}

export function AutoPlayDock({ ctrl }: { ctrl: AutoPlay }) {
  const playing = ctrl.mode === 'play' || ctrl.mode === 'glide';
  return (
    <AnimatePresence>
      {ctrl.active ? (
        <motion.div
          className={styles.dock}
          initial={{ opacity: 0, y: 14, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 10, scale: 0.98 }}
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
        >
          <AnimatePresence mode="popLayout" initial={false}>
            {ctrl.mode === 'idle' ? (
              <motion.button
                key="start"
                type="button"
                className={styles.start}
                onClick={ctrl.play}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.22 }}
              >
                <span className={styles.badge}>
                  <IconPlay />
                </span>
                <b>自动播放</b>
                <span className={styles.meta}>整页 · 约 {ctrl.seconds} 秒</span>
              </motion.button>
            ) : (
              <motion.div
                key="bar"
                className={styles.bar}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.22 }}
              >
                <div className={styles.segs} role="group" aria-label="播放进度">
                  {ctrl.chapters.map((c, i) => (
                    <Segment
                      key={c.label}
                      index={i}
                      current={ctrl.chapter}
                      time={ctrl.time}
                      range={c}
                      label={c.label}
                      onPick={ctrl.jumpTo}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  className={styles.toggle}
                  onClick={ctrl.toggle}
                  aria-label={playing ? '暂停' : '继续播放'}
                >
                  {playing ? <IconPause /> : <IconPlay />}
                </button>
                <span className={styles.stepName}>{ctrl.chapters[ctrl.chapter]?.label ?? ''}</span>
                {playing ? null : (
                  <button type="button" className={styles.restart} onClick={ctrl.restart}>
                    从头
                  </button>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
