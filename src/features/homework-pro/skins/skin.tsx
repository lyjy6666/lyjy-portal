'use client';

import {
  createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode,
} from 'react';
import type { SkinId } from '../core/types';
import { readScoped, writeScoped, KEYS } from '../core/storage';
import { SKIN_FONTS } from './fonts';
import { SKIN_META } from './theme';

// 统一再导出，供方案选择器与设置面板引用
export { SKIN_META, SKIN_ORDER, THEME_META, THEME_ORDER, LAYOUT_META, LAYOUT_ORDER } from './theme';
export type { ThemeId, LayoutId } from './theme';

/**
 * 主题上下文。
 *
 * 三套皮肤（手账纸感 / 黑白科技 / 明快俏皮）是三种**设计语言**（字体、形态、空间节奏、
 * 装饰语言都不同），由 skins/tokens.css 的 CSS 变量 + pro.css 的主题专属类驱动。
 *
 * 第四套「澄澈玻璃」不在这三套里切换：它是单独的一页 /homework/pro/glass，
 * 同一个 Provider 传 variant="glass"，样式在 clear.css。
 * 两个页面用的是同一份作业数据（同一个 ProProvider、同一套按账号隔离的存储），
 * 但外观各记各的：这边记的是 skin，那边记的是液态玻璃的通透程度。
 *
 * 作用域隔离：只写 [data-theme] / [data-theme='x']，绝不写 :root/body/*。
 * globals.css 的 @theme inline 用 var(--background) 引用而非拷贝，
 * 覆盖同名变量即可让 Tailwind 工具类在子树内生效，其它页面零影响。
 * ProPortalHost 挂在 body 上也带 data-theme，弹层变量不会丢。
 */

export type SkinVariant = 'pro' | 'glass';

/** 原来的工作台和澄澈玻璃各在一页；页面里互相跳转时要跳到同一套外观下的那一页 */
export const PRO_HOME = '/homework/pro';
export const GLASS_HOME = '/homework/pro/glass';

/**
 * 液态玻璃的通透程度（只有澄澈玻璃用得上）：
 *   clear 清透（默认，看得到底） / soft 柔雾（底色更实一些）/ solid 实底（完全不透，也不做模糊）。
 * 「实底」就是系统要求「降低透明度」时自动退回去的样子，这里让用户可以自己选。
 */
export type GlassLevel = 'clear' | 'soft' | 'solid';
const GLASS_LEVELS: readonly GlassLevel[] = ['clear', 'soft', 'solid'];

type SkinValue = {
  skin: SkinId;
  setSkin: (s: SkinId) => void;
  motion: boolean;
  /** 澄澈玻璃的通透程度（另外三套皮肤下恒为 clear） */
  glass: GlassLevel;
  setGlass: (g: GlassLevel) => void;
  /** 这一页的工作台在哪：/homework/pro 或 /homework/pro/glass */
  home: string;
  /** Radix Portal 容器（挂在 body 上、自带 data-theme） */
  portalEl: HTMLElement | null;
};

const SkinContext = createContext<SkinValue>({
  skin: 'journal', setSkin: () => {}, motion: true, glass: 'clear', setGlass: () => {},
  home: PRO_HOME, portalEl: null,
});

export function useSkin(): SkinValue { return useContext(SkinContext); }
export const useTheme = useSkin;

/** 这一页的工作台地址：跳 AI 问答、智能排期、返回工作台时用它拼，别写死 /homework/pro */
export function useProHome(): string { return useSkin().home; }

