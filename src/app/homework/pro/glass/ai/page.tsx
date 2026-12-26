import AiChatApp from '@/features/homework-pro/ui/features/AiChatPage';
// 每个 Pro 独立路由都要自己引入换肤样式，否则会退化成纯文字界面
import '@/features/homework-pro/skins/tokens.css';
import '@/features/homework-pro/skins/pro.css';
// 澄澈玻璃的规则必须排在 pro.css 之后：同等权重的通用规则靠先后顺序让路
import '@/features/homework-pro/skins/clear.css';

export const metadata = {
  title: 'AI 问答 · 澄澈玻璃 | 作业管理系统 Pro',
  description: '澄澈玻璃外观下的 AI 问答：历史会话和 Pro 版互通。',
};

/** 澄澈玻璃那一页的 AI 问答（会话记录和 /homework/pro/ai 是同一份） */
export default function HomeworkProGlassAiPage() {
  return <AiChatApp variant="glass" />;
}
