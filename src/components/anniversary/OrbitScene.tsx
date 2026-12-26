'use client';

import { useEffect, useMemo, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import {
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionStyle,
  type MotionValue,
} from 'framer-motion';
import {
  ANNIVERSARY_SERVICES,
  CATEGORY_COLORS,
  LINES,
  LINE,
  RING_STAGES,
  SNAPSHOTS,
  STEPS,
  STORY,
  STORY_FACTS,
  posterOf,
  type Line,
  type LineId,
  type Snapshot,
  type StepId,
} from '@/data/anniversary';
import { MERGE_DAY, dayOffset, formatDate } from '@/data/anniversaryDates';
import { Callout, PosterFrame } from './PosterFrame';
import ui from './ui.module.css';
import styles from './Orbit.module.css';

/* ============================================================
   几何：横轴是日期，纵轴是四条产品线
   ============================================================ */

const VIEW_W = 880;
const VIEW_H = 420;
const X0 = 40;
const X1 = 770;
/** 四条线汇合的那个点 */
const MX = 852;
const MY = 176;
const AXIS_Y = 330;
const ROW: Record<LineId, number> = { home: 84, nav: 148, search: 212, tool: 276 };

const DAYS = dayOffset(MERGE_DAY);
const DAY_A = dayOffset('2025-08-27');
const DAY_B = dayOffset('2026-01-29');
/** 镜头一开始只看 2025 年 8 月，讲空窗时拉远到能看见整段空白，回归后再拉到合并 */
const AUG_SPAN = 34;
const GAP_SPAN = 215;

const xOf = (day: number, span: number) => X0 + (day / span) * (X1 - X0);
const pctX = (x: number) => `${((x / VIEW_W) * 100).toFixed(3)}%`;
const pctY = (y: number) => `${((y / VIEW_H) * 100).toFixed(3)}%`;

const N = STEPS.length;
/** 第 i 步进行到 k 的那一刻，换算成整段进度的 0~1 */
const at = (i: number, k: number) => (i + k) / N;

const GAP_ROWS: LineId[] = ['home', 'nav', 'search'];
const GOLD = '#fcd34d';

/** 每条线的前半段、后半段、行标签各自在什么时候画 */
type Schedule = { a: [number, number]; b: [number, number]; label: [number, number] };
const SCHEDULE: Record<LineId, Schedule> = {
  home: { a: [at(1, 0.1), at(1, 0.55)], b: [at(3, 0.15), at(3, 0.72)], label: [at(1, 0.04), at(1, 0.12)] },
  search: { a: [at(1, 0.16), at(1, 0.6)], b: [at(3, 0.25), at(3, 0.82)], label: [at(1, 0.1), at(1, 0.18)] },
  nav: { a: [at(1, 0.24), at(1, 0.68)], b: [at(3, 0.2), at(3, 0.77)], label: [at(1, 0.16), at(1, 0.24)] },
  tool: { a: [at(3, 0.45), at(3, 0.95)], b: [at(3, 0.45), at(3, 0.95)], label: [at(3, 0.4), at(3, 0.48)] },
};

/** 2026-06-05 的六个项目按这个顺序冒出来 */
const BURST = STORY_FACTS.burst;

type DotSpec = { s: Snapshot; day: number; y: number; range: [number, number]; f: number };

function dotsFor(line: LineId): DotSpec[] {
  const first = SNAPSHOTS.find((s) => s.line === line);
  if (!first) return [];
  const firstDay = dayOffset(first.date);
  const seen = new Map<string, number>();
  return SNAPSHOTS.filter((s) => s.line === line).map((s) => {
    const k = seen.get(s.date) ?? 0;
    seen.set(s.date, k + 1);
    const day = dayOffset(s.date);
    const burst = BURST.indexOf(s);
    let range: [number, number];
    let f: number;
    if (burst >= 0) {
      // 爆发那天单独等到第五步
      range = [at(4, 0.12 + burst * 0.08), at(4, 0.14 + burst * 0.08)];
      f = 0;
    } else if (line === 'tool' || day > DAY_A) {
      const from = line === 'tool' ? firstDay : DAY_B;
      range = SCHEDULE[line].b;
      f = (day - from) / (DAYS - from);
    } else {
      range = SCHEDULE[line].a;
      f = (day - firstDay) / (DAY_A - firstDay);
    }
    return { s, day, y: ROW[line] - k * 9, range, f };
  });
}

const DOTS = LINES.map((l) => dotsFor(l.id)).flat();

type Part = { from: number; to: number | 'end'; y: number; color: string; range: [number, number]; era: 'a' | 'b' };
const PARTS: Part[] = LINES.flatMap((line) => {
  const firstDay = dayOffset(SNAPSHOTS.find((s) => s.line === line.id)!.date);
  if (line.id === 'tool') {
    return [{ from: firstDay, to: 'end', y: ROW.tool, color: line.color, range: SCHEDULE.tool.a, era: 'b' as const }];
  }
  return [
    { from: firstDay, to: DAY_A, y: ROW[line.id], color: line.color, range: SCHEDULE[line.id].a, era: 'a' as const },
    { from: DAY_B, to: 'end', y: ROW[line.id], color: line.color, range: SCHEDULE[line.id].b, era: 'b' as const },
  ];
});

const MERGE_PATHS = LINES.map((line) => `M ${X1} ${ROW[line.id]} C ${X1 + 36} ${ROW[line.id]} ${MX - 42} ${MY} ${MX} ${MY}`);

const MONTHS = ['2025-08', '2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06'];

export const STEP_TINT: Record<StepId, string> = {
  origin: '#7dd3fc',
  lines: '#38bdf8',
  gap: '#64748b',
  return: '#a78bfa',
  burst: '#fbbf24',
  merge: '#f59e0b',
  ring: '#fcd34d',
};

/* ============================================================
   星轨场景
   ============================================================ */

/**
 * 一条线从第一天走到今天，分七步：画面钉在屏幕上，文字随滚动更替。
 * 所有动画都绑定滚动进度——滚到哪，线就画到哪，镜头就拉到哪，节奏在读的人手里。
 */
export default function OrbitScene({
  sectionRef,
  onTint,
}: {
  sectionRef: RefObject<HTMLElement | null>;
  onTint?: (color: string) => void;
}) {
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ['start start', 'end end'] });
  const p = useSpring(scrollYProgress, { stiffness: 120, damping: 28, mass: 0.45 });
  const [step, setStep] = useState(0);
  // 「减少动效」时用的两个静止进度：轨道画完、圆环长满
  const still = useMotionValue(at(5, 0.92));
  const full = useMotionValue(1);

  useMotionValueEvent(scrollYProgress, 'change', (v) => {
    const i = Math.min(N - 1, Math.floor(v * N));
    setStep((prev) => (prev === i ? prev : i));
  });

  useEffect(() => {
    onTint?.(STEP_TINT[STEPS[step].id]);
  }, [step, onTint]);

  // 「减少动效」：不钉屏幕、不做动画，按顺序平铺七步
  if (reduce) {
    return (
      <section ref={sectionRef} className={`${styles.scene} ${styles.flat}`} aria-label="星轨">
        <div className={styles.flatVisual} aria-hidden="true">
          <Chart p={still} />
        </div>
        <ol className={styles.flatList}>
          {STEPS.map((s) => (
            <li key={s.id} className={styles.flatItem}>
              <p className={ui.kicker}>{s.kicker}</p>
              <h2 className={ui.title}>{s.title}</h2>
              <p className={ui.lead}>{s.lead}</p>
              <StepExtra id={s.id} />
            </li>
          ))}
        </ol>
        <div className={styles.flatRing} aria-hidden="true">
          <RingOverlay p={full} />
        </div>
      </section>
    );
  }

  return (
    <section ref={sectionRef} className={styles.scene} style={{ '--steps': N } as CSSProperties} aria-label="星轨">
      <div className={styles.stage}>
        <div className={styles.text}>
          {STEPS.map((s, i) => (
            <StepText key={s.id} index={i} p={p} kicker={s.kicker} title={s.title} lead={s.lead}>
              <StepExtra id={s.id} />
            </StepText>
          ))}
        </div>
        <div className={styles.visual} aria-hidden="true">
          <Chart p={p} />
          <OriginPoster p={p} />
          <RingOverlay p={p} />
        </div>
      </div>
    </section>
  );
}