export function SkinProvider({
  children, uid, variant = 'pro',
}: { children: ReactNode; uid: number | string; variant?: SkinVariant }) {
  const [skin, setSkinState] = useState<SkinId>('journal');
  const [motion, setMotion] = useState(true);
  const [glass, setGlassState] = useState<GlassLevel>('clear');
  const [portalEl, setPortalEl] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (variant === 'glass') {
      // 澄澈玻璃只记通透程度，不读也不写上面那三套皮肤的 skin
      const savedGlass = readScoped<string>(uid, KEYS.clearGlass, 'clear');
      setGlassState(GLASS_LEVELS.find((g) => g === savedGlass) ?? 'clear');
      return;
    }
    // ② 极简晨白已下线，原位置换成黑白科技；老账号选了 ② 直接落到新 ②
    const saved = readScoped<string>(uid, KEYS.skin, 'journal');
    // 澄澈玻璃搬到单独的一页去了，这里不再认它：存着它的账号回到默认的手账纸感
    const effective = saved === 'clarity' ? 'tech' : saved === 'clear' ? 'journal' : saved;
    let next: SkinId = effective in SKIN_META && effective !== 'clear' ? (effective as SkinId) : 'journal';
    if (effective !== saved || !(effective in SKIN_META)) writeScoped(uid, KEYS.skin, next);
    // 一次性重置到新默认主题（① 手账纸感）：用户要求默认换成这一套。
    // skinV2 是上一轮重置用过的标志，老账号已经写过，所以这里必须用 skinV3。
    if (!readScoped<boolean>(uid, 'skinV3', false)) {
      next = 'journal';
      writeScoped(uid, 'skinV3', true);
      writeScoped(uid, KEYS.skin, 'journal');
    }
    setSkinState(next);
  }, [uid, variant]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setMotion(!mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // ProPortalHost：Radix 弹层默认挂 document.body，会脱离 [data-theme] 子树丢变量
  useEffect(() => {
    const el = document.createElement('div');
    el.setAttribute('data-hw-portal', '');
    el.className = SKIN_FONTS.portalClass;
    document.body.appendChild(el);
    setPortalEl(el);
    return () => { el.remove(); };
  }, []);

  // 澄澈玻璃这一页始终是 clear；其余页面用的是账号自己选的那套皮肤
  const current: SkinId = variant === 'glass' ? 'clear' : skin;
  const home = variant === 'glass' ? GLASS_HOME : PRO_HOME;

  useEffect(() => {
    portalEl?.setAttribute('data-theme', current);
    // 弹层的宿主和页面根节点带同样的标记，弹窗里的玻璃才和页面上一个样
    if (variant === 'glass') portalEl?.setAttribute('data-cl-glass', glass);
    else portalEl?.removeAttribute('data-cl-glass');
  }, [portalEl, current, variant, glass]);

  // 澄澈玻璃：液态玻璃控件上的追光，和点完成钮时绽开的星芒。
  // 纯样式做不到（要知道指针落点、要区分「完成」和「取消完成」），所以只在整页挂一组监听。
  useEffect(() => {
    if (current !== 'clear') return;
    /** 液态玻璃的追光：记下指针在控件里的位置，clear.css 里的 --mx / --my 会用到 */
    const track = (event: PointerEvent) => {
      const el = event.target instanceof Element ? event.target.closest<HTMLElement>('.hw-btn, .hw-nav-item') : null;
      if (!el) return;
      const box = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${event.clientX - box.left}px`);
      el.style.setProperty('--my', `${event.clientY - box.top}px`);
    };
    // 点的是没完成的作业才放星芒；标记只挂 0.6 秒
    let bursted: HTMLElement | null = null;
    let burstTimer = 0;
    const burst = (event: MouseEvent) => {
      const done = event.target instanceof Element
        ? event.target.closest<HTMLElement>('.hw-row button[aria-label^="标记为"]')
        : null;
      if (!done || done.closest('[data-completed]')?.getAttribute('data-completed') === 'true') return;
      window.clearTimeout(burstTimer);
      bursted?.classList.remove('is-burst');
      // 强制重排一次，连续点两个作业时动画才能重新播放
      done.getBoundingClientRect();
      done.classList.add('is-burst');
      bursted = done;
      burstTimer = window.setTimeout(() => done.classList.remove('is-burst'), 600);
    };
    document.addEventListener('pointermove', track, { passive: true });
    document.addEventListener('pointerdown', track, { passive: true });
    document.addEventListener('click', burst);
    return () => {
      document.removeEventListener('pointermove', track);
      document.removeEventListener('pointerdown', track);
      document.removeEventListener('click', burst);
      window.clearTimeout(burstTimer);
      bursted?.classList.remove('is-burst');
    };
  }, [current]);

  const setSkin = useCallback((next: SkinId) => {
    // 澄澈玻璃是固定的一页，不参与换肤
    if (variant === 'glass') return;
    setSkinState(next);
    writeScoped(uid, KEYS.skin, next);
  }, [uid, variant]);

  const setGlass = useCallback((next: GlassLevel) => {
    setGlassState(next);
    writeScoped(uid, KEYS.clearGlass, next);
  }, [uid]);

  const value = useMemo<SkinValue>(
    () => ({ skin: current, setSkin, motion, glass, setGlass, home, portalEl }),
    [current, setSkin, motion, glass, setGlass, home, portalEl],
  );

  return (
    <SkinContext.Provider value={value}>
      <div
        data-theme={current}
        data-cl-glass={variant === 'glass' ? glass : undefined}
        className={`hw-root ${SKIN_FONTS.portalClass}`}
        // 只设颜色；用 background 简写会把主题渐变重置掉
        style={{ backgroundColor: 'var(--background)', color: 'var(--foreground)' }}
      >
        {children}
      </div>
    </SkinContext.Provider>
  );
}

/** 传给 shadcn 弹层组件的 portalContainer */
export function usePortalContainer(): HTMLElement | null {
  return useSkin().portalEl;
}
