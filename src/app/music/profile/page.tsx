import type { Metadata } from 'next';
import MusicApp from '@/features/music/MusicApp';
import { SKIN_BOOT } from '@/features/music/skin';

/** 个人主页要登录才有；标题栏和搜索都还在，所以直接复用 /music 那一整套，只是打开时停在个人主页 */
export const metadata: Metadata = {
  title: '我的音乐主页',
};

export default function MusicProfilePage() {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-before-interactive-script-outside-document -- 只读 localStorage，不依赖任何库 */}
      <script dangerouslySetInnerHTML={{ __html: SKIN_BOOT }} />
      <MusicApp initialView="profile" />
    </>
  );
}