/** 每一步的文字叠在同一个位置，轮到谁谁浮现 */
function StepText({
  index,
  p,
  kicker,
  title,
  lead,
  children,
}: {
  index: number;
  p: MotionValue<number>;
  kicker: string;
  title: string;
  lead: string;
  children: ReactNode;
}) {
  const first = index === 0;
  const last = index === N - 1;
  const opacity = useTransform(
    p,
    [first ? 0 : at(index, 0), at(index, 0.08), last ? 0.985 : at(index, 0.92), last ? 1 : at(index + 1, 0)],
    [first ? 1 : 0, 1, 1, last ? 1 : 0],
  );
  const y = useTransform(
    p,
    [first ? 0 : at(index, 0), at(index, 0.08), last ? 1 : at(index, 0.92)],
    [first ? 0 : 16, 0, last ? 0 : -12],
  );
  return (
    <motion.article className={styles.step} style={{ opacity, y }}>
      <p className={ui.kicker}>{kicker}</p>
      <h2 className={ui.title}>{title}</h2>
      <p className={ui.lead}>{lead}</p>
      {children}
    </motion.article>
  );
}

function StepExtra({ id }: { id: StepId }) {
  if (id === 'origin') {
    const first = SNAPSHOTS[0];
    return (
      <p className={styles.facts}>
        <span>{first.files.toLocaleString('zh-CN')} 个条目</span>
        <span>绝大多数是依赖包</span>
      </p>
    );
  }
  if (id === 'lines') {
    return (
      <ul className={styles.legend}>
        {LINES.filter((l) => l.id !== 'tool').map((l) => (
          <LegendItem key={l.id} line={l} />
        ))}
      </ul>
    );
  }
  if (id === 'return') {
    return (
      <ul className={styles.legend}>
        <LegendItem line={LINE.tool} />
      </ul>
    );
  }
  if (id === 'burst') {
    return (
      <ul className={styles.burstInline}>
        {BURST.map((s) => (
          <li key={s.id}>
            <i style={{ background: LINE[s.line].color }} />
            {s.label}
          </li>
        ))}
      </ul>
    );
  }
  if (id === 'merge') {
    return (
      <p className={styles.facts}>
        <span>V4.0</span>
        <span>{formatDate(MERGE_DAY)}</span>
        <span>多站整合到单一域名</span>
      </p>
    );
  }
  return null;
}

