import type { Metadata } from 'next';
import { StudyRoom } from '@/features/studyroom/components/StudyRoom';

export const metadata: Metadata = {
  title: '番茄钟·自习室',
  description: '番茄钟·自习室：专注计时、今日计划、白噪音与专注记录。',
};

export default function PomodoroPage() {
  return <StudyRoom />;
}
