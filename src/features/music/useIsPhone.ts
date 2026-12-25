'use client';

/**
 * 现在是不是手机宽度。和样式里的断点用同一个条件（max-width: 639px）。
 * 页面刚打开时先按 false 渲染（和服务器渲染一致），挂载后立刻对上真实宽度。
 */
import { useEffect, useState } from 'react';

export const PHONE_QUERY = '(max-width: 639px)';

export function useIsPhone(): boolean {
  const [phone, setPhone] = useState(false);

  useEffect(() => {
    const media = window.matchMedia(PHONE_QUERY);
    const sync = () => setPhone(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  return phone;
}