function LegendItem({ line }: { line: Line }) {
  return (
    <li style={{ '--c': line.color } as CSSProperties}>
      <i />
      <b>{line.name}</b>
      <span>{line.blurb}</span>
    </li>
  );
}

/* ============================================================
   轨道图
   ============================================================ */

function Chart({ p }: { p: MotionValue<number> }) {
  // 镜头：横轴一共显示多少天
  const span = useTransform(
    p,
    [0, at(2, 0.05), at(2, 0.6), at(3, 0.35), at(3, 0.8)],
    [AUG_SPAN, AUG_SPAN, GAP_SPAN, GAP_SPAN, DAYS],
  );
  // 起点那一步先压暗，给海报让位；最后一步让位给圆环
  const opacity = useTransform(
    p,
    [0, at(0, 0.84), at(1, 0.04), at(1, 0.24), at(6, 0), at(6, 0.22)],
    [0.1, 0.1, 0.1, 1, 1, 0],
  );
  const scale = useTransform(p, [at(6, 0), at(6, 0.35)], [1, 0.93]);
  // 2025 年那段在空窗期变暗，回归后重新亮起；合并时整体退后
  const dim = useTransform(p, [at(2, 0.1), at(2, 0.5), at(3, 0.15), at(3, 0.55)], [1, 0.28, 0.28, 1]);
  const fade = useTransform(p, [at(5, 0.3), at(5, 0.8)], [1, 0.42]);
  const eraA = useTransform([dim, fade], (v: number[]) => v[0] * v[1]);
  const gap = useTransform(p, [at(2, 0.05), at(2, 0.35), at(3, 0.15), at(3, 0.6)], [0, 0.85, 0.85, 0.08]);
  const axis = useTransform(p, [at(1, 0), at(1, 0.2)], [0.35, 1]);

  return (
    <motion.div className={styles.chart} style={{ opacity, scale }}>
      <div className={styles.labels}>
        {LINES.map((line) => (
          <RowLabel key={line.id} line={line} p={p} />
        ))}
      </div>
      <div className={styles.plot}>
        <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className={styles.svg}>
          <motion.g style={{ opacity: axis }}>
            <line x1={X0} y1={AXIS_Y} x2={X1} y2={AXIS_Y} className={styles.axis} />
            {MONTHS.map((ym) => (
              <MonthTickLine key={ym} ym={ym} span={span} />
            ))}
          </motion.g>

          <motion.g style={{ opacity: gap }}>
            {GAP_ROWS.map((id) => (
              <GapDash key={id} y={ROW[id]} color={LINE[id].color} span={span} />
            ))}
            <GapBracket span={span} />
          </motion.g>

          <motion.g style={{ opacity: eraA }}>
            {PARTS.filter((part) => part.era === 'a').map((part) => (
              <Track key={`a-${part.y}`} part={part} p={p} span={span} />
            ))}
            {DOTS.filter((d) => d.range[1] <= at(2, 0)).map((d) => (
              <Dot key={d.s.id} spec={d} p={p} span={span} />
            ))}
          </motion.g>

          <motion.g style={{ opacity: fade }}>
            {PARTS.filter((part) => part.era === 'b').map((part) => (
              <Track key={`b-${part.y}`} part={part} p={p} span={span} />
            ))}
            {DOTS.filter((d) => d.range[1] > at(2, 0)).map((d) => (
              <Dot key={d.s.id} spec={d} p={p} span={span} />
            ))}
          </motion.g>

          <g>
            {MERGE_PATHS.map((d) => (
              <MergeTrack key={d} d={d} p={p} />
            ))}
            <MergeNode p={p} />
          </g>
        </svg>

        {/* 还没走到的那几个月，标签被推到画面右侧很远的地方：这一层负责把它们裁掉 */}
        <div className={styles.overlay}>
          {MONTHS.map((ym) => (
            <MonthTickLabel key={ym} ym={ym} span={span} axis={axis} />
          ))}
          <GapLabel span={span} gap={gap} />
        </div>
        <BurstCard p={p} />
      </div>
    </motion.div>
  );
}

