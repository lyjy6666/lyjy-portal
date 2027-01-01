'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styles from './VideoTeaser.module.css';

/**
 * 纪念日顶栏右上角的视频入口：只显示一张缩略图，点击弹出全屏播放。
 * 视频文件放在 public/anniversary/500days.mp4，只在这里引用一次。
 */
export default function VideoTeaser() {
  const [open, setOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  // 打开时锁滚动、Esc 关闭；关闭时暂停并回到开头
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    // 弹窗挂载后自动播放（带声音，用户是主动点的，浏览器允许）
    const timer = window.setTimeout(() => { void videoRef.current?.play().catch(() => {}); }, 80);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(timer);
      if (videoRef.current) {
        videoRef.current.pause();
        videoRef.current.currentTime = 0;
      }
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        className={styles.thumb}
        onClick={() => setOpen(true)}
        aria-label="播放 500 天纪念视频"
        title="500 天纪念视频 · 点击全屏播放"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/anniversary/posters/v8.4@640.webp" alt="" className={styles.cover} />
        <span className={styles.play} aria-hidden="true">▶</span>
        <span className={styles.label}>500 天</span>
      </button>

      {open && createPortal(
        <div
          className={styles.overlay}
          role="dialog"
          aria-modal="true"
          aria-label="500 天纪念视频"
          onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
        >
          <button
            type="button"
            className={styles.close}
            onClick={() => setOpen(false)}
            aria-label="关闭视频"
          >
            <span aria-hidden="true">×</span>
          </button>
          <div className={styles.stage}>
            <video
              ref={videoRef}
              src="/anniversary/500days.mp4"
              controls
              autoPlay
              playsInline
              preload="metadata"
              className={styles.video}
              onClick={(e) => e.stopPropagation()}
            >
              你的浏览器不支持视频播放。
            </video>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
