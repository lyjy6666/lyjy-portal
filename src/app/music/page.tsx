import type { Metadata } from 'next';
import MusicApp from '@/features/music/MusicApp';
import { SKIN_BOOT } from '@/features/music/skin';

/** 导航首页上的入口叫「免费音乐」，站内的名字是「LYJY 音乐」 */
export const metadata: Metadata = {
  title: 'LYJY 音乐',
};

/**
 * LYJY 音乐。页面逻辑都在 MusicApp 里（搜索、队列、歌词、收藏、歌单），音源都走 /api/music/*。
 *
 * 页面有「天光」「曜石」两套皮肤。上面那一小段脚本在页面内容出来之前先把上次的皮肤写到 <html> 上，
 * 这样深色的用户打开时不会先闪一下浅色。
 */
export default function MusicPage() {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-before-interactive-script-outside-document -- 只读 localStorage，不依赖任何库 */}
      <script dangerouslySetInnerHTML={{ __html: SKIN_BOOT }} />
      <MusicApp />
    </>
  );
}
