'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  LINE,
  PLAYABLE,
  PORTAL_VERSIONS,
  posterOf,
  portalShot,
  tracesFor,
  type LineId,
} from '@/data/anniversary';
import { formatDate } from '@/data/anniversaryDates';
import { Content, default as Shell } from './Shell';
import Sky from './Sky';
import TopBar from './TopBar';
import { PosterFrame } from './PosterFrame';
import { useMusic } from './Music';
import { DeviceNotice } from './DeviceNotice';
import { Rise } from './Reveal';
import ui from './ui.module.css';
import styles from './TimeMachine.module.css';

type Kind = 'local' | 'portal';

type Entry = {
  id: string;
  label: string;
  date: string;
  kind: Kind;
  line?: LineId;
  note?: string;
  files?: number;
  /** 旧存档：在隔离的窗口里真的把它跑起来 */
  src?: string;
  /** 线上版本：还活着的旧部署 */
  url?: string;
  /** 线上版本：站内还能去到的对应页面 */
  href?: string;
  cta?: string;
  thumb: string;
  poster: string;
};

const LOCAL: Entry[] = PLAYABLE.map((v) => ({
  id: v.id,
  label: v.label,
  date: v.date,
  kind: 'local',
  line: v.line,
  note: v.note,
  files: v.files,
  src: v.dist,
  thumb: posterOf(v.id, 'thumb'),
  poster: posterOf(v.id),
}));

/** 现站自己的版本：没有独立地址，给一个站内去处 */
const PORTAL_LINK: Record<string, { href: string; cta: string }> = {
  v8: { href: '/', cta: '回到门户' },
};

const PORTAL: Entry[] = PORTAL_VERSIONS.map((v) => ({
  id: v.id,
  label: v.label,
  date: v.date,
  kind: 'portal',
  note: v.note,
  url: v.url,
  ...PORTAL_LINK[v.id],
  thumb: portalShot(v.id, 'thumb'),
  poster: portalShot(v.id),
}));

const ALL = [...LOCAL, ...PORTAL];

/** v5.30 这份存档收进来之后，旧站自己加过一张「网站即将下线」的迁移公告，把当年的主页挡住了：
 *  替访客点掉它。旧站要放完开场动画才弹出这张公告，所以头几秒里盯着，一出现就点 */
const skipFarewellNotice = (doc: Document, triesLeft = 20) => {
  if (triesLeft <= 0 || !doc.isConnected) return;
  const button = [...doc.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
    b.textContent?.includes('继续浏览本站'),
  );
  if (button) button.click();
  else window.setTimeout(() => skipFarewellNotice(doc, triesLeft - 1), 400);
};

const bust = (src: string) => `${src}${src.includes('?') ? '&' : '?'}_retry=${Date.now()}`;

type OldMediaHandlers = { play: (e: Event) => void; stop: (e: Event) => void };

/**
 * 时光机：左边时间轨、中间一扇窗、右边这一版留下的痕迹，桌面上一屏排完，页面本身不滚动。
 * 旧存档在隔离的窗口里真的跑起来；线上版本展示当时截下的原图。
 */
