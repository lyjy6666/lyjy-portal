'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import styles from './ChristmasTree.module.css';

// 手动开关：只有部署环境设 NEXT_PUBLIC_CHRISTMAS_OPEN=1（或新版 NEXT_PUBLIC_NEWYEAR_OPEN=1）才会出现
const NEW_YEAR_OPEN =
  process.env.NEXT_PUBLIC_NEWYEAR_OPEN === '1' || process.env.NEXT_PUBLIC_CHRISTMAS_OPEN === '1';
const POPUP_SEEN_KEY = 'lyjy_newyear_popup_seen';

/**
 * 进站新年贺卡与独立的圣诞树入口。
 */
export default function ChristmasTree() {
  const [open, setOpen] = useState(false);
  const [enabled, setEnabled] = useState(NEW_YEAR_OPEN);
  const dialogRef = useRef<HTMLDialogElement>(null);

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
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [open]);

  if (!enabled) return null;

  return (
    <>
      <Link
        href="/christmas-generator.html"
        className={styles.fab}
        aria-label="打开圣诞树"
        title="圣诞快乐"
      >
        <span className={styles.fabBadge} aria-hidden="true">即将下线</span>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 2.5 17.5 10h-2.2l3.7 6H5l3.7-6H6.5L12 2.5Z" fill="currentColor" opacity=".92" />
          <path d="M10.5 16h3v3.5h-3z" fill="currentColor" opacity=".7" />
          <circle cx="12" cy="2.5" r="1.5" fill="#fcd34d" />
        </svg>
      </Link>

      {open ? (
        <dialog
          ref={dialogRef}
          className={styles.overlay}
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-year-title"
          aria-describedby="new-year-wish"
          onCancel={() => setOpen(false)}
          onClick={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <div className={styles.card}>
            <div className={styles.scene} aria-hidden="true">
              <span className={styles.sparks} />
              <span className={styles.reflections} />
            </div>
            <div className={styles.greeting}>
              <p className={styles.year}>2027</p>
              <h2 className={styles.title} id="new-year-title">新年快乐</h2>
              <p className={styles.wish} id="new-year-wish">
                愿新的一年，有人陪你看烟花，<br />
                也有一盏灯，等你回家。
              </p>
              <p className={styles.sign}><span>LYJY</span> 导航系统 敬祝</p>
            </div>
            <button
              type="button"
              className={styles.close}
              onClick={() => setOpen(false)}
              onPointerMove={(event) => {
                const button = event.currentTarget;
                const rect = button.getBoundingClientRect();
                button.style.setProperty('--mx', `${event.clientX - rect.left}px`);
                button.style.setProperty('--my', `${event.clientY - rect.top}px`);
              }}
              aria-label="关闭"
            >
              <X size={18} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
        </dialog>
      ) : null}
    </>
  );
}
