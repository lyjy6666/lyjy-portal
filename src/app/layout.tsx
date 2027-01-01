import type { Metadata } from 'next';
import AnniversarySplash from '@/components/home/AnniversarySplash';
import InviteCodeDialog from '@/components/home/InviteCodeDialog';
import SiteToaster from '@/components/SiteToaster';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'LYJY 门户 | 工具箱导航',
    template: '%s | LYJY 门户',
  },
  description:
    'LYJY 门户 - 整合格式转换、搜索、作业管理、番茄钟、语音朗读、视频等工具于一体的统一入口',
  keywords: [
    'LYJY',
    '工具箱',
    '导航',
    '格式转换',
    '搜索',
    '作业管理',
    '番茄钟',
    '语音朗读',
  ],
  authors: [{ name: 'LYJY' }],
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // suppressHydrationWarning：免费音乐页在 hydration 之前会先往 <html> 上写上次的皮肤（data-music-skin），
    // 这是有意为之，免得深色皮肤的用户先闪一下浅色；React 只需要别把它当成不匹配来报
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        {/*
          FontAwesome 改为站内自托管：原先走 cdn.jsdelivr.net，该 CDN 在部分网络下
          直接连接失败（返回 000），会导致全站图标字体加载不出来，
          纯图标按钮（如播放器全屏）看起来就像「消失了」。
        */}
        <link rel="stylesheet" href="/vendor/fontawesome/css/all.min.css" />
      </head>
      <body className="antialiased">
        {children}
        {/* 500 天全屏提醒：挂在根布局，进任何页面都会弹 */}
        <AnniversarySplash />
        {/* 全站的提醒条：默认在最上面；音乐页的手机版上在底坞上方（见 SiteToaster） */}
        <SiteToaster />
        <InviteCodeDialog />
      </body>
    </html>
  );
}
