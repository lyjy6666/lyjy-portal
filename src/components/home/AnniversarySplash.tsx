'use client';
import { useEffect, useRef, useState } from 'react';
import type {
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as Dialog from '@radix-ui/react-dialog';
import { ArrowRight, Check, X } from 'lucide-react';
import { CURRENT_VERSION } from '@/components/home/VersionDialog';
import { anniversaryFontVars } from '@/components/anniversary/fonts';
import { ARCHIVE, PORTAL_VERSIONS, SITE_START } from '@/data/anniversary';
import { ANNIVERSARY_DAY, formatDate } from '@/data/anniversaryDates';
import {
  ANNIVERSARY_PATH,
  SPLASH_LATER_KEY,
  SPLASH_NEVER_KEY,
  isAnniversaryPath,
  isSplashWindow,
  memoryAfterLeave,
  readFlag,
  shouldShowSplash,
  writeFlag,
} from '@/data/anniversarySplash';
import styles from './AnniversarySplash.module.css';

/**
 * 模拟模式：把现在当成纪念日当天的开放时刻之后，每次进页面都弹，方便站主预演。
 * 本地设 NEXT_PUBLIC_ANNIVERSARY_SIMULATE=1 打开；正式环境一定不要开。
 */
const SIMULATE = process.env.NEXT_PUBLIC_ANNIVERSARY_SIMULATE === '1';

/** 进页面后等一会儿再弹，让页面先站稳。模拟模式下快一点，方便反复看 */
const DELAY = SIMULATE ? 400 : 1800;
/** 收起窗口的动画时长 */
const CLOSE = 180;
/** 进到纪念日页面之前，先等收起动画播完再切页面 */
const EXIT = CLOSE + 120;
/**
 * 开始收起到把窗口摘掉之间的上限。窗口是等「退出动画播完」的通知才摘的，
 * 浏览器不重绘画面的时候（窗口被遮住、嵌在别的界面里）动画不播，这个通知不会来，
 * 已经关掉的窗口就会留在屏幕上——所以到点直接摘。
 */
const DROP = CLOSE + 140;
/** 页面上还挂着通知（比如天气卡）时先等它走完；最多等这么久 */
const TOAST_WAIT = 10_000;

/** 现在几点，以服务器为准：访客改自己设备的时钟，不会提前看到。拿不到的时候退回设备时间 */
async function serverNow(): Promise<number> {
  try {
    const res = await fetch('/api/anniversary-time', { cache: 'no-store' });
    const data = (await res.json()) as { now?: unknown };
    if (typeof data.now === 'number' && Number.isFinite(data.now))
      return data.now;
  } catch {
    // 拿不到就算了，下面用设备时间
  }
  return Date.now();
}

/** 存储可能整个不可用（隐私模式、被浏览器禁用），取不到就当没有 */
const localStore = () => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};
const sessionStore = () => {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};

/** 液态玻璃的追光：记下指针在按钮里的位置，样式里的 --mx / --my 会用到 */
function track(event: ReactPointerEvent<HTMLElement>) {
  const box = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty(
    '--mx',
    `${event.clientX - box.left}px`,
  );
  event.currentTarget.style.setProperty('--my', `${event.clientY - box.top}px`);
}

/**
 * 500 天纪念日当天的全站邀请：只在首页等纪念日之外的页面、开放时刻之后弹。
 * 关掉的方式分三种：进到纪念日页面、稍后再说（下一次浏览再问）、勾上「不再弹出」（永远不再问）。
 * 规则本身在 data/anniversarySplash.ts。
 */
