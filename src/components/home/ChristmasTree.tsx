'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import styles from './ChristmasTree.module.css';

/** 手动开关：只有部署环境设 NEXT_PUBLIC_CHRISTMAS_OPEN=1 才会出现 */
const CHRISTMAS_OPEN = process.env.NEXT_PUBLIC_CHRISTMAS_OPEN === '1';

export default function ChristmasTree() {
  const [open, setOpen] = useState(false);
  const [enabled, setEnabled] = useState(CHRISTMAS_OPEN);

  useEffect(() => {
    // 本地预演：?christmas=preview，仅开发环境生效，线上必须靠环境变量
    if (CHRISTMAS_OPEN) return;
    if (
      process.env.NODE_ENV === 'development' &&
      new URLSearchParams(window.location.search).get('christmas') === 'preview'
    ) {
      setEnabled(true);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const preview = new URLSearchParams(window.location.search).get('christmas') === 'preview';
    try {
      if (!preview && sessionStorage.getItem('lyjy_christmas_popup_seen') === '1') return;
      sessionStorage.setItem('lyjy_christmas_popup_seen', '1');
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
      <button
        type="button"
        className={styles.fab}
        onClick={() => setOpen(true)}
        aria-label="打开圣诞树"
        title="圣诞快乐"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 2.5 17.5 10h-2.2l3.7 6H5l3.7-6H6.5L12 2.5Z" fill="currentColor" opacity=".92" />
          <path d="M10.5 16h3v3.5h-3z" fill="currentColor" opacity=".7" />
          <circle cx="12" cy="2.5" r="1.5" fill="#fcd34d" />
        </svg>
      </button>

      {open ? (
        <div
          className={styles.overlay}
          role="dialog"
          aria-modal="true"
          aria-label="圣诞树"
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
            <p className={styles.eyebrow}>MERRY CHRISTMAS · 2026</p>
            <h2 className={styles.title}>圣诞快乐</h2>
            <p className={styles.desc}>
              点亮一棵属于冬天的圣诞树，也可以写下祝福送给想送的人。
            </p>
            <div className={styles.actions}>
              <Link href="/christmas-generator.html" onClick={() => setOpen(false)} className={styles.primary}>
                进入圣诞树
              </Link>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
