import type { Metadata } from 'next';
import PlannerPage from '@/features/homework-pro/ui/pages/PlannerPage';
import '@/features/homework-pro/skins/tokens.css';
import '@/features/homework-pro/skins/pro.css';
// 澄澈玻璃的规则必须排在 pro.css 之后：同等权重的通用规则靠先后顺序让路
import '@/features/homework-pro/skins/clear.css';

export const metadata: Metadata = {
  title: 'AI 智能排期 · 澄澈玻璃 | 作业管理系统 Pro',
  description: '澄澈玻璃外观下的 AI 智能排期：按年级、薄弱项与作业内容估算用时，自动把作业均衡分配到每一天。',
};

/** 澄澈玻璃那一页的智能排期（排期草稿和 /homework/pro/planner 是同一份） */
export default function HomeworkProGlassPlannerPage() {
  return <PlannerPage variant="glass" />;
}
