import type { Metadata } from 'next';
import { ProProvider } from '@/features/homework-pro/hooks/ProContext';
import NewHome from '@/features/homework-pro/new/NewHome';
// 功能组件依赖的基础样式 + 主题变量（含 diffuse）+ 新版补充样式
import '@/features/homework-pro/skins/tokens.css';
import '@/features/homework-pro/skins/pro.css';
import '@/features/homework-pro/new/new.css';

export const metadata: Metadata = {
  title: 'LYJY 作业管理系统 · 新版',
  description: '全新重构的作业工作台：弥散渐变、点阵数字、时间轴联动。',
};

export default function HomeworkProNewPage() {
  return (
    <ProProvider>
      <NewHome />
    </ProProvider>
  );
}
