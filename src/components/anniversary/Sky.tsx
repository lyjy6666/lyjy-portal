'use client';

import { useEffect, useRef } from 'react';
import styles from './Sky.module.css';

type Star = { x: number; y: number; r: number; d: number; a: number; p: number; s: number };
type Meteor = { x: number; y: number; vx: number; vy: number; born: number };

const METEOR_LIFE = 900;

/**
 * 固定在背后的星空：一层细网格、两团随章节变色的星云、一块会闪烁的星点画布，
 * 偶尔划过一颗流星。星点带轻微视差，滚动时越近的走得越快。
 * 「减少动效」时只画一帧静止的星点。
 */
export default function Sky() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const between = (a: number, b: number) => a + Math.random() * (b - a);

    let w = 0;
    let h = 0;
    let stars: Star[] = [];
    const meteors: Meteor[] = [];
    let nextMeteor = 3000;
    let raf = 0;
    let running = !document.hidden;

    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(Math.min(260, Math.max(70, (w * h) / 11000)));
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: between(0.3, 1.15),
        d: between(0.15, 1),
        a: between(0.35, 0.95),
        p: Math.random() * Math.PI * 2,
        s: between(0.4, 1.4),
      }));
    };

    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      const sy = reduce ? 0 : window.scrollY;

      ctx.fillStyle = '#e2ecff';
      for (const st of stars) {
        const tw = reduce ? 0.9 : 0.72 + 0.28 * Math.sin(t * 0.001 * st.s + st.p);
        const y = (((st.y - sy * st.d * 0.06) % h) + h) % h;
        ctx.globalAlpha = st.a * tw;
        ctx.beginPath();
        ctx.arc(st.x, y, st.r, 0, Math.PI * 2);
        ctx.fill();
        // 亮星带一圈很淡的光
        if (st.r > 1) {
          ctx.globalAlpha = st.a * tw * 0.1;
          ctx.beginPath();
          ctx.arc(st.x, y, st.r * 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (!reduce) {
        if (t > nextMeteor) {
          meteors.push({
            x: between(0.15, 0.9) * w,
            y: between(0, 0.22) * h,
            vx: between(460, 620),
            vy: between(170, 250),
            born: t,
          });
          nextMeteor = t + between(7000, 15000);
        }
        for (let i = meteors.length - 1; i >= 0; i--) {
          const m = meteors[i];
          const age = t - m.born;
          const k = age / METEOR_LIFE;
          if (k >= 1) {
            meteors.splice(i, 1);
            continue;
          }
          const x = m.x + (m.vx * age) / 1000;
          const y = m.y + (m.vy * age) / 1000;
          const len = 150;
          const nx = m.vx / Math.hypot(m.vx, m.vy);
          const ny = m.vy / Math.hypot(m.vx, m.vy);
          const g = ctx.createLinearGradient(x, y, x - nx * len, y - ny * len);
          g.addColorStop(0, `rgba(255, 255, 255, ${0.9 * Math.sin(k * Math.PI)})`);
          g.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.globalAlpha = 1;
          ctx.strokeStyle = g;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x - nx * len, y - ny * len);
          ctx.stroke();
        }
      }

      ctx.globalAlpha = 1;
    };

    const loop = (t: number) => {
      if (!running) return;
      draw(t);
      raf = requestAnimationFrame(loop);
    };

    const onResize = () => {
      resize();
      if (reduce) draw(0);
    };
    const onVisibility = () => {
      const next = !document.hidden;
      if (next === running) return;
      running = next;
      if (running) raf = requestAnimationFrame(loop);
    };

    resize();
    if (reduce) {
      draw(0);
    } else {
      raf = requestAnimationFrame(loop);
    }
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return (
    <div className={styles.sky} aria-hidden="true">
      <div className={styles.grid} />
      <div className={`${styles.nebula} ${styles.nebulaA}`} />
      <div className={`${styles.nebula} ${styles.nebulaB}`} />
      <canvas ref={ref} className={styles.stars} />
      <div className={styles.vignette} />
    </div>
  );
}
