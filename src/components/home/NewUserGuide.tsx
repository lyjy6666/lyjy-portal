'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  ArrowRight,
  ChevronLeft,
  Coffee,
  Compass,
  GraduationCap,
  Headset,
  History,
  Music,
  Play,
  Search,
  Sparkles,
  UserRound,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react';
import styles from './NewUserGuide.module.css';

export const NEW_USER_GUIDE_KEY = 'lyjy_new_user_guide_seen_v1';

type GuideStep = {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  tip?: string;
  target?: string;
  focusTarget?: string;
  icon: LucideIcon;
  final?: boolean;
};

const STEPS: GuideStep[] = [
  {
    id: 'home',
    eyebrow: '01 · 首页',
    title: '这个是首页',
    description: '鼠标悬停后即可查看详情，找到想用的服务后点击就能进入。',
    tip: '把鼠标移到首页图标上，再点击出现的「查看详情」继续。',
    target: '[data-guide-target="home"]',
    focusTarget: '[data-guide-target="detail"]',
    icon: Compass,
  },
  {
    id: 'search',
    eyebrow: '02 · 搜索',
    title: '这个是搜索页',
    description: '聚合 23 个搜索引擎，随时切换，也可以直接输入网址。',
    tip: '把鼠标停在搜索图标上 3 秒，自动进入下一步。',
    target: '[data-guide-target="search"]',
    icon: Search,
  },
  {
    id: 'toolbox',
    eyebrow: '03 · 格式转换',
    title: '这个是格式转换工具箱',
    description: '图片、文档、音视频等格式都能在浏览器本地转换，文件不会上传服务器。',
    tip: '把鼠标停在工具箱图标上 3 秒，自动进入下一步。',
    target: '[data-guide-target="toolbox"]',
    icon: Wrench,
  },
  {
    id: 'homework',
    eyebrow: '04 · 作业管理',
    title: '这个是作业管理系统',
    description: '记作业、智能排期、AI 批改都在这里；它有多个版本，点击查看详情可去其他版本。',
    tip: '把鼠标停在作业管理图标上 3 秒自动继续；之后点「查看详情」可切换版本。',
    target: '[data-guide-target="homework"]',
    icon: GraduationCap,
  },
  {
    id: 'break',
    eyebrow: '05 · 中场休息',
    title: '中场休息',
    description: '快结束啦，接下来介绍一些其他内容。',
    icon: Coffee,
  },
  {
    id: 'auth',
    eyebrow: '06 · 登录',
    title: '这个是登录按钮',
    description: '登录后可以同步作业、收藏等云端数据，也能查看会员权益，全站账号通用。',
    tip: '把鼠标停在登录按钮上 3 秒自动继续；登录一次，全站通用。',
    target: '[data-guide-target="auth"]',
    icon: UserRound,
  },
  {
    id: 'help',
    eyebrow: '07 · 客服',
    title: '这个是客服',
    description: '客服全面升级，按问题类型选择专员，询问更方便；也可以留言反馈。',
    tip: '把鼠标停在客服图标上 3 秒自动继续。',
    target: '[data-guide-target="help"]',
    icon: Headset,
  },
  {
    id: 'updates',
    eyebrow: '08 · 更新记录',
    title: '这个是更新记录',
    description: '站主正在疯狂更新，可以多来看看有啥新功能。',
    tip: '把鼠标停在更新记录上 3 秒自动继续。',
    target: '[data-guide-target="updates"]',
    icon: History,
  },
  {
    id: 'final',
    eyebrow: '09 · 最后',
    title: '不知道从哪开始？',
    description: '那就先来看看免费影视或听歌吧。',
    tip: '点击下面任一入口就能开始。',
    icon: Sparkles,
    final: true,
  },
];

type Rect = { x: number; y: number; w: number; h: number };
const PAD = 8;
const GAP = 18;
const CARD_W = 390;
const MARGIN = 12;

function findVisibleElement(selector: string) {
  return [...document.querySelectorAll(selector)].find((item) => {
    const box = item.getBoundingClientRect();
    const style = window.getComputedStyle(item);
    return box.width > 0 && box.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
  });
}