function RowLabel({ line, p }: { line: Line; p: MotionValue<number> }) {
  const [from, to] = SCHEDULE[line.id].label;
  const opacity = useTransform(p, [from, to], [0, 1]);
  return (
    <motion.div className={styles.rowLabel} style={{ top: pctY(ROW[line.id]), opacity, '--c': line.color } as unknown as MotionStyle}>
      <i />
      <b>{line.name}</b>
      <span>{line.tech}</span>
    </motion.div>
  );
}

/** 一截会跟着进度长出来的线：底下一层柔光，上面一条实线。横坐标跟着镜头走 */
function Track({ part, p, span }: { part: Part; p: MotionValue<number>; span: MotionValue<number> }) {
  const len = useTransform(p, part.range, [0, 1]);
  const d = useTransform(span, (s) => {
    const to = part.to === 'end' ? Math.min(DAYS, s) : part.to;
    return `M ${xOf(part.from, s).toFixed(2)} ${part.y} H ${xOf(to, s).toFixed(2)}`;
  });
  return (
    <g>
      <motion.path d={d} stroke={part.color} className={styles.glow} style={{ pathLength: len }} />
      <motion.path d={d} stroke={part.color} className={styles.core} style={{ pathLength: len }} />
    </g>
  );
}

function MergeTrack({ d, p }: { d: string; p: MotionValue<number> }) {
  const len = useTransform(p, [at(5, 0.06), at(5, 0.62)], [0, 1]);
  return (
    <g>
      <motion.path d={d} stroke={GOLD} className={styles.glow} style={{ pathLength: len }} />
      <motion.path d={d} stroke={GOLD} className={styles.core} style={{ pathLength: len }} />
    </g>
  );
}

function Dot({ spec, p, span }: { spec: DotSpec; p: MotionValue<number>; span: MotionValue<number> }) {
  const moment = spec.range[0] + spec.f * (spec.range[1] - spec.range[0]);
  const opacity = useTransform(p, [moment - 0.014, moment], [0, 1]);
  const r = useTransform(p, [moment - 0.014, moment], [0, spec.s.dist ? 5 : 3.8]);
  const cx = useTransform(span, (s) => xOf(spec.day, s));
  return (
    <motion.circle
      cx={cx}
      cy={spec.y}
      r={r}
      fill={LINE[spec.s.line].color}
      stroke={spec.s.dist ? '#050810' : 'none'}
      strokeWidth={1.5}
      style={{ opacity }}
    />
  );
}

