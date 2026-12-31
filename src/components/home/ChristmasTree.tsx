'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import styles from './ChristmasTree.module.css';

// 手动开关：只有部署环境设 NEXT_PUBLIC_CHRISTMAS_OPEN=1（或新版 NEXT_PUBLIC_NEWYEAR_OPEN=1）才会出现
const NEW_YEAR_OPEN =
  process.env.NEXT_PUBLIC_NEWYEAR_OPEN === '1' || process.env.NEXT_PUBLIC_CHRISTMAS_OPEN === '1';
const POPUP_SEEN_KEY = 'lyjy_newyear_popup_seen';

/**
 * 进站新年祝福弹窗（纯祝福、无跳转按钮）+ 右下角星芒入口（带「即将下线」角标，点击直接去祝福工坊）。
 */
export default function ChristmasTree() {
  const [open, setOpen] = useState(false);
  const [enabled, setEnabled] = useState(NEW_YEAR_OPEN);

  useEffect(() => {
    // 本地预演：?newyear=preview（兼容旧的 ?christmas=preview），仅开发环境生效，线上必须靠环境变量
    if (NEW_YEAR_OPEN) return;
    if (process.env.NODE_ENV === 'development') {
      const q = new URLSearchParams(window.location.search);
      if (q.get('newyear') === 'preview' || q.get('christmas') === 'preview') {
        setEnabled(true);
      }
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const q = new URLSearchParams(window.location.search);
    const preview = q.get('newyear') === 'preview' || q.get('christmas') === 'preview';
    try {
      if (!preview && sessionStorage.getItem(POPUP_SEEN_KEY) === '1') return;
      sessionStorage.setItem(POPUP_SEEN_KEY, '1');
    } catch {}
    setOpen(true);
  }, [enabled]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!enabled) return null;

  return (
    <>
      <Link
        href="/christmas-generator.html"
        className={styles.fab}
        aria-label="打开祝福工坊"
        title="打开祝福工坊"
      >
        <span className={styles.fabBadge} aria-hidden="true">即将下线</span>
        <svg width="23" height="23" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 2.2c.55 4.62 3.18 7.25 7.8 7.8-4.62.55-7.25 3.18-7.8 7.8-.55-4.62-3.18-7.25-7.8-7.8 4.62-.55 7.25-3.18 7.8-7.8Z" fill="currentColor" opacity=".95" />
          <path d="M19 15.2c.22 1.82 1.28 2.88 3.1 3.1-1.82.22-2.88 1.28-3.1 3.1-.22-1.82-1.28-2.88-3.1-3.1 1.82-.22 2.88-1.28 3.1-3.1Z" fill="currentColor" opacity=".7" />
          <circle cx="5.4" cy="17.6" r="1.25" fill="currentColor" opacity=".65" />
        </svg>
      </Link>

      {open ? (
        <div
          className={styles.overlay}
          role="dialog"
          aria-modal="true"
          aria-label="新年快乐"
          onClick={() => setOpen(false)}
        >
          <div className={styles.card} onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className={styles.close}
              onClick={() => setOpen(false)}
              aria-label="关闭"
            >
              <X size={18} />
            </button>
            <p className={styles.eyebrow}>HAPPY NEW YEAR · 2027</p>
            <h2 className={styles.title}>新年快乐</h2>
            <p className={styles.desc}>
              愿新的一年平安顺遂、所愿皆所得。旧岁千般皆如意，新年万事定称心。
            </p>
            <p className={styles.sign}>LYJY 导航系统 · 敬祝</p>
          </div>
        </div>
      ) : null}
    </>
  );
}
