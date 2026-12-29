'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  Check,
  Compass,
  Headset,
  MousePointer2,
  Sparkles,
  Trophy,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react';
import { servicesFor, type ServiceItem } from '@/data/services';
import { resolveService } from '@/lib/serviceNav';
import { isSunset, sunsetDateLabel } from '@/lib/sunset';
import { ServiceIcon } from './shared';
import styles from './NewUserGuide.module.css';

export const NEW_USER_GUIDE_KEY = 'lyjy_new_user_guide_seen_v1';

type GuideStep = {
  id: string;
  category: string;
  eyebrow: string;
  title: string;
  summary: string;
  description: string;
  objective: string;
  target: string;
  status: string;
  entry: string;
  badges: string[];
  note?: string;
  icon?: LucideIcon;
  serviceIcon?: string;
};

const serviceBadges = (service: ServiceItem) => service.badge ? (Array.isArray(service.badge) ? service.badge : [service.badge]) : [];

const serviceStatus = (service: ServiceItem) => {
  if (service.unavailable) return '已下线';
  if (service.soon) return '筹备中';
  if (service.external) return '外部网站';
  if (service.pro) return isSunset(service) ? 'Pro 版可用' : '可访问';
  return '可访问';
};

const serviceNote = (service: ServiceItem) => {
  if (service.alert) return service.alert;
  if (service.oldNote) return service.oldNote;
  if (isSunset(service)) return `原版已于${sunsetDateLabel(service.sunset)}关停，请使用${service.pro?.label ?? '新版'}。`;
  return undefined;
};

const SERVICE_STEPS: GuideStep[] = servicesFor().flat.map((service, index) => ({
  id: service.id,
  category: service.categoryName ?? '未分类',
  eyebrow: `项目 ${String(index + 1).padStart(2, '0')} · ${service.categoryName ?? '未分类'}`,
  title: service.name,
  summary: service.desc,
  description: service.details?.join('\n') ?? '',
  objective: service.soon || service.unavailable ? '点击了解这个项目' : `点击发光的「${service.shortName ?? service.name}」入口`,
  target: `[data-guide-target="${service.id}"]`,
  status: serviceStatus(service),
  entry: service.pro?.label ?? resolveService(service).label,
  badges: serviceBadges(service),
  note: serviceNote(service),
  serviceIcon: service.icon,
}));

const STEPS: GuideStep[] = [
  ...SERVICE_STEPS,
  {
    id: 'auth',
    category: '全站功能',
    eyebrow: '全站功能 · 账号',
    title: '登录与个人中心',
    summary: '全站统一账号，登录后可同步支持云端数据的功能并查看会员权益。',
    description: '使用邮箱登录或注册，忘记密码可以通过邮件找回。作业、会员等需要账号的功能共用同一份登录状态；登录后点击头像即可进入个人主页。',
    objective: '点击发光的登录入口',
    target: '[data-guide-target="auth"]',
    status: '全站通用',
    entry: '登录 / 个人主页',
    badges: ['统一账号'],
    icon: UserRound,
  },
  {
    id: 'help',
    category: '全站功能',
    eyebrow: '全站功能 · 帮助',
    title: '智能客服与留言反馈',
    summary: '常见问题可以问智能客服，需要人工处理时也能直接留言给站长。',
    description: '客服页按问题类型划分了不同专员，可以直接描述问题。客服页和首页都提供留言反馈入口，留下联系方式后方便站长回复。',
    objective: '点击发光的客服入口',
    target: '[data-guide-target="help"]',
    status: '在线服务',
    entry: '智能客服 / 留言反馈',
    badges: ['人工反馈'],
    icon: Headset,
  },
];

type Rect = { x: number; y: number; w: number; h: number };
const PAD = 8;
const GAP = 18;
const CARD_W = 396;
const MARGIN = 12;