/** 空窗期：每条线换成一段虚线，一直延到回归那天 */
function GapDash({ y, color, span }: { y: number; color: string; span: MotionValue<number> }) {
  const x1 = useTransform(span, (s) => xOf(DAY_A, s));
  const x2 = useTransform(span, (s) => xOf(Math.min(DAY_B, s), s));
  return <motion.line x1={x1} x2={x2} y1={y} y2={y} stroke={color} className={styles.dashed} />;
}

function GapBracket({ span }: { span: MotionValue<number> }) {
  const d = useTransform(span, (s) => {
    const a = xOf(DAY_A, s);
    const b = xOf(Math.min(DAY_B, s), s);
    return `M ${a.toFixed(2)} ${ROW.home - 14} V ${ROW.home - 22} H ${b.toFixed(2)} V ${ROW.home - 14}`;
  });
  return <motion.path d={d} className={styles.bracket} />;
}

function GapLabel({ span, gap }: { span: MotionValue<number>; gap: MotionValue<number> }) {
  const left = useTransform(span, (s) => pctX((xOf(DAY_A, s) + xOf(Math.min(DAY_B, s), s)) / 2));
  return (
    <motion.p className={styles.gapLabel} style={{ left, top: pctY(ROW.home - 30), opacity: gap }}>
      {STORY_FACTS.gapDays} 天没有存档
    </motion.p>
  );
}

function MonthTickLine({ ym, span }: { ym: string; span: MotionValue<number> }) {
  const day = dayOffset(`${ym}-01`);
  const x = useTransform(span, (s) => xOf(day, s));
  const opacity = useTransform(span, (s): number => (day <= s ? 1 : 0));
  return <motion.line x1={x} x2={x} y1={AXIS_Y - 4} y2={AXIS_Y + 4} className={styles.axis} style={{ opacity }} />;
}

function MonthTickLabel({
  ym,
  span,
  axis,
}: {
  ym: string;
  span: MotionValue<number>;
  axis: MotionValue<number>;
}) {
  const day = dayOffset(`${ym}-01`);
  const left = useTransform(span, (s) => pctX(xOf(day, s)));
  const shown = useTransform(span, (s): number => (day <= s ? 1 : 0));
  const opacity = useTransform([axis, shown], (v: number[]) => v[0] * v[1]);
  const newYear = ym.endsWith('-01') || ym.endsWith('-08');
  // 第一个刻度正好压在坐标轴起点上，靠左对齐才不会被画面边缘裁掉
  const first = ym === MONTHS[0];
  return (
    <motion.div
      className={`${styles.tick} ${first ? styles.tickFirst : ''}`}
      style={{ left, top: pctY(AXIS_Y + 18), opacity }}
    >
      {ym.slice(5)}
      {newYear ? <b>{ym.slice(0, 4)}</b> : null}
    </motion.div>
  );
}

/** 汇合点：四条线并成一个金色节点 */
function MergeNode({ p }: { p: MotionValue<number> }) {
  const opacity = useTransform(p, [at(5, 0.5), at(5, 0.75)], [0, 1]);
  return (
    <motion.g style={{ opacity }}>
      <circle cx={MX} cy={MY} r="16" fill={GOLD} className={styles.pulse} />
      <circle cx={MX} cy={MY} r="6" fill={GOLD} stroke="#050810" strokeWidth="2" />
    </motion.g>
  );
}

/* ============================================================
   画面上的三样东西：起点海报、爆发卡片、圆环
   ============================================================ */

function OriginPoster({ p }: { p: MotionValue<number> }) {
  const opacity = useTransform(p, [at(0, 0.84), at(1, 0.06)], [1, 0]);
  const scale = useTransform(p, [at(0, 0.84), at(1, 0.1)], [1, 0.94]);
  return (
    <motion.div className={styles.poster} style={{ opacity, scale }}>
      <PosterFrame
        src={posterOf('v8.4')}
        alt="主页 8.4 的定格截图：雪山背景、一句名言、七个入口"
        address="/versions/v8.4"
        tint={STEP_TINT.origin}
        eager
      >
        {STORY.originCallouts.map((c, i) => (
          <Callout
            key={c.title}
            x={c.x}
            y={c.y}
            side="left"
            title={c.title}
            text={c.text}
            delay={0.5 + i * 0.45}
            className={styles.callout}
          />
        ))}
      </PosterFrame>
    </motion.div>
  );
}

