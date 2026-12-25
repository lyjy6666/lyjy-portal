'use client';

/**
 * 全站的提醒条（toast）。
 *
 * 默认在最上面居中。音乐页的手机版上，顶上是标题栏和搜索框、底下是底坞，
 * 提醒条放在底坞上方（手机 App 的习惯位置），不然一出来就盖住「LYJY 音乐 / 返回」。
 * 那个高度由音乐页写在 <html> 的 --lyjy-toast-bottom 上（有没有歌在放，底坞高低不一样）。
 * 其它页面、电脑上，都还在最上面。
 */
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Toaster } from 'sonner';
import { PHONE_RULE } from '@/features/music/phone';

export default function SiteToaster() {
  const pathname = usePathname();
  const [phone, setPhone] = useState(false);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const media = window.matchMedia(PHONE_RULE);
    const sync = () => setPhone(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  // 音乐页在「曜石」皮肤下整页是深色：提醒条也跟着用深色的（皮肤写在 <html data-music-skin> 上，换的时候会变）
  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setDark(root.dataset.musicSkin === 'obsidian');
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['data-music-skin'] });
    return () => observer.disconnect();
  }, []);

  const isMusic = Boolean(pathname?.startsWith('/music'));
  const aboveDock = phone && isMusic;
  const bottom = 'var(--lyjy-toast-bottom, 5rem)';

  return (
    <Toaster
      position={aboveDock ? 'bottom-center' : 'top-center'}
      offset={aboveDock ? { bottom } : undefined}
      mobileOffset={aboveDock ? { bottom } : undefined}
      // 只在音乐页上跟着皮肤走：从音乐页返回首页以后 <html> 上还留着那个皮肤标记
      theme={dark && isMusic ? 'dark' : 'light'}
      richColors
      closeButton
    />
  );
}