export default function NewUserGuide({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [started, setStarted] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [paused, setPaused] = useState(false);
  const [detailPending, setDetailPending] = useState(false);
  const [cardSize, setCardSize] = useState({ w: CARD_W, h: 210 });
  const dialogRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const rectRef = useRef<Rect | null>(null);
  const holdBarRef = useRef<HTMLDivElement>(null);
  const holdFillRef = useRef<HTMLElement>(null);
  const holdTextRef = useRef<HTMLSpanElement>(null);
  const step = STEPS[stepIndex];
  const isFinal = Boolean(step.final);
  const centered = !step.target;
  const ringLayout = typeof document !== 'undefined' && Boolean(document.querySelector('.portal-ring-page'));
  const holdEnabled = started && !paused && !centered && !isFinal && step.id !== 'home' && Boolean(step.target);

  const close = useCallback(() => {
    try { localStorage.setItem(NEW_USER_GUIDE_KEY, '1'); } catch { /* 隐私模式下忽略 */ }
    onOpenChange(false);
  }, [onOpenChange]);

  useEffect(() => {
    if (!open) return;
    setStarted(false);
    setStepIndex(0);
    setRect(null);
    rectRef.current = null;
    setPaused(false);
    setDetailPending(false);
  }, [open]);

  useLayoutEffect(() => {
    if (!open || !started || !step.target) return;
    let cancelled = false;
    const measure = () => {
      if (cancelled) return;
      const element = (step.focusTarget ? findVisibleElement(step.focusTarget) : undefined)
        ?? findVisibleElement(step.target!);
      if (!element) {
        if (rectRef.current !== null) {
          rectRef.current = null;
          setRect(null);
        }
        return;
      }
      const box = element.getBoundingClientRect();
      const next = { x: box.left, y: box.top, w: box.width, h: box.height };
      const previous = rectRef.current;
      if (previous && Math.abs(previous.x - next.x) < 0.5 && Math.abs(previous.y - next.y) < 0.5 && Math.abs(previous.w - next.w) < 0.5 && Math.abs(previous.h - next.h) < 0.5) return;
      rectRef.current = next;
      setRect(next);
    };
    measure();
    const frame = window.requestAnimationFrame(measure);
    const onChange = () => measure();
    window.addEventListener('resize', onChange);
    window.addEventListener('scroll', onChange, true);
    const observer = step.focusTarget ? new MutationObserver(measure) : null;
    if (observer) {
      const focusRoot = document.querySelector('.portal-center-panel') ?? document.body;
      observer.observe(focusRoot, { childList: true, subtree: true });
      document.addEventListener('pointerover', onChange, true);
    }
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', onChange);
      window.removeEventListener('scroll', onChange, true);
      observer?.disconnect();
      if (observer) document.removeEventListener('pointerover', onChange, true);
    };
  }, [open, started, step]);

  useEffect(() => {
    if (!open || !started || paused || step.id !== 'home' || !ringLayout) return;
    const onClick = (event: MouseEvent) => {
      const element = event.target instanceof Element ? event.target.closest('[data-guide-target="detail"]') : null;
      if (!element) return;
      // 不拦截这次点击：让详情抽屉真正打开，引导暂时隐藏，等用户关掉抽屉后再继续。
      setPaused(true);
      setDetailPending(true);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [open, started, paused, step.id, ringLayout]);

  useEffect(() => {
    if (!detailPending) return;
    let seenOpen = false;
    const check = () => {
      const sheet = document.querySelector('[data-slot="sheet-content"][data-state="open"]');
      if (sheet) {
        seenOpen = true;
        return;
      }
      if (seenOpen) {
        setDetailPending(false);
        setPaused(false);
        setStepIndex((index) => Math.min(index + 1, STEPS.length - 1));
      }
    };
    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-state'] });
    const timer = window.setInterval(check, 300);
    return () => {
      observer.disconnect();
      window.clearInterval(timer);
    };
  }, [detailPending]);

  useEffect(() => {
    if (!open || !holdEnabled || !step.target) return;
    const element = findVisibleElement(step.target);
    if (!element) return;
    const bar = holdBarRef.current;
    const fill = holdFillRef.current;
    const label = holdTextRef.current;
    let frame = 0;
    let active = false;
    let startedAt = 0;
    const resetView = () => {
      if (bar) bar.dataset.active = 'false';
      if (fill) fill.style.width = '0%';
      if (label) label.textContent = '悬停图标 3 秒自动继续';
    };
    const stop = () => {
      if (!active) return;
      active = false;
      window.cancelAnimationFrame(frame);
      resetView();
    };
    const tick = (now: number) => {
      if (!active) return;
      const progress = Math.min(1, (now - startedAt) / 3000);
      if (fill) fill.style.width = `${Math.round(progress * 100)}%`;
      if (label) label.textContent = `悬停中… ${Math.max(1, Math.ceil(3 - progress * 3))} 秒`;
      if (progress >= 1) {
        active = false;
        resetView();
        setStepIndex((index) => Math.min(index + 1, STEPS.length - 1));
        return;
      }
      frame = window.requestAnimationFrame(tick);
    };
    const start = () => {
      if (active) return;
      active = true;
      startedAt = performance.now();
      if (bar) bar.dataset.active = 'true';
      frame = window.requestAnimationFrame(tick);
    };
    element.addEventListener('mouseenter', start);
    element.addEventListener('mouseleave', stop);
    element.addEventListener('pointerenter', start);
    element.addEventListener('pointerleave', stop);
    return () => {
      active = false;
      window.cancelAnimationFrame(frame);
      element.removeEventListener('mouseenter', start);
      element.removeEventListener('mouseleave', stop);
      element.removeEventListener('pointerenter', start);
      element.removeEventListener('pointerleave', stop);
      resetView();
    };
  }, [open, holdEnabled, step]);

  useLayoutEffect(() => {
    if (!open || !started || centered || !cardRef.current) return;
    const width = cardRef.current.offsetWidth;
    const height = cardRef.current.offsetHeight;
    if (width && height && (Math.abs(width - cardSize.w) > 2 || Math.abs(height - cardSize.h) > 2)) {
      setCardSize({ w: width, h: height });
    }
  }, [open, started, stepIndex, centered, cardSize.w, cardSize.h]);

  useEffect(() => {
    if (!open || paused) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.dataset.newUserGuideOpen = 'true';
    dialogRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
      if (event.key === 'ArrowRight' && started && !isFinal) setStepIndex((index) => Math.min(index + 1, STEPS.length - 1));
      if (event.key === 'ArrowLeft' && started) setStepIndex((index) => Math.max(index - 1, 0));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      delete document.documentElement.dataset.newUserGuideOpen;
      window.removeEventListener('keydown', onKeyDown);
      previousFocus?.focus();
    };
  }, [open, paused, close, started, isFinal]);

  if (!open || typeof document === 'undefined' || paused) return null;

  if (!started) {
    return createPortal(
      <div className={styles.overlay} role="dialog" aria-modal="true" aria-labelledby="new-user-guide-title">
        <div className={styles.welcomeCard} ref={dialogRef} tabIndex={-1}>
          <div className={styles.welcomeMark}><Compass size={30} aria-hidden="true" /></div>
          <p className={styles.completionEyebrow}>WELCOME TO LYJY</p>
          <h2 id="new-user-guide-title">欢迎来到 LYJY 系统</h2>
          <p className={styles.welcomeText}>接下来由我向你介绍我的网站。</p>
          <div className={styles.welcomeMeta}>
            <span><Sparkles size={14} />9 步快速了解</span>
            <span>大约 1 分钟</span>
          </div>
          <button type="button" className={styles.startButton} onClick={() => setStarted(true)}>
            开始介绍 <ArrowRight size={17} />
          </button>
          <button type="button" className={styles.replayButton} onClick={close}>跳过</button>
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
  const masks = centered ? [{ left: 0, top: 0, width: vw, height: vh }] : [
    { left: 0, top: 0, width: vw, height: Math.max(0, highlight.top) },
    { left: 0, top: highlight.top + highlight.height, width: vw, height: Math.max(0, vh - highlight.top - highlight.height) },
    { left: 0, top: highlight.top, width: Math.max(0, highlight.left), height: highlight.height },
    { left: highlight.left + highlight.width, top: highlight.top, width: Math.max(0, vw - highlight.left - highlight.width), height: highlight.height },
  ];

  const cardContent = (
    <>
      <div className={styles.cardTop}>
        <span className={styles.taskTag}>{step.eyebrow}</span>
        <span className={styles.exp}>{isFinal ? 'FINAL' : stepIndex === 4 ? 'CHECKPOINT' : '+10 EXP'}</span>
      </div>
      <div className={styles.cardBody}>
        <span className={styles.taskIcon}><StepIcon size={25} /></span>
        <div>
          <h2 id="new-user-guide-title">{step.title}</h2>
          <p>{step.description}</p>
        </div>
      </div>
      {step.tip ? (
        <div className={styles.objective}>
          <Sparkles size={15} aria-hidden="true" />
          <span>{step.tip}</span>
        </div>
      ) : null}
      {holdEnabled ? (
        <div className={styles.holdBar} ref={holdBarRef} data-active="false">
          <span className={styles.holdTrack}><i ref={holdFillRef} /></span>
          <span className={styles.holdText} ref={holdTextRef}>悬停图标 3 秒自动继续</span>
        </div>
      ) : null}
      {step.final ? (
        <div className={styles.finalLinks}>
          <Link href="/movie" className={styles.choiceLink} data-tone="movie" onClick={close}>
            <span className={styles.choiceIcon}><Play size={19} aria-hidden="true" /></span>
            <span className={styles.choiceCopy}><b>免费影视</b><small>电影、电视剧，多线路播放</small></span>
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <Link href="/music" className={styles.choiceLink} data-tone="music" onClick={close}>
            <span className={styles.choiceIcon}><Music size={19} aria-hidden="true" /></span>
            <span className={styles.choiceCopy}><b>免费音乐</b><small>五个平台一起搜歌</small></span>
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      ) : null}
      <div className={styles.navRow}>
        {stepIndex > 0 ? (
          <button type="button" className={styles.backButton} onClick={() => setStepIndex((index) => Math.max(0, index - 1))}>
            <ChevronLeft size={15} />上一步
          </button>
        ) : <span />}
        {isFinal ? (
          <button type="button" className={styles.nextButton} onClick={close}>结束引导 <Sparkles size={15} /></button>
        ) : step.id === 'home' && ringLayout ? (
          <span className={styles.waitingHint}>点击「查看详情」继续</span>
        ) : (
          <button type="button" className={styles.nextButton} onClick={() => setStepIndex((index) => Math.min(STEPS.length - 1, index + 1))}>
            下一步 <ArrowRight size={15} />
          </button>
        )}
      </div>
    </>
  );

  return createPortal(
    <div
      className={styles.overlay}
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-user-guide-title"
      ref={dialogRef}
      tabIndex={-1}
    >
      {masks.map((mask, index) => <div key={index} className={styles.mask} style={mask} />)}
      {!centered ? <div className={styles.spotlight} style={highlight} /> : null}
      {!centered ? (
        <svg className={styles.lines} aria-hidden="true">
          <line x1={lineFrom.x} y1={lineFrom.y} x2={lineTo.x} y2={lineTo.y} />
          <circle cx={lineTo.x} cy={lineTo.y} r="5" />
        </svg>
      ) : null}

      <header className={styles.hud}>
        <span className={styles.hudLogo}><Compass size={16} aria-hidden="true" /></span>
        <span className={styles.hudCopy}><b>新手任务</b><small>STEP {stepIndex + 1} / {STEPS.length}</small></span>
        <span className={styles.hudProgress} aria-hidden="true">
          {STEPS.map((item, index) => <i key={item.id} data-done={index < stepIndex} data-active={index === stepIndex} />)}
        </span>
        <button type="button" className={styles.hudSkip} onClick={close}>跳过 <X size={13} /></button>
      </header>

      {centered ? (
        <div className={styles.centerCard}>{cardContent}</div>
      ) : (
        <div className={styles.card} ref={cardRef} data-placement={placement} style={{ left: cardLeft, top: cardTop, width: cardSize.w }}>
          {cardContent}
        </div>
      )}
    </div>,
    document.body,
  );
}
