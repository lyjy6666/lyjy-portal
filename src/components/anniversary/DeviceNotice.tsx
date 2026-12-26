'use client';

import { useEffect, useState } from 'react';
import styles from './DeviceNotice.module.css';

/** 这台设备能不能完整地看：full 能；handheld 手机或平板，画面有取舍；window 电脑，但窗口太窄 */
type Fit = 'full' | 'handheld' | 'window';

/** 关过一次，这个标签页里就不再打扰 */
const KEY = 'lyjy_500_device_notice';
/** 星轨的桌面排版从多宽开始（和 Orbit.module.css 里的断点一致） */
const FULL_WIDTH = 900;

const detect = (): Fit => {
  const q = (query: string) => window.matchMedia(query).matches;
  const coarse = q('(pointer: coarse)');
  // 手机：竖着不够宽，横过来不够高。星轨只留一栏，标注收起来
  if (q(`(max-width: ${FULL_WIDTH - 1}px)`) || q('(max-height: 519px)')) return coarse ? 'handheld' : 'window';
  // 平板：时光机排不下一屏，会改成上下排
  if (coarse && q('(max-width: 1199px)')) return 'handheld';
  return 'full';
};

const COPY = {
  handheld: {
    title: '这台设备看不到完整画面',
    body: '小屏幕上有些地方做了简化，时光机也排不下一屏。电脑上打开才是完整的。',
    short: '电脑上能看到完整画面',
  },
  window: {
    title: '窗口有点窄',
    body: `把浏览器窗口拉宽到 ${FULL_WIDTH} 像素以上，画面就完整了。`,
    short: '窗口拉宽一些，画面才完整',
  },
} as const;

/**
 * 设备放不下完整画面时的引导：手机、平板提示换电脑（附上地址，方便发过去），
 * 电脑上窗口太窄提示拉宽。只在浏览器里判断得了屏幕，所以挂载之后才出现。
 */
export function DeviceNotice({ compact = false, className = '' }: { compact?: boolean; className?: string }) {
  const [fit, setFit] = useState<Fit>('full');
  const [hidden, setHidden] = useState(true);
  const [copied, setCopied] = useState(false);
  const [url, setUrl] = useState('');

  useEffect(() => {
    const sync = () => {
      let dismissed = false;
      try {
        dismissed = sessionStorage.getItem(KEY) === '1';
      } catch {
        /* 读不到就当没关过 */
      }
      setHidden(dismissed);
      setFit(detect());
      setUrl(`${window.location.origin}/anniversary`);
    };
    sync();
    // 转屏、拖窗口都会变，跟着重新判断
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, []);

  if (fit === 'full' || hidden) return null;

  const text = COPY[fit];
  const dismiss = () => {
    setHidden(true);
    try {
      sessionStorage.setItem(KEY, '1');
    } catch {
      /* 存不下就只这一次不显示 */
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* 浏览器不让复制：地址就摆在旁边，可以自己抄 */
    }
  };

  const copyButton =
    fit === 'handheld' ? (
      <button type="button" className={styles.copy} onClick={copy}>
        {copied ? '已复制' : '复制地址'}
      </button>
    ) : null;

  return (
    <aside
      className={`${styles.notice} ${compact ? styles.compact : ''} ${className}`.trim()}
      role="note"
      aria-label="画面完整性提示"
    >
      <svg
        className={styles.icon}
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="2.5" y="3.5" width="15" height="10" rx="1.6" />
        <path d="M7 16.5h6M10 13.5v3" />
      </svg>

      {compact ? (
        <span className={styles.text}>{text.short}</span>
      ) : (
        <div className={styles.body}>
          <strong className={styles.title}>{text.title}</strong>
          <p className={styles.text}>{text.body}</p>
          {fit === 'handheld' ? (
            <p className={styles.address}>
              <span className={styles.url}>{url.replace(/^https?:\/\//, '')}</span>
              {copyButton}
            </p>
          ) : null}
        </div>
      )}

      {compact ? copyButton : null}

      <button type="button" className={styles.close} onClick={dismiss} aria-label="知道了，这个标签页里不再提示">
        <svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
          <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" />
        </svg>
      </button>
    </aside>
  );
}
