import type { Metadata } from 'next';
import HomeworkProApp from '@/features/homework-pro/ui/HomeworkProApp';
// 换肤样式只作用于 [data-theme] 子树，不写 :root，不会污染首页 / 原版 /homework
import '@/features/homework-pro/skins/tokens.css';
import '@/features/homework-pro/skins/pro.css';
// 澄澈玻璃的规则必须排在 pro.css 之后：同等权重的通用规则靠先后顺序让路
import '@/features/homework-pro/skins/clear.css';

export const metadata: Metadata = {
  title: '作业管理系统 Pro · 澄澈玻璃',
  description: '作业管理系统 Pro 版的澄澈玻璃外观：天光底、毛玻璃卡片、液态玻璃控件；和 Pro 版共用同一份作业数据。',
};

/**
 * 澄澈玻璃是单独的一页：作业数据、设置都和 /homework/pro 互通，
 * 只有外观各记各的（这边不读那边的皮肤，那边也不读这边的通透程度）。
 */
export default function HomeworkProGlassPage() {
  return <HomeworkProApp variant="glass" />;
}