export default function AnniversarySplash() {
  const [open, setOpen] = useState(false);
  /** 窗口还挂在页面上吗。开始收起到真正摘掉之间有一小段退出的时间，见 DROP */
  const [alive, setAlive] = useState(false);
  const [never, setNever] = useState(false);
  const router = useRouter();
  const sheet = useRef<HTMLDivElement>(null);
  const dropTimer = useRef(0);
  /** 窗口开着的时候为 true，防止「关窗」被重复处理（按钮和 Esc 可能同时来） */
  const shown = useRef(false);
  /** 给关窗时读的最新勾选状态 */
  const neverRef = useRef(false);
  const chooseNever = (on: boolean) => {
    neverRef.current = on;
    setNever(on);
  };

  useEffect(() => {
    let cancelled = false;
    let delayTimer = 0;
    let waitTimer = 0;

    // 模拟模式下带着 ?splash 进来：清掉「不再弹出」，接着预演
    const reset =
      SIMULATE && new URLSearchParams(window.location.search).has('splash');
    if (reset) writeFlag(localStore(), SPLASH_NEVER_KEY, false);

    const path = window.location.pathname;
    // 人已经在纪念日页面里了，不再邀请
    if (isAnniversaryPath(path)) return;

    let waitingSince = 0;
    const reveal = () => {
      if (cancelled) return;
      if (document.querySelector('[data-sonner-toast]')) {
        if (!waitingSince) waitingSince = Date.now();
        if (Date.now() - waitingSince < TOAST_WAIT) {
          waitTimer = window.setTimeout(reveal, 250);
          return;
        }
      }
      shown.current = true;
      setAlive(true);
      setOpen(true);
    };

    if (SIMULATE) {
      // 模拟模式也遵守日期截止：12/25 之后全站不再弹 500 天邀请
      if (!isSplashWindow(Date.now())) return;
      if (reset || !readFlag(localStore(), SPLASH_NEVER_KEY))
        delayTimer = window.setTimeout(reveal, DELAY);
    } else if (
      !readFlag(localStore(), SPLASH_NEVER_KEY) &&
      !readFlag(sessionStore(), SPLASH_LATER_KEY)
    ) {
      void (async () => {
        const now = await serverNow();
        if (
          !cancelled &&
          shouldShowSplash({ now, path, never: false, later: false })
        ) {
          delayTimer = window.setTimeout(reveal, DELAY);
        }
      })();
    }

    return () => {
      cancelled = true;
      window.clearTimeout(delayTimer);
      window.clearTimeout(waitTimer);
      window.clearTimeout(dropTimer.current);
    };
  }, []);

  /** 关窗。怎么关的决定了下次还问不问 */
  const leave = (reason: 'enter' | 'later' | 'close') => {
    if (!shown.current) return;
    shown.current = false;
    setOpen(false);
    const keep = memoryAfterLeave(reason, neverRef.current, SIMULATE);
    if (keep === 'never') writeFlag(localStore(), SPLASH_NEVER_KEY, true);
    if (keep === 'later') writeFlag(sessionStore(), SPLASH_LATER_KEY, true);
    window.clearTimeout(dropTimer.current);
    dropTimer.current = window.setTimeout(() => setAlive(false), DROP);
  };

  /** 点「进入」：先把窗口收干净，再切页面。切页很吃主线程，挤在一起的话窗口会定住半秒才消失 */
  const enter = (event: ReactMouseEvent<HTMLAnchorElement>) => {
    leave('enter');
    // 按着 Ctrl / Cmd / Shift 点是想在新标签页打开，交给浏览器自己处理
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    window.setTimeout(() => router.push(ANNIVERSARY_PATH), EXIT);
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        // Esc 和点遮罩都算「稍后再说」
        if (!next) leave('close');
      }}
    >
      <Dialog.Portal>
        {alive && (
          <>
            <Dialog.Overlay className={styles.overlay} />
            <Dialog.Content
              ref={sheet}
              tabIndex={-1}
              className={`${anniversaryFontVars} ${styles.sheet}`}
              // 焦点落到窗口本身而不是右上角的叉，键盘用户按一下 Tab 就能走到按钮
              onOpenAutoFocus={(event) => {
                event.preventDefault();
                sheet.current?.focus({ preventScroll: true });
              }}
            >
              <header className={styles.head}>
                <p className={styles.kicker}>
                  建站纪念日
                  <span className={styles.kickerDot} aria-hidden="true" />
                  <time
                    className={styles.kickerDate}
                    dateTime={ANNIVERSARY_DAY}
                  >
                    {formatDate(ANNIVERSARY_DAY)}
                  </time>
                </p>
                <button
                  type="button"
                  className={`${styles.glass} ${styles.close}`}
                  aria-label="关闭"
                  onClick={() => leave('close')}
                  onPointerMove={track}
                  onPointerDown={track}
                >
                  <span className={styles.rim} aria-hidden="true" />
                  <span className={styles.glow} aria-hidden="true" />
                  <X aria-hidden="true" />
                </button>
              </header>

              <Dialog.Title className={styles.title}>
                <span className={styles.halo} aria-hidden="true" />
                <span className={styles.hero}>500</span>
                <span className={styles.rest}>天，回去看一眼。</span>
              </Dialog.Title>

              <Dialog.Description className={styles.lede}>
                从 {formatDate(SITE_START)} 的第一张主页，到今天的{' '}
                {CURRENT_VERSION}。
              </Dialog.Description>

              <dl className={styles.facts}>
                <div className={styles.fact}>
                  <dt className={styles.factLabel}>旧机器都还能启动</dt>
                  <dd className={styles.factValue}>
                    <b>{ARCHIVE.playable}</b>
                    <span>台</span>
                  </dd>
                </div>
                <div className={styles.fact}>
                  <dt className={styles.factLabel}>线上版本留了截图</dt>
                  <dd className={styles.factValue}>
                    <b>{PORTAL_VERSIONS.length}</b>
                    <span>个</span>
                  </dd>
                </div>
              </dl>

              <div className={styles.actions}>
                <Link
                  href={ANNIVERSARY_PATH}
                  className={`${styles.glass} ${styles.primary}`}
                  onClick={enter}
                  onPointerMove={track}
                  onPointerDown={track}
                >
                  <span className={styles.rim} aria-hidden="true" />
                  <span className={styles.glow} aria-hidden="true" />
                  进入 500 天星轨
                  <ArrowRight aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  className={styles.later}
                  onClick={() => leave('later')}
                >
                  稍后再说
                </button>
              </div>

              <div className={styles.foot}>
                <label className={styles.opt}>
                  <input
                    type="checkbox"
                    className={styles.check}
                    checked={never}
                    onChange={(event) => chooseNever(event.target.checked)}
                  />
                  <span className={styles.box} aria-hidden="true">
                    <span className={styles.rim} aria-hidden="true" />
                    <Check aria-hidden="true" />
                  </span>
                  <span className={styles.optText}>不再弹出</span>
                </label>
                {never && (
                  <p className={styles.hint} role="status">
                    关掉这个窗口后，就不会再出现
                  </p>
                )}
              </div>
            </Dialog.Content>
          </>
        )}
      </Dialog.Portal>
    </Dialog.Root>
  );
}
