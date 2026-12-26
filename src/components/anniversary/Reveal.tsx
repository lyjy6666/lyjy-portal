'use client';

import { useRef, type CSSProperties, type ReactNode } from 'react';
import {
  motion,
  useInView,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';

const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

/** 进入视口后上浮、由虚变实。「减少动效」时直接显示。 */
export function Rise({
  children,
  delay = 0,
  y = 28,
  className = '',
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y, filter: 'blur(8px)' }}
      whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      viewport={{ once: true, margin: '0px 0px -12% 0px' }}
      transition={{ duration: 0.95, delay, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

const maskStyle: CSSProperties = {
  display: 'block',
  overflow: 'hidden',
  // 上下各留一点，免得把字的出头和落尾裁掉
  paddingBlock: '0.1em',
  marginBlock: '-0.1em',
};
const lineStyle: CSSProperties = { display: 'block', willChange: 'transform' };

/**
 * 逐行升起：文字用 \n 分行，每一行从遮罩里滑出来。
 * 注意检测的是外层容器——里面的行一开始在遮罩外面，「进入视口」的检测看不到它，
 * 等它自己进来就永远等不到了。
 */
export function Lines({
  text,
  className = '',
  delay = 0,
  stagger = 0.14,
}: {
  text: string;
  className?: string;
  delay?: number;
  stagger?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();
  const inView = useInView(ref, { once: true, margin: '0px 0px -10% 0px' });
  const show = inView || Boolean(reduce);
  return (
    <span ref={ref} className={className}>
      {text.split('\n').map((line, i) => (
        <span key={i} style={maskStyle}>
          <motion.span
            style={lineStyle}
            initial={false}
            animate={{ y: show ? '0%' : '110%' }}
            transition={reduce ? { duration: 0 } : { duration: 1.05, delay: delay + i * stagger, ease: EASE }}
          >
            {line}
          </motion.span>
        </span>
      ))}
    </span>
  );
}

/**
 * 随滚动揭开的一块画面：滚到哪揭到哪，里面的内容同时从 1.12 倍缩回原大。
 * 不是入场播放一次，而是跟着手指走，读的人掌握节奏。
 */
export function ClipReveal({
  children,
  className = '',
  radius = 16,
}: {
  children: ReactNode;
  className?: string;
  radius?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 96%', 'start 44%'] });
  const p = useSpring(scrollYProgress, { stiffness: 150, damping: 26, mass: 0.6 });
  const clipPath = useTransform(
    p,
    [0, 1],
    [`inset(100% 0 0 0 round ${radius}px)`, `inset(0% 0 0 0 round ${radius}px)`],
  );
  const scale = useTransform(p, [0, 1], [1.12, 1]);

  if (reduce) {
    return (
      <div ref={ref} className={className}>
        {children}
      </div>
    );
  }

  return (
    <motion.div ref={ref} className={className} style={{ clipPath, willChange: 'clip-path' }}>
      <motion.div style={{ scale, willChange: 'transform' }}>{children}</motion.div>
    </motion.div>
  );
}