export default function TimeMachine() {
  const params = useSearchParams();
  // 一次只展开一组，保证整条时间轨收在一屏里
  const [group, setGroup] = useState<Kind>(() => {
    const at = ALL.findIndex((e) => e.id === params.get('v'));
    return at >= LOCAL.length ? 'portal' : 'local';
  });
  const [index, setIndex] = useState(() => {
    const at = ALL.findIndex((e) => e.id === params.get('v'));
    return at < 0 ? 0 : at < LOCAL.length ? at : at - LOCAL.length;
  });

  const list = group === 'local' ? LOCAL : PORTAL;
  const entry = list[Math.min(index, list.length - 1)];
  const traces = entry.line ? tracesFor({ id: entry.id, line: entry.line }) : [];
  const color = entry.line ? LINE[entry.line].color : '#fcd34d';

  // 旧版是 SPA，首帧偶尔白屏：先亮着定格海报，等它真的画出东西再淡入
  const [ready, setReady] = useState(false);
  const [blank, setBlank] = useState(false);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const retryRef = useRef(0);
  const listRef = useRef<HTMLOListElement>(null);
  const itemRef = useRef<HTMLButtonElement>(null);

  const { duck } = useMusic();
  const oldMediaRef = useRef<{ doc: Document; on: OldMediaHandlers } | null>(null);
  const duckedRef = useRef(false);

  /** 旧站里有歌在响：背景音乐让路，歌停了再接着放。窗口每换一个文档就重新接一遍 */
  const unwireOldMedia = useCallback(() => {
    const wired = oldMediaRef.current;
    if (wired) {
      wired.doc.removeEventListener('play', wired.on.play, true);
      for (const type of ['pause', 'ended', 'error']) wired.doc.removeEventListener(type, wired.on.stop, true);
      oldMediaRef.current = null;
    }
    if (duckedRef.current) {
      duckedRef.current = false;
      duck(false);
    }
  }, [duck]);

  const wireOldMedia = useCallback(
    (doc: Document) => {
      // 按「此刻有几个在响」算，不按次数加减：中途出错的那个不会把让路状态卡死
      const playing = new Set<EventTarget>();
      // 接线之前就已经在响的（旧站一加载就自己播）也算上
      for (const el of doc.querySelectorAll<HTMLMediaElement>('audio, video')) if (!el.paused) playing.add(el);
      const sync = () => {
        const next = playing.size > 0;
        if (next === duckedRef.current) return;
        duckedRef.current = next;
        duck(next);
      };
      const on: OldMediaHandlers = {
        play: (e) => {
          if (e.target) playing.add(e.target);
          sync();
        },
        stop: (e) => {
          if (e.target) playing.delete(e.target);
          sync();
        },
      };
      doc.addEventListener('play', on.play, true);
      for (const type of ['pause', 'ended', 'error']) doc.addEventListener(type, on.stop, true);
      oldMediaRef.current = { doc, on };
    },
    [duck],
  );

  const step = useCallback(
    (delta: number) => setIndex((n) => (n + delta + list.length) % list.length),
    [list.length],
  );
  const pick = (next: Kind) => {
    if (next === group) return;
    setGroup(next);
    setIndex(0);
  };
  const openWindow = () => {
    const target = entry.src ?? entry.url;
    if (target) window.open(target, '_blank', 'noopener,noreferrer');
  };

  // 地址栏跟着走：刷新、分享，回到的都是同一版
  useEffect(() => {
    window.history.replaceState(null, '', `?v=${entry.id}`);
  }, [entry.id]);

  // 键盘 ← → 切换
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        step(e.key === 'ArrowLeft' ? -1 : 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step]);

  // 换了一版：白屏状态归零，上一版里接上的「让路」撤掉；窄屏上时间轨横着滑，把这一项滚到中间
  useEffect(() => {
    unwireOldMedia();
    retryRef.current = 0;
    setReady(false);
    setBlank(false);
    const box = listRef.current;
    const item = itemRef.current;
    if (box && item) {
      box.scrollTo({
        top: Math.max(0, item.offsetTop - box.clientHeight / 2 + item.offsetHeight / 2),
        left: Math.max(0, item.offsetLeft - box.clientWidth / 2 + item.offsetWidth / 2),
        behavior: 'smooth',
      });
    }
  }, [entry.id, unwireOldMedia]);

  // 离开时光机：背景音乐不该一直给一扇已经关掉的窗口让路
  useEffect(() => () => unwireOldMedia(), [unwireOldMedia]);

  // 万一载入事件一直不来，六秒后也让窗口自己说话（海报先顶着）
  useEffect(() => {
    if (entry.kind !== 'local') return;
    const timer = window.setTimeout(() => setReady(true), 6000);
    return () => window.clearTimeout(timer);
  }, [entry.id, entry.kind]);

  const reload = () => {
    const frame = frameRef.current;
    if (!frame || !entry.src) return;
    setBlank(false);
    frame.src = bust(entry.src);
  };

  /** iframe 载入后检查有没有真的渲染出东西；空的话自动重载，最多两次 */
  const checkFrame = () => {
    unwireOldMedia();
    if (entry.kind !== 'local') return;
    window.setTimeout(() => {
      const frame = frameRef.current;
      try {
        const doc = frame?.contentDocument;
        if (!doc || !doc.body) return;
        wireOldMedia(doc);
        const text = (doc.body.innerText || '').replace(/\s+/g, '');
        const root = doc.getElementById('root');
        const empty = text.length < 6 && (!root || root.childElementCount === 0);
        if (!empty) {
          skipFarewellNotice(doc);
          setReady(true);
          return;
        }
        if (retryRef.current < 2 && entry.src) {
          retryRef.current += 1;
          if (frame) frame.src = bust(entry.src);
          return;
        }
        setBlank(true);
      } catch {
        // 拿不到文档就不误判，直接把它亮出来
        setReady(true);
      }
    }, 520);
  };

  const meta =
    entry.kind === 'local'
      ? `${formatDate(entry.date)} · ${LINE[entry.line!].name}线 · ${(entry.files ?? 0).toLocaleString('zh-CN')} 个条目`
      : entry.url
        ? `${formatDate(entry.date)} · 线上部署快照 · ${new URL(entry.url).host}`
        : `${formatDate(entry.date)} · 线上部署快照`;
  const counter = `${String(index + 1).padStart(2, '0')} / ${list.length}`;

  return (
    <Shell tint={color}>
      <Sky />
      <TopBar
        title="时光机"
        links={[
          { href: '/anniversary', label: '星轨' },
          { href: '/anniversary/capsule', label: '时间胶囊' },
        ]}
      />
      <Content as="main" className={styles.page}>
        <h1 className={styles.srOnly}>时光机：挑一天，回去看看</h1>
        <div className={styles.bench}>
          {/* ===== 左：时间轨，一次全排开 ===== */}
          <nav className={styles.rail} aria-label="选择历史版本">
            <div className={styles.tabs} role="tablist" aria-label="版本分组">
              {(
                [
                  ['local', '旧存档'],
                  ['portal', '线上门户'],
                ] as const
              ).map(([kind, name]) => (
                <button
                  key={kind}
                  type="button"
                  role="tab"
                  aria-selected={group === kind}
                  onClick={() => pick(kind)}
                  className={`${styles.tab} ${group === kind ? styles.tabOn : ''}`}
                >
                  {name}
                  <span>{(kind === 'local' ? LOCAL : PORTAL).length}</span>
                </button>
              ))}
            </div>

            <ol className={styles.list} ref={listRef}>
              {list.map((e, i) => {
                const active = i === index;
                return (
                  <li key={e.id}>
                    <button
                      type="button"
                      ref={active ? itemRef : undefined}
                      onClick={() => setIndex(i)}
                      aria-current={active ? 'true' : undefined}
                      className={`${styles.item} ${active ? styles.itemOn : ''}`}
                    >
                      {active ? (
                        <motion.span layoutId="rail-marker" className={styles.marker} transition={{ type: 'spring', stiffness: 380, damping: 36 }} />
                      ) : null}
                      <span className={styles.thumb}>
                        {/* 缩略图路径固定，不走 next/image */}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={e.thumb} alt="" loading="lazy" decoding="async" />
                      </span>
                      <span className={styles.itemBody}>
                        <time dateTime={e.date}>{formatDate(e.date)}</time>
                        <strong>{e.label}</strong>
                      </span>
                      <i className={styles.dot} style={{ '--c': e.line ? LINE[e.line].color : '#fcd34d' } as CSSProperties} />
                    </button>
                  </li>
                );
              })}
            </ol>

            <p className={styles.railHint}>
              {group === 'local'
                ? `${LOCAL.length} 个旧存档今天还能启动，点一下就跑起来`
                : `${PORTAL.length} 个线上版本留了截图，还活着的部署可以回访`}
            </p>
          </nav>

          {/* ===== 上：当前这一版 ===== */}
          <div className={styles.head}>
            <div className={styles.titleBlock}>
              <div className={styles.titleRow}>
                <p className={styles.line} style={{ '--c': color } as CSSProperties}>
                  <i />
                  {entry.kind === 'local' ? `${LINE[entry.line!].name}线` : '线上版本'}
                </p>
                {entry.kind === 'local' && entry.note ? <span className={styles.note}>{entry.note}</span> : null}
                <h2 id="viewer-title" className={styles.title}>
                  {entry.label}
                </h2>
              </div>
              <p className={styles.meta}>{meta}</p>
            </div>
            <div className={styles.actions}>
              <span className={styles.counter}>{counter}</span>
              <button type="button" className={`${ui.btn} ${styles.stepBtn}`} onClick={() => step(-1)} aria-label="上一个版本">
                ←
              </button>
              <button type="button" className={`${ui.btn} ${styles.stepBtn}`} onClick={() => step(1)} aria-label="下一个版本">
                →
              </button>
              {entry.href ? (
                <Link href={entry.href} className={`${ui.btn} ${ui.gold}`}>
                  {entry.cta}
                  <span className={ui.arrow} aria-hidden="true">→</span>
                </Link>
              ) : entry.src || entry.url ? (
                <button type="button" className={`${ui.btn} ${ui.gold}`} onClick={openWindow}>
                  {entry.kind === 'local' ? '新窗口打开' : '回访当年的部署'}
                  <span className={ui.arrow} aria-hidden="true">↗</span>
                </button>
              ) : null}
              <span className={styles.keyHint} aria-hidden="true">
                ← → 切换
              </span>
            </div>

            {/* 手机、平板、太窄的窗口：提示电脑上才完整 */}
            <DeviceNotice className={styles.notice} />
          </div>

          {/* ===== 中：那扇窗。桌面上升满剩下的高度 ===== */}
          <PosterFrame
            key={entry.id}
            className={`${styles.window} ${entry.kind === 'portal' ? styles.windowShot : ''}`}
            src={entry.poster}
            alt={`${entry.label}（${formatDate(entry.date)}）的定格画面`}
            address={
              entry.kind === 'local'
                ? `/versions/${entry.id}`
                : entry.href
                  ? '/'
                  : entry.url
                    ? new URL(entry.url).host
                    : `archived / ${entry.date.replaceAll('-', '.')}`
            }
            tint={color}
            eager
          >
            {entry.kind === 'local' ? (
              <>
                <iframe
                  ref={frameRef}
                  onLoad={checkFrame}
                  src={entry.src}
                  title={`${entry.label} · ${formatDate(entry.date)} 的历史快照`}
                  className={`${styles.frame} ${ready && !blank ? styles.frameOn : ''}`}
                  sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
                  referrerPolicy="no-referrer"
                />
                {!ready && !blank ? (
                  <p className={styles.loading} role="status">
                    正在启动这一版
                  </p>
                ) : null}
                {blank ? (
                  <div className={styles.blankMask} role="status">
                    <strong>这一版没有自己加载出来</strong>
                    <span>画面是它当时的定格。旧页面偶尔会卡在首帧，重载一下通常就好了。</span>
                    <div className={styles.blankActions}>
                      <button type="button" className={`${ui.btn} ${ui.gold}`} onClick={reload}>
                        重新加载
                      </button>
                      <button type="button" className={ui.btn} onClick={openWindow}>
                        新窗口打开
                      </button>
                    </div>
                  </div>
                ) : null}
              </>
            ) : null}
          </PosterFrame>

          {/* ===== 右：这一版留下了什么 ===== */}
          <aside className={styles.side} aria-label={traces.length > 0 ? '岁月的痕迹' : '关于这一版'}>
            <p className={ui.kicker}>{traces.length > 0 ? '岁月的痕迹' : '这一版'}</p>
            <div className={styles.traceList}>
              {traces.length > 0 ? (
                traces.map((trace) => (
                  <Rise key={trace.title} y={12} className={styles.trace}>
                    <strong>{trace.title}</strong>
                    <p>{trace.text}</p>
                  </Rise>
                ))
              ) : (
                <>
                  <Rise key={entry.id} y={12} className={styles.trace}>
                    <p>{entry.note}</p>
                  </Rise>
                  <dl className={styles.facts}>
                    <div>
                      <dt>部署</dt>
                      <dd>{entry.href ? '就是现在的门户' : entry.url ? new URL(entry.url).host : '已被后续版本覆盖'}</dd>
                    </div>
                    <div>
                      <dt>画面</dt>
                      <dd>当时截下的原图</dd>
                    </div>
                  </dl>
                </>
              )}
            </div>
            <p className={styles.disclaimer}>
              {entry.kind === 'local'
                ? '这是历史快照，不是现行服务。旧天气、登录、统计等接口可能已经失效；页面在隔离环境里运行，本地存储与主站分开。'
                : '这是当时截下的页面原图，不是可交互的站点。'}
            </p>
          </aside>
        </div>
      </Content>
    </Shell>
  );
}
