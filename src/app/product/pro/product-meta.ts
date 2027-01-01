import {
  Bot,
  Boxes,
  CalendarCheck2,
  Globe2,
  GraduationCap,
  LockKeyhole,
  PackageX,
  PenLine,
  SlidersHorizontal,
  type LucideIcon,
} from 'lucide-react';
import type { Product } from '@/data/products';

export type ProductCategoryId = 'all' | 'system' | 'study' | 'productivity' | 'ai';

export const PRODUCT_CATEGORIES: { id: ProductCategoryId; name: string; hint: string }[] = [
  { id: 'all', name: '全部产品', hint: '完整产品库' },
  { id: 'system', name: '系统工具', hint: '调校与安全' },
  { id: 'study', name: '学习教学', hint: '课堂与批注' },
  { id: 'productivity', name: '效率自动化', hint: '把重复交给机器' },
  { id: 'ai', name: 'AI 工具', hint: '多模型工作台' },
];

const CATEGORY_BY_SLUG: Record<string, Exclude<ProductCategoryId, 'all'>> = {
  qianglilock: 'system',
  'windows-toolbox': 'system',
  'windows-tool-web': 'system',
  'campus-assistant': 'study',
  papermark: 'study',
  'auto-checkin': 'productivity',
  'toolbox-desktop': 'productivity',
  aichat: 'ai',
};

const ICON_BY_SLUG: Record<string, LucideIcon> = {
  qianglilock: LockKeyhole,
  'windows-toolbox': SlidersHorizontal,
  'windows-tool-web': Globe2,
  'campus-assistant': GraduationCap,
  papermark: PenLine,
  'auto-checkin': CalendarCheck2,
  'toolbox-desktop': PackageX,
  aichat: Bot,
};

export const PRODUCT_ACCENTS: Record<string, { main: string; soft: string; ink: string }> = {
  blue: { main: '#60a5fa', soft: 'rgba(96,165,250,.16)', ink: '#bfdbfe' },
  purple: { main: '#c084fc', soft: 'rgba(192,132,252,.16)', ink: '#e9d5ff' },
  cyan: { main: '#22d3ee', soft: 'rgba(34,211,238,.15)', ink: '#cffafe' },
  green: { main: '#4ade80', soft: 'rgba(74,222,128,.15)', ink: '#dcfce7' },
  orange: { main: '#fb923c', soft: 'rgba(251,146,60,.15)', ink: '#ffedd5' },
  pink: { main: '#f472b6', soft: 'rgba(244,114,182,.15)', ink: '#fce7f3' },
};

export function categoryOf(product: Product): Exclude<ProductCategoryId, 'all'> {
  return CATEGORY_BY_SLUG[product.slug] ?? 'productivity';
}

export function categoryName(product: Product): string {
  return PRODUCT_CATEGORIES.find((item) => item.id === categoryOf(product))?.name ?? '效率自动化';
}

export function productIcon(product: Product): LucideIcon {
  return ICON_BY_SLUG[product.slug] ?? Boxes;
}

export function productAccent(product: Product) {
  return PRODUCT_ACCENTS[product.color] ?? PRODUCT_ACCENTS.blue;
}

export function formatBytes(bytes?: number): string | null {
  if (!bytes) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

export function productStatus(product: Product): { label: string; tone: 'live' | 'offline' } {
  return product.offline
    ? { label: '已下线', tone: 'offline' }
    : { label: '可下载', tone: 'live' };
}

export const PREVIEW_COPY: Record<string, { title: string; desc: string; points: string[] }> = {
  lock: {
    title: '锁屏期间，干扰进不来',
    desc: '锁定后整个桌面被覆盖，任务切换与关闭窗口的快捷键一并禁用，屏幕 30 秒后自动变暗。倒计时归零才自动解锁。',
    points: ['多档时长：2 分钟到 5 小时', '3 次临时操作机会，每次 20 秒', '不写注册表，退出即还原'],
  },
  wpf: {
    title: '十个板块，一项一个开关',
    desc: '左侧是主页总览、性能优化、隐私防护、界面定制、网络优化、磁盘清理、游戏模式、系统修复、高级工具、软件设置十个板块，右侧是当前板块的开关列表。每项改动前都会先记录系统原始状态，改坏了可以单独还原。',
    points: ['十类调校集中在侧边栏', '每项独立回滚，全程有日志', '高危操作会二次确认'],
  },
  browser: {
    title: '144 项功能，每项都能还原',
    desc: '界面是「模块 + 功能卡片」的结构：左边选模块，右边是一列开关，每项都标了风险等级（安全 / 谨慎 / 高危）。功能定义里同时写了应用与还原两段脚本，所以任何一项改错了都能单独退回。',
    points: ['12 个模块、144 项功能', '安全 62 / 谨慎 62 / 高危 20', '高危项执行前二次确认'],
  },
};
