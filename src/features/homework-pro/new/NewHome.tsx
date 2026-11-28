'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { MotionConfig } from 'framer-motion';
import { usePro } from '../hooks/ProContext';
import { SkinProvider, useSkin } from '../skins/skin';
import { useTour } from '../hooks/useTour';
import { useNotifications } from '../hooks/useNotifications';
import { completionTrend, summary, dailyLoad, type TrendPoint } from '../core/stats';
import { todayKey } from '../core/date';

// 复用老版本的全部功能组件——一行不改，只换皮肤与布局壳
import { TopBar, MainNav, ViewHeading, ToolDock, ContentRouter, Footer } from '../ui/layouts/parts';
import { AIAskDock } from '../ui/features/AIAsk';
import { QuickAddBar } from '../ui/task/QuickAddBar';
import { TaskDetail } from '../ui/task/TaskDetail';
import { SelectionBar } from '../ui/task/SelectionBar';
import { AIGraderDialog } from '../ui/dialogs/AIGraderDialog';
import { ProfileDialog } from '../ui/dialogs/ProfileDialog';
import { QuotaDialog } from '../ui/dialogs/QuotaDialog';
import { ReleaseDialog } from '../ui/dialogs/ReleaseDialog';
import { IntroDialogs } from '../ui/dialogs/IntroDialogs';
import { BasicDialogs } from '../ui/dialogs/BasicDialogs';
import { TourOverlay } from '../ui/dialogs/TourOverlay';
import { SmartCapture } from '../ui/features/SmartCapture';
import { FocusTimer } from '../ui/features/FocusTimer';
import { FloatingActions } from '../ui/layout/FloatingActions';
import { GradeGate } from '../ui/features/GradeGate';
import { IntroSplash } from '../ui/layout/IntroSplash';
import { ProMobileNotice } from '../ui/layout/ProMobileNotice';
import DotNumber from './DotNumber';

type Range = 'today' | 'week' | 'month';
const RANGES: { id: Range; label: string; days: number }[] = [
  { id: 'today', label: '今天', days: 1 },
  { id: 'week', label: '本周', days: 7 },
  { id: 'month', label: '近 30 天', days: 30 },
];

/** 极简折线：只画完成数，细线 + 圆点刻度，不用图表库 */
function TrendLine({ data }: { data: TrendPoint[] }) {
  if (!data.length) return <div className="np-chart" style={{ display: 'grid', placeItems: 'center', color: 'var(--muted-foreground)' }}>暂无数据</div>;
  const W = 560, H = 132, PAD = 8;
  const max = Math.max(1, ...data.map((d) => d.completed));
  const pts = data.map((d, i) => ({
    x: PAD + (i / Math.max(1, data.length - 1)) * (W - PAD * 2),
    y: H - PAD - (d.completed / max) * (H - PAD * 2),
    d,
  }));
  const line = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const len = Math.ceil(Math.hypot(W, H) * 1.2);
  const last = pts[pts.length - 1];
  return (
    <div className="np-chart">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="完成趋势折线图">
        <defs>
          <linearGradient id="np-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--primary)" stopOpacity=".26" />
            <stop offset="1" stopColor="var(--primary)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={PAD} x2={W - PAD} y1={H - PAD - f * (H - PAD * 2)} y2={H - PAD - f * (H - PAD * 2)}
            stroke="var(--hw-rule)" strokeWidth="1" strokeDasharray="3 5" />
        ))}
        <polygon className="np-chart-area" points={`${PAD},${H - PAD} ${line} ${W - PAD},${H - PAD}`} />
        <polyline className="np-chart-line" style={{ '--np-len': len } as React.CSSProperties} points={line} />
        {pts.map((p, i) => (
          <circle key={p.d.day} className="np-chart-dot" cx={p.x} cy={p.y} r={i === pts.length - 1 ? 4 : 2}
            style={{ opacity: i === pts.length - 1 ? 1 : 0.55 }} />
        ))}
        <text className="np-chart-tick" x={PAD} y={H - 1}>{pts[0].d.day.slice(5)}</text>
        {pts.length > 1 ? <text className="np-chart-tick" x={W - PAD} y={H - 1} textAnchor="end">{last.d.day.slice(5)}</text> : null}
      </svg>
    </div>
  );
}

