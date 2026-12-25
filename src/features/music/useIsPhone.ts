'use client';

/**
 * 是不是手机。条件在 phone.ts 里（样式、皮肤启动脚本用的是同一条）。
 * 页面是按电脑的样子输出的；手机上在浏览器画出第一帧之前就切过去，所以不会先闪一下电脑的排法。
 */
import { useEffect, useLayoutEffect, useState } from 'react';
import { PHONE_RULE } from './phone';

export const PHONE_QUERY = PHONE_RULE;

/** 服务器上没有 layout effect 之说，换成普通的 effect（那一侧反正不会真的跑） */
const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export function useIsPhone(): boolean {
  const [phone, setPhone] = useState(false);
  useIsomorphicLayoutEffect(() => {
    const media = window.matchMedia(PHONE_QUERY);
    const sync = () => setPhone(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);
  return phone;
}