export default function NewUserGuide({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [stepIndex, setStepIndex] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [celebrating, setCelebrating] = useState(false);
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [visited, setVisited] = useState<Set<number>>(() => new Set());
  const [rect, setRect] = useState<Rect | null>(null);
  const [cardSize, setCardSize] = useState({ w: CARD_W, h: 220 });
  const dialogRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const advanceTimerRef = useRef<number | null>(null);
  const visitedRef = useRef<Set<number>>(new Set());
  const step = STEPS[stepIndex];

  const close = useCallback(() => {
    if (advanceTimerRef.current !== null) window.clearTimeout(advanceTimerRef.current);
    try { localStorage.setItem(NEW_USER_GUIDE_KEY, '1'); } catch { /* 隐私模式下忽略 */ }
    onOpenChange(false);
  }, [onOpenChange]);

  const resetProgress = useCallback(() => {
    if (advanceTimerRef.current !== null) window.clearTimeout(advanceTimerRef.current);
    visitedRef.current = new Set();
    setVisited(new Set());
    setStepIndex(0);
    setCompleted(false);
    setCelebrating(false);
    setDirectoryOpen(false);
    setRect(null);
  }, []);

  const completeStep = useCallback(() => {
    if (celebrating || completed) return;
    const nextVisited = new Set(visitedRef.current);
    nextVisited.add(stepIndex);
    visitedRef.current = nextVisited;
    setVisited(nextVisited);
    setCelebrating(true);
    advanceTimerRef.current = window.setTimeout(() => {
      if (nextVisited.size === STEPS.length) {
        setCompleted(true);
      } else {
        const next = STEPS.findIndex((_, index) => index > stepIndex && !nextVisited.has(index));
        const fallback = STEPS.findIndex((_, index) => !nextVisited.has(index));
        setStepIndex(next >= 0 ? next : fallback);
      }
      setCelebrating(false);
    }, 720);
  }, [celebrating, completed, stepIndex]);

  const goToStep = useCallback((index: number) => {
    if (advanceTimerRef.current !== null) window.clearTimeout(advanceTimerRef.current);
    setCelebrating(false);
    setDirectoryOpen(false);
    setStepIndex(index);
  }, []);

  useEffect(() => {
    if (!open) return;
    resetProgress();
  }, [open, resetProgress]);

  useEffect(() => () => {
    if (advanceTimerRef.current !== null) window.clearTimeout(advanceTimerRef.current);
  }, []);

  useLayoutEffect(() => {
    if (!open || completed) return;
    let cancelled = false;
    let timer = 0;
    const measure = () => {
      if (cancelled) return;
      const element = [...document.querySelectorAll(step.target)].find((item) => {
        const box = item.getBoundingClientRect();
        const style = window.getComputedStyle(item);
        return box.width > 0 && box.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
      });
      if (!element) {
        setRect(null);
        return;
      }
      const box = element.getBoundingClientRect();
      setRect({ x: box.left, y: box.top, w: box.width, h: box.height });
    };
    measure();
    const frame = window.requestAnimationFrame(measure);
    const onChange = () => measure();
    window.addEventListener('resize', onChange);
    window.addEventListener('scroll', onChange, true);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      window.removeEventListener('resize', onChange);
      window.removeEventListener('scroll', onChange, true);
    };
  }, [open, completed, step]);

  useLayoutEffect(() => {
    if (!open || completed || !cardRef.current) return;
    const width = cardRef.current.offsetWidth;
    const height = cardRef.current.offsetHeight;
    if (width && height && (Math.abs(width - cardSize.w) > 2 || Math.abs(height - cardSize.h) > 2)) {
      setCardSize({ w: width, h: height });
    }
  }, [open, completed, stepIndex, celebrating, cardSize.w, cardSize.h]);

  useEffect(() => {
    if (!open || completed) return;
    const onClick = (event: MouseEvent) => {
      const element = event.target instanceof Element ? event.target.closest(step.target) : null;
      if (!element) return;
      event.preventDefault();
      event.stopPropagation();
      completeStep();
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [open, completed, step, completeStep]);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.dataset.newUserGuideOpen = 'true';
    dialogRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (directoryOpen) setDirectoryOpen(false);
        else close();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      delete document.documentElement.dataset.newUserGuideOpen;
      window.removeEventListener('keydown', onKeyDown);
      previousFocus?.focus();
    };
  }, [open, close, directoryOpen]);

  if (!open || typeof document === 'undefined') return null;

  if (completed) {
    return createPortal(
      <div className={styles.overlay} role="dialog" aria-modal="true" aria-labelledby="new-user-guide-title">
        <div className={styles.confetti} aria-hidden="true">
          {Array.from({ length: 14 }, (_, index) => <i key={index} style={{ '--i': index } as CSSProperties} />)}
        </div>
        <div className={styles.completionCard} ref={dialogRef} tabIndex={-1}>
          <div className={styles.trophy}><Trophy size={42} aria-hidden="true" /></div>
          <p className={styles.completionEyebrow}>ALL TASKS COMPLETE</p>
          <h2 id="new-user-guide-title">新手任务完成！</h2>
          <p className={styles.completionText}>你已经学会找服务、登录账号和联系客服。现在可以自由使用 LYJY 了。</p>
          <div className={styles.rewards}>
            <span><Check size={15} />4 / 4 任务完成</span>
            <span><Sparkles size={15} />新手徽章已解锁</span>
          </div>
          <button type="button" className={styles.startButton} onClick={close}>开始使用 <Sparkles size={17} /></button>
          <button type="button" className={styles.replayButton} onClick={() => { setCompleted(false); setStepIndex(0); }}>再玩一次</button>
        </div>
      </div>,
      document.body,
    );
  }

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const fallback = { x: vw / 2 - 60, y: vh / 2 - 30, w: 120, h: 60 };
  const box = rect ?? fallback;
  const highlight = { left: box.x - PAD, top: box.y - PAD, width: box.w + PAD * 2, height: box.h + PAD * 2 };
  const spaceBelow = vh - (highlight.top + highlight.height);
  const spaceAbove = highlight.top;
  const spaceRight = vw - (highlight.left + highlight.width);
  const spaceLeft = highlight.left;
  let placement: 'top' | 'bottom' | 'left' | 'right' = 'bottom';
  if (spaceBelow >= cardSize.h + GAP) placement = 'bottom';
  else if (spaceAbove >= cardSize.h + GAP) placement = 'top';
  else if (spaceRight >= cardSize.w + GAP) placement = 'right';
  else if (spaceLeft >= cardSize.w + GAP) placement = 'left';

  let cardLeft = highlight.left + highlight.width / 2 - cardSize.w / 2;
  let cardTop = highlight.top + highlight.height + GAP;
  if (placement === 'top') cardTop = highlight.top - GAP - cardSize.h;
  else if (placement === 'left') {
    cardLeft = highlight.left - GAP - cardSize.w;
    cardTop = highlight.top + highlight.height / 2 - cardSize.h / 2;
  } else if (placement === 'right') {
    cardLeft = highlight.left + highlight.width + GAP;
    cardTop = highlight.top + highlight.height / 2 - cardSize.h / 2;
  }
  cardLeft = Math.min(Math.max(MARGIN, cardLeft), Math.max(MARGIN, vw - cardSize.w - MARGIN));
  cardTop = Math.min(Math.max(MARGIN, cardTop), Math.max(MARGIN, vh - cardSize.h - MARGIN));

  const cardCenter = { x: cardLeft + cardSize.w / 2, y: cardTop + cardSize.h / 2 };
  const targetCenter = { x: highlight.left + highlight.width / 2, y: highlight.top + highlight.height / 2 };
  const lineFrom = { ...cardCenter };
  const lineTo = { ...targetCenter };
  if (placement === 'bottom') lineFrom.y = cardTop;
  else if (placement === 'top') lineFrom.y = cardTop + cardSize.h;
  else if (placement === 'left') lineFrom.x = cardLeft + cardSize.w;
  else lineFrom.x = cardLeft;
  if (placement === 'bottom') lineTo.y = highlight.top;
  else if (placement === 'top') lineTo.y = highlight.top + highlight.height;
  else if (placement === 'left') lineTo.x = highlight.left + highlight.width;
  else lineTo.x = highlight.left;

  const StepIcon = step.icon;
  const masks = rect ? [
    { left: 0, top: 0, width: vw, height: Math.max(0, highlight.top) },
    { left: 0, top: highlight.top + highlight.height, width: vw, height: Math.max(0, vh - highlight.top - highlight.height) },
    { left: 0, top: highlight.top, width: Math.max(0, highlight.left), height: highlight.height },
    { left: highlight.left + highlight.width, top: highlight.top, width: Math.max(0, vw - highlight.left - highlight.width), height: highlight.height },
  ] : [{ left: 0, top: 0, width: vw, height: vh }];

  return createPortal(
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-labelledby="new-user-guide-title" ref={dialogRef} tabIndex={-1}>
      {masks.map((mask, index) => <div key={index} className={styles.mask} style={mask} />)}
      <div className={styles.spotlight} data-celebrating={celebrating} style={highlight} />
      <svg className={styles.lines} aria-hidden="true">
        <line x1={lineFrom.x} y1={lineFrom.y} x2={lineTo.x} y2={lineTo.y} />
        <circle cx={lineTo.x} cy={lineTo.y} r="5" />
      </svg>

      <header className={styles.hud}>
        <span className={styles.hudLogo}><Compass size={16} aria-hidden="true" /></span>
        <span className={styles.hudCopy}><b>新手任务</b><small>STEP {stepIndex + 1} / {STEPS.length}</small></span>
        <span className={styles.hudProgress} aria-hidden="true">
          {STEPS.map((item, index) => <i key={item.eyebrow} data-done={index < stepIndex} data-active={index === stepIndex} />)}
        </span>
        <button type="button" className={styles.hudSkip} onClick={close}>跳过 <X size={13} /></button>
      </header>

      <div className={styles.card} ref={cardRef} data-placement={placement} style={{ left: cardLeft, top: cardTop, width: cardSize.w }}>
        <div className={styles.cardTop}>
          <span className={styles.taskTag}>{step.eyebrow}</span>
          <span className={styles.exp}>+10 EXP</span>
        </div>
        <div className={styles.cardBody}>
          <span className={styles.taskIcon} data-celebrating={celebrating}>
            {celebrating ? <Check size={25} /> : StepIcon ? <StepIcon size={25} /> : <ServiceIcon icon={step.serviceIcon ?? 'fa-compass'} size={25} />}
          </span>
          <div>
            <h2 id="new-user-guide-title">{celebrating ? '任务完成！' : step.title}</h2>
            <p>{celebrating ? '做得好，正在进入下一个任务…' : step.description}</p>
          </div>
        </div>
        <div className={styles.objective} aria-live="polite">
          <MousePointer2 size={16} aria-hidden="true" />
          <span>{celebrating ? '点击正确，任务完成' : step.objective}</span>
        </div>
        {!rect ? <button type="button" className={styles.fallbackButton} onClick={completeStep}>找不到入口？继续下一步</button> : null}
      </div>
    </div>,
    document.body,
  );
}