/** 新版顶部：大字号 + 时间轴联动 + 点阵数字（弥散渐变关键卡） */
function NewDashboard() {
  const { tasks } = usePro();
  const [range, setRange] = useState<Range>('week');
  const days = RANGES.find((r) => r.id === range)!.days;
  const trend = useMemo(() => completionTrend(tasks, days), [tasks, days]);
  const done = useMemo(() => trend.reduce((n, p) => n + p.completed, 0), [trend]);
  const created = useMemo(() => trend.reduce((n, p) => n + p.created, 0), [trend]);
  const rate = Math.round((done / Math.max(1, done + created)) * 100);

  return (
    <>
      <div className="np-hero">
        <p className="np-kicker">Homework Pro · 新版</p>
        <h1>做得怎么样，<br />看一眼就知道。</h1>
        <p>少一点方块，多一点数据本身。点下方时间刻度，数字与走势一起变。</p>
      </div>
      <nav className="np-timeline" aria-label="选择时间范围">
        {RANGES.map((r) => (
          <button key={r.id} type="button" className={`np-tick${range === r.id ? ' on' : ''}`}
            aria-pressed={range === r.id} onClick={() => setRange(r.id)}>
            <span className="np-tick-dot" aria-hidden="true" />
            {r.label}
          </button>
        ))}
      </nav>
      <div className="np-bento">
        <section className="hw-panel np-card np-keycard" style={{ padding: '22px 24px' }}>
          <p className="np-card-label">Completed · {RANGES.find((r) => r.id === range)!.label}</p>
          <h2>这段时间完成了多少</h2>
          <p className="np-card-sub">每一个亮点，都是一件真正做完的事。</p>
          <DotNumber value={done} digits={2} unit="项" />
          <TrendLine data={trend} />
        </section>
        <section className="hw-panel np-card" style={{ padding: '22px 24px' }}>
          <p className="np-card-label">Completion rate</p>
          <h2>完成率</h2>
          <p className="np-card-sub">同一段时间里，完成与新增的比例。</p>
          <DotNumber value={rate} digits={2} unit="%" />
          <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--hw-rule)' }}>
            <p className="np-card-label">同期新增</p>
            <p className="np-mini-value" style={{ fontSize: 20 }}>{created} <span style={{ fontSize: 12, color: 'var(--muted-foreground)', fontWeight: 400 }}>项</span></p>
            <p className="np-card-sub" style={{ marginTop: 4 }}>完成 {done} / 新增 {created}</p>
          </div>
        </section>
      </div>
    </>
  );
}

function MiniStats() {
  const { tasks, settings } = usePro();
  const stats = useMemo(() => summary(tasks), [tasks]);
  const load = useMemo(() => dailyLoad(tasks, todayKey(), settings.dailyLimitMin), [tasks, settings.dailyLimitMin]);
  const items = [
    ['待完成', stats.active, `全部 ${stats.total} 项`, false],
    ['今日到期', stats.dueToday, '今天该收尾的', stats.dueToday > 0],
    ['已逾期', stats.overdue, '先处理这几件', stats.overdue > 0],
    ['连续打卡', stats.streak, `今日负担 ${load.minutes} 分`, false],
  ] as const;
  return (
    <div className="np-foot">
      {items.map(([label, value, note, warn]) => (
        <div className="np-mini" key={label}>
          <p className="np-mini-label">{label}</p>
          <p className={`np-mini-value${warn ? ' warn' : ''}`}>{value}</p>
          <p className="np-mini-note">{note}</p>
        </div>
      ))}
    </div>
  );
}

export default function NewHome() {
  return (
    <ForcedSkinShell>
      <NewHomeInner />
    </ForcedSkinShell>
  );
}

function ForcedSkinShell({ children }: { children: React.ReactNode }) {
  const { user } = usePro();
  return <SkinProvider uid={user?.id ?? 'guest'} forcedSkin="diffuse">{children}</SkinProvider>;
}

function NewHomeInner() {
  const pro = usePro();
  const { motion: motionEnabled } = useSkin();
  const uid = pro.user?.id ?? 'guest';
  const searchRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const tour = useTour(uid);

  useNotifications(pro.tasks, uid, pro.settings);
  const tourVisible = (tour.open && Boolean(pro.user?.token)) || pro.dialog === 'tour';

  return (
    <MotionConfig reducedMotion="user">
      <IntroSplash />
      <ProMobileNotice />
      <div className="relative z-[1]">
        <div className="mx-auto max-w-[1280px] px-4 lg:px-8">
          <div className="np-newbar">
            <Link href="/homework/pro" className="np-back">← 回到旧版 Pro</Link>
            <span className="np-newbar-tag">new · preview</span>
          </div>
          <TopBar searchRef={searchRef} minimal />
          <div className="pb-10 pt-2">
            <NewDashboard />
            <MiniStats />
            <div style={{ marginTop: 34 }}>
              <MainNav />
              <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.75fr)_minmax(260px,1fr)]">
                <aside className="order-1 min-w-0 space-y-4 lg:order-2">
                  <div className="hidden lg:block"><ToolDock /></div>
                  <AIAskDock />
                </aside>
                <div className="order-2 min-w-0 lg:order-1">
                  <ViewHeading />
                  <QuickAddBar inputRef={inputRef} />
                  <ContentRouter />
                </div>
              </div>
              <Footer />
            </div>
          </div>
        </div>

        {/* 与旧版完全一致的功能浮层与弹窗 */}
        <SelectionBar />
        <FocusTimer />
        <FloatingActions />
        <TaskDetail />
        <SmartCapture />
        <AIGraderDialog />
        <ProfileDialog />
        <QuotaDialog />
        <ReleaseDialog />
        <IntroDialogs />
        <BasicDialogs />
        <GradeGate />
        <TourOverlay open={tourVisible}
          onFinish={(completed) => { tour.finish(completed); pro.closeDialog(); }} />
      </div>
    </MotionConfig>
  );
}
