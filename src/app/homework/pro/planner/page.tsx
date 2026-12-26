import type { Metadata } from 'next';
import PlannerPage from '@/features/homework-pro/ui/pages/PlannerPage';
import '@/features/homework-pro/skins/tokens.css';
import '@/features/homework-pro/skins/pro.css';
// ④ 澄澈玻璃的规则必须排在 pro.css 之后：同等权重的通用规则靠先后顺序让路
import '@/features/homework-pro/skins/clear.css';

export const metadata: Metadata = {
  title: 'AI 智能排期 · 作业管理系统 Pro',
  description: '按年级、薄弱项与作业内容估算用时，自动把作业均衡分配到每一天。',
};

export default function HomeworkPlannerPage() {
  return <PlannerPage />;
}
