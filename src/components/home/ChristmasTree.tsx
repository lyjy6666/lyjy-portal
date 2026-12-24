'use client';

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import styles from './ChristmasTree.module.css';

/** 手动开关：只有部署环境设 NEXT_PUBLIC_CHRISTMAS_OPEN=1 才会出现 */
const CHRISTMAS_OPEN = process.env.NEXT_PUBLIC_CHRISTMAS_OPEN === '1';

const LIGHTS = [
  { x: 160, y: 76, color: '#fcd34d' },
  { x: 132, y: 126, color: '#7dd3fc' },
  { x: 190, y: 126, color: '#fda4af' },
  { x: 160, y: 154, color: '#6ee7b7' },
  { x: 108, y: 196, color: '#fcd34d' },
  { x: 206, y: 196, color: '#7dd3fc' },
  { x: 160, y: 216, color: '#fda4af' },
  { x: 88, y: 258, color: '#6ee7b7' },
  { x: 232, y: 258, color: '#fcd34d' },
  { x: 134, y: 272, color: '#7dd3fc' },
  { x: 186, y: 272, color: '#fda4af' },
  { x: 160, y: 286, color: '#6ee7b7' },
];

const SNOW = Array.from({ length: 18 }, (_, i) => ({
  left: (i * 37 + 11) % 100,
  delay: (i * 0.73) % 8,
  duration: 8 + (i % 5) * 1.6,
  size: 3 + (i % 3),
  opacity: 0.28 + (i % 4) * 0.12,
}));

export default function ChristmasTree() {
  const [open, setOpen] = useState(false);
  const [lit, setLit] = useState<number[]>([]);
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
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!enabled) return null;

  const toggleLight = (i: number) => {
    setLit((prev) => (prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i]));
  };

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
          <div className={styles.snow} aria-hidden="true">
            {SNOW.map((f, i) => (
              <span
                key={i}
                className={styles.flake}
                style={{
                  left: `${f.left}%`,
                  width: `${f.size}px`,
                  height: `${f.size}px`,
                  opacity: f.opacity,
                  animationDelay: `${f.delay}s`,
                  animationDuration: `${f.duration}s`,
                }}
              />
            ))}
          </div>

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
            <p className={styles.desc}>点亮树上的小灯，给这一年收个尾。</p>

            <div className={styles.treeWrap}>
              <svg
                viewBox="0 0 320 360"
                className={styles.treeSvg}
                role="img"
                aria-label="可点击点亮彩灯的圣诞树"
              >
                <ellipse cx="160" cy="332" rx="84" ry="12" fill="rgba(110,231,183,.12)" />
                <rect x="148" y="288" width="24" height="42" rx="6" fill="#7c5c43" />
                <path d="M160 32 236 150H84Z" fill="#14532d" stroke="rgba(110,231,183,.28)" strokeWidth="1.5" />
                <path d="M160 96 254 226H66Z" fill="#166534" stroke="rgba(110,231,183,.28)" strokeWidth="1.5" />
                <path d="M160 160 270 294H50Z" fill="#15803d" stroke="rgba(110,231,183,.28)" strokeWidth="1.5" />
                <circle cx="160" cy="28" r="9" fill="#fcd34d" />

                {LIGHTS.map((l, i) => {
                  const on = lit.includes(i);
                  return (
                    <g
                      key={i}
                      className={styles.light}
                      role="button"
                      tabIndex={0}
                      aria-label={`${on ? '熄灭' : '点亮'}第 ${i + 1} 盏灯`}
                      onClick={() => toggleLight(i)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleLight(i);
                        }
                      }}
                    >
                      <circle cx={l.x} cy={l.y} r="15" fill="transparent" />
                      <circle
                        cx={l.x}
                        cy={l.y}
                        r={on ? 12 : 7}
                        fill={l.color}
                        opacity={on ? 0.22 : 0}
                        className={styles.halo}
                      />
                      <circle
                        cx={l.x}
                        cy={l.y}
                        r={on ? 6.5 : 5}
                        fill={l.color}
                        opacity={on ? 1 : 0.48}
                        stroke={on ? 'rgba(255,255,255,.75)' : 'none'}
                        strokeWidth="1"
                      />
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className={styles.footer}>
              <span className={styles.count}>已点亮 {lit.length} / {LIGHTS.length}</span>
              <p className={styles.wish}>愿下一年，也继续做想做的事。我们两周年再见。</p>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