function BurstCard({ p }: { p: MotionValue<number> }) {
  const opacity = useTransform(p, [at(4, 0.08), at(4, 0.26), at(5, 0), at(5, 0.2)], [0, 1, 1, 0]);
  return (
    <motion.aside className={styles.burst} style={{ opacity }}>
      <p className={styles.burstDate}>
        {formatDate('2026-06-05')}
        <i>一天六个项目</i>
      </p>
      <ul>
        {BURST.map((s, i) => (
          <BurstTile key={s.id} label={s.label} color={LINE[s.line].color} p={p} i={i} />
        ))}
      </ul>
    </motion.aside>
  );
}

function BurstTile({ label, color, p, i }: { label: string; color: string; p: MotionValue<number>; i: number }) {
  const t0 = at(4, 0.18 + i * 0.07);
  const opacity = useTransform(p, [t0, t0 + 0.03], [0, 1]);
  const x = useTransform(p, [t0, t0 + 0.03], [14, 0]);
  return (
    <motion.li style={{ opacity, x }}>
      <i style={{ background: color }} />
      {label}
    </motion.li>
  );
}

/** 合并之后的门户：圆环长出来，节点按首页的分类着色，一个一个亮起。画的是纪念日那天的 23 个 */
function RingOverlay({ p }: { p: MotionValue<number> }) {
  // 纪念日之后新加的入口不在这份清单里：这一页讲的是那一天，和 RING_STAGES 的「23 个」对得上
  const services = ANNIVERSARY_SERVICES;
  const opacity = useTransform(p, [at(6, 0.08), at(6, 0.3)], [0, 1]);
  const scale = useTransform(p, [at(6, 0.08), at(6, 0.42)], [0.9, 1]);
  const ringLen = useTransform(p, [at(6, 0.12), at(6, 0.5)], [0, 1]);
  const count = useTransform(p, [at(6, 0.42), at(6, 0.92)], [0, services.length]);
  const [n, setN] = useState(() => Math.round(count.get()));
  useMotionValueEvent(count, 'change', (v) => setN(Math.round(v)));
  const stage = n >= services.length ? RING_STAGES.length - 1 : n > RING_STAGES[0].count ? 1 : 0;
  const C = 200;
  const R = 168;

  return (
    <motion.div className={styles.ring} style={{ opacity, scale }}>
      <svg viewBox="0 0 400 400" className={styles.ringSvg}>
        <circle cx={C} cy={C} r={R} className={styles.ringBase} />
        <circle cx={C} cy={C} r={R - 24} className={styles.ringInner} />
        <motion.circle
          cx={C}
          cy={C}
          r={R}
          className={styles.ringLine}
          style={{ pathLength: ringLen }}
          transform={`rotate(-90 ${C} ${C})`}
        />
        {services.map((s, i) => (
          <RingNode key={s.id} i={i} total={services.length} color={CATEGORY_COLORS[s.color] ?? '#9abafa'} p={p} c={C} r={R} />
        ))}
      </svg>
      <div className={styles.ringHud}>
        <strong className={styles.ringCount}>{n}</strong>
        <span className={styles.ringUnit}>个入口</span>
      </div>
      <div className={styles.ringStage}>
        <b>{RING_STAGES[stage].version}</b>
        <span>{formatDate(RING_STAGES[stage].date)}</span>
        <em>{RING_STAGES[stage].text}</em>
      </div>
    </motion.div>
  );
}

function RingNode({
  i,
  total,
  color,
  p,
  c,
  r,
}: {
  i: number;
  total: number;
  color: string;
  p: MotionValue<number>;
  c: number;
  r: number;
}) {
  const a = ((-90 + (i * 360) / total) * Math.PI) / 180;
  // 三角函数在不同引擎里最后一位小数可能不同，固定保留两位，避免水合不一致
  const x = (c + r * Math.cos(a)).toFixed(2);
  const y = (c + r * Math.sin(a)).toFixed(2);
  const t0 = at(6, 0.42 + (0.5 * i) / total);
  const opacity = useTransform(p, [t0, t0 + 0.012], [0, 1]);
  return <motion.circle cx={x} cy={y} r="4.4" fill={color} className={styles.ringNode} style={{ opacity }} />;
}
