/**
 * 500 天纪念日 · 数据层（唯一事实来源）
 *
 * 数字全部来自 36 份旧存档（《时间线.md》附录，逐条核对过磁盘）
 * 和站内更新记录（VersionDialog.tsx、影视站更新记录）。
 * 页面上的文案也都在这里：改内容只改这个文件。
 */

import { flattenServices } from './services';
import {
  ANNIVERSARY_DAY,
  ANNIVERSARY_OPEN_AT,
  CAPSULE_UNLOCK_DAY,
  MERGE_DAY,
  SITE_START,
  dayOffset,
} from './anniversaryDates';

export { ANNIVERSARY_DAY, ANNIVERSARY_OPEN_AT, CAPSULE_UNLOCK_DAY, MERGE_DAY, SITE_START };

/**
 * 总闸。只有显式设成 1 才开放——到点不会自动开放，由站主到时候推新版本控制。
 * 不设或设成 0，永远只显示筹备页。
 * 开放时刻（12-18 20:00）只用于倒计时展示，见 ANNIVERSARY_OPEN_AT。
 */
export const ANNIVERSARY_OPEN = process.env.NEXT_PUBLIC_ANNIVERSARY_OPEN === '1';

/** 该不该拿到完整纪念日：只看总闸。在服务器上按请求算 */
export function isAnniversaryOpen(): boolean {
  return ANNIVERSARY_OPEN;
}

/** 纪念日各页面共用的背景音乐：进星轨那一刻放起，跨页面不断，顶栏可以静音 */
export const MUSIC = {
  src: '/anniversary/music/t-chenxi-everyday.mp3',
  title: 'Everyday',
  artist: 'T-Chenxi',
};

/* ============================================================
   四条产品线
   ============================================================ */

export type LineId = 'home' | 'nav' | 'search' | 'tool';

export type Line = {
  id: LineId;
  name: string;
  color: string;
  /** 技术栈，给图例用 */
  tech: string;
  /** 给普通访客看的一句话 */
  blurb: string;
};

export const LINES: Line[] = [
  { id: 'home', name: '主页', color: '#38bdf8', tech: 'React + Vite + Tailwind', blurb: '最先有的那一页：一句名言、一首歌、几个入口。' },
  { id: 'nav', name: '导航', color: '#a78bfa', tech: 'Framer Motion + Recharts', blurb: '把所有去处的按钮排成一圈，想去哪儿点一下。' },
  { id: 'search', name: '搜索', color: '#34d399', tech: '带登录门的 SPA', blurb: '一个输入框，输什么就替你去哪儿搜。' },
  { id: 'tool', name: '工具', color: '#fbbf24', tech: 'Next.js 家族', blurb: '作业、番茄钟、格式转换这些真要干活的东西。' },
];

export const LINE: Record<LineId, Line> = Object.fromEntries(LINES.map((l) => [l.id, l])) as Record<LineId, Line>;

/* ============================================================
   36 份存档（按时间正序）
   files = 压缩包内的文件 + 目录条目数，含依赖包
   ============================================================ */

export type Snapshot = {
  id: string;
  date: string;
  /** 档案里的原始文件夹名 */
  name: string;
  /** 页面上显示的名字 */
  label: string;
  line: LineId;
  files: number;
  note?: string;
  /** 可运行快照，对应 public/versions/<id>/index.html */
  dist?: string;
};

export type Playable = Snapshot & { dist: string };

export const SNAPSHOTS: Snapshot[] = [
  { id: 'v8.4', date: '2025-08-04', name: '主页8.4', label: '主页 8.4', line: 'home', files: 12206, note: '起点', dist: '/versions/v8.4/index.html' },
  { id: 'v8.6-home', date: '2025-08-06', name: '8.6更新，主页', label: '主页 8.6', line: 'home', files: 12205, dist: '/versions/v8.6-home/index.html' },
  { id: 'v8.6-search', date: '2025-08-06', name: '搜索页8.6', label: '搜索 8.6', line: 'search', files: 9883, note: '第二条线', dist: '/versions/v8.6-search/index.html' },
  { id: 'v8.10-nav', date: '2025-08-10', name: '导航页8.10', label: '导航 8.10', line: 'nav', files: 9884, note: '第三条线', dist: '/versions/v8.10-nav/index.html' },
  { id: 'v8.10-search', date: '2025-08-10', name: '搜索页8.10', label: '搜索 8.10', line: 'search', files: 9883, dist: '/versions/v8.10-search/index.html' },
  { id: 'v8.11-home', date: '2025-08-11', name: '主页8.11', label: '主页 8.11', line: 'home', files: 12206, dist: '/versions/v8.11-home/index.html' },
  { id: 'v8.23-nav', date: '2025-08-23', name: '导航页8.23', label: '导航 8.23', line: 'nav', files: 9883, dist: '/versions/v8.23-nav/index.html' },
  { id: 'v8.23plus-nav', date: '2025-08-23', name: '导航页8.23+', label: '导航 8.23+', line: 'nav', files: 9884, note: '当日返工', dist: '/versions/v8.23plus-nav/index.html' },
  { id: 'v8.27-home', date: '2025-08-27', name: '8.27主页', label: '主页 8.27', line: 'home', files: 12211, note: '2025 收官', dist: '/versions/v8.27-home/index.html' },
  { id: 'v8.27-nav', date: '2025-08-27', name: '8.27导航页', label: '导航 8.27', line: 'nav', files: 9885, dist: '/versions/v8.27-nav/index.html' },
  { id: 'v8.27-search', date: '2025-08-27', name: '8.27搜索页', label: '搜索 8.27', line: 'search', files: 9883, dist: '/versions/v8.27-search/index.html' },
  { id: 'v1.29-home', date: '2026-01-29', name: '1.29主页', label: '主页 1.29', line: 'home', files: 37, note: '纯源码' },
  { id: 'v1.29-home-new', date: '2026-01-29', name: '1.29主页新', label: '主页 1.29 新', line: 'home', files: 12153, note: '回归', dist: '/versions/v1.29-home/index.html' },
  { id: 'v1.29-nav', date: '2026-01-29', name: '1.29导航', label: '导航 1.29', line: 'nav', files: 27, note: '纯源码' },
  { id: 'v1.29-search', date: '2026-01-29', name: '1.29搜索', label: '搜索 1.29', line: 'search', files: 25, note: '纯源码' },
  { id: 'v1.30-homework', date: '2026-01-30', name: '1.30作业', label: '作业管理 1.30', line: 'tool', files: 107, note: '工具线雏形' },
  { id: 'v1.30-homework-new', date: '2026-01-30', name: '1.30作业 新', label: '作业管理 1.30 新', line: 'tool', files: 109 },
  { id: 'v1.30-convert', date: '2026-01-30', name: '1.30转换', label: '格式转换 1.30', line: 'tool', files: 100 },
  { id: 'v1.30-nav', date: '2026-01-30', name: '1.30导航', label: '导航 1.30', line: 'nav', files: 28 },
  { id: 'v2.5-nav', date: '2026-02-05', name: '2.5导航', label: '导航 2.5', line: 'nav', files: 28 },
  { id: 'v2.28-nav', date: '2026-02-28', name: '2.28导航页', label: '导航 2.28', line: 'nav', files: 29 },
  { id: 'v3.1-nav', date: '2026-03-01', name: '3.1导航页', label: '导航 3.1', line: 'nav', files: 30 },
  { id: 'v3.11-search', date: '2026-03-11', name: '3.11搜索', label: '搜索 3.11', line: 'search', files: 34 },
  { id: 'v3.14-home', date: '2026-03-14', name: '3.14主页', label: '主页 3.14', line: 'home', files: 52 },
  { id: 'v3.14-home2', date: '2026-03-14', name: '3.14主页2', label: '主页 3.14（二）', line: 'home', files: 52 },
  { id: 'v3.21-home', date: '2026-03-21', name: '3.21主页', label: '主页 3.21', line: 'home', files: 69 },
  { id: 'v3.21-tool', date: '2026-03-21', name: '3.21工具', label: '工具 3.21', line: 'tool', files: 102 },
  { id: 'v3.28-home', date: '2026-03-28', name: '3.28主页', label: '主页 3.28', line: 'home', files: 71 },
  { id: 'v4.1-home', date: '2026-04-01', name: '4.1主页', label: '主页 4.1', line: 'home', files: 75 },
  { id: 'v5.30-home', date: '2026-05-30', name: '5.30主页', label: '主页 5.30', line: 'home', files: 41263, note: '主页线最大存档', dist: '/versions/v5.30-home/index.html' },
  { id: 'v6.5-nav', date: '2026-06-05', name: '6.5导航页', label: '导航 6.5', line: 'nav', files: 31282 },
  { id: 'v6.5-search', date: '2026-06-05', name: '6.5搜索页', label: '搜索 6.5', line: 'search', files: 31912 },
  { id: 'v6.5-homework', date: '2026-06-05', name: '6.5作业', label: '作业管理 6.5', line: 'tool', files: 386231, note: 'Supabase 后端' },
  { id: 'v6.5-convert', date: '2026-06-05', name: '6.5格式转换工具箱', label: '格式转换工具箱 6.5', line: 'tool', files: 332421 },
  { id: 'v6.5-pomodoro', date: '2026-06-05', name: '6.5番茄钟', label: '番茄钟 6.5', line: 'tool', files: 316627 },
  { id: 'v6.5-tts', date: '2026-06-05', name: '6.5语音朗读', label: '语音朗读 6.5', line: 'tool', files: 314728, note: '带访问验证' },
];

/** 还能打开的旧存档 */
export const PLAYABLE: Playable[] = SNAPSHOTS.filter((s): s is Playable => Boolean(s.dist));

/** 海报图：由 scripts/shoot-anniversary.mjs 生成 */
export const posterOf = (id: string, size: 'full' | 'thumb' = 'full') =>
  `/anniversary/posters/${id}${size === 'thumb' ? '@640' : ''}.webp`;

/* ============================================================
   由存档推导出来的数字（不要手写）
   ============================================================ */

const on = (date: string) => SNAPSHOTS.filter((s) => s.date === date);
const between = (after: string, before: string) =>
  SNAPSHOTS.filter((s) => s.date > after && s.date < before);

/**
 * 纪念日（2026-12-18）之后才加的入口。
 * 纪念日页面讲的是那一天的门户，故事和视频里说的「23 个入口」也是那天的数，所以这里不数它们；
 * 首页的圆环照常数全部。以后再加入口、anniversary.test.ts 提醒你的时候，把 id 记到这里就行。
 */
const AFTER_ANNIVERSARY = new Set(['music', 'gd-english-speaking']);

/** 纪念日那天的入口清单。纪念日页面上的圆环画的就是这一份，和下面的 services 同源 */
export const ANNIVERSARY_SERVICES = flattenServices().filter((service) => !AFTER_ANNIVERSARY.has(service.id));

export const ARCHIVE = {
  snapshots: SNAPSHOTS.length,
  playable: PLAYABLE.length,
  /** 全部存档的条目数之和，绝大多数是依赖包 */
  files: SNAPSHOTS.reduce((n, s) => n + s.files, 0),
  lines: LINES.length,
  /** 纪念日那天的入口数：直接数 services.ts，去掉纪念日之后才加的 */
  services: ANNIVERSARY_SERVICES.length,
};

export const STORY_FACTS = {
  /** 2025 年 8 月的存档数 */
  august: SNAPSHOTS.filter((s) => s.date.startsWith('2025-08')).length,
  /** 2025 年最后一份存档到回归之间隔了多少天 */
  gapDays: dayOffset('2026-01-29') - dayOffset('2025-08-27'),
  /** 1 月 30 日之后、6 月 5 日之前的存档数 */
  spring: between('2026-01-30', '2026-06-05').length,
  /** 2026-06-05 同一天产出的项目 */
  burst: on('2026-06-05'),
  mergeDays: dayOffset(MERGE_DAY),
  totalDays: dayOffset(ANNIVERSARY_DAY),
};

/* ============================================================
   星轨七步：一条线从第一天走到今天
   ============================================================ */

export type StepId = 'origin' | 'lines' | 'gap' | 'return' | 'burst' | 'merge' | 'ring';

export type Step = {
  id: StepId;
  kicker: string;
  /** 这一步覆盖的时间段，进度轨上的日期在这段范围里走 */
  date: string;
  to: string;
  /** 标题里的 \n 是手动断行，按词断、不按字数断 */
  title: string;
  lead: string;
};

export const STEPS: Step[] = [
  {
    id: 'origin', kicker: '起点', date: '2025-08-04', to: '2025-08-06',
    title: '一台电脑，\n一个主页。',
    lead: '「主页8.4」是档案里的第一份存档。雪山背景、一句名言、七个入口——右上角的天气从第一天起就是「获取失败：未知错误」。',
  },
  {
    id: 'lines', kicker: '三条线', date: '2025-08-06', to: '2025-08-27',
    title: '23 天里，\n三条线一起跑。',
    lead: `第二天多了一个搜索页，第六天导航页出现。主页、搜索、导航各自开发、各自部署，那时还没有「门户」这个概念。8 月 27 日三件套同时存档，第一个月一共留下 ${STORY_FACTS.august} 份存档。`,
  },
  {
    id: 'gap', kicker: '空窗', date: '2025-08-27', to: '2026-01-29',
    title: `然后，\n安静了 ${STORY_FACTS.gapDays} 天。`,
    lead: '2025 年 8 月底到 2026 年 1 月底，档案里没有任何存档。这一段没有代码，但也是 500 天的一部分。',
  },
  {
    id: 'return', kicker: '回归', date: '2026-01-29', to: '2026-06-05',
    title: '1 月 29 日，\n回来了。',
    lead: `一天之内四个存档。第二天，工具线冒出第一个雏形。之后的四个月里，四条线又断断续续留下 ${STORY_FACTS.spring} 份存档。`,
  },
  {
    id: 'burst', kicker: '爆发', date: '2026-06-05', to: MERGE_DAY,
    title: '6 月 5 日，\n一天六个项目。',
    lead: '导航页、搜索页、作业管理、格式转换、番茄钟、语音朗读同日产出。工具线正式成型——也是合并前最后一次大爆发。',
  },
  {
    id: 'merge', kicker: '合并', date: MERGE_DAY, to: '2026-09-24',
    title: '四条线，\n并成一条。',
    lead: 'V4.0 上线：多站整合到单一域名。从这天起，不再有互相独立的版本存档。',
  },
  {
    id: 'ring', kicker: '现在', date: '2026-09-24', to: ANNIVERSARY_DAY,
    title: '从一条线，\n到一环星。',
    lead: `合并之后，门户自己开始长版本。入口从 17 个到 22 个，再到今天的 ${ARCHIVE.services} 个。`,
  },
];

/** 圆环的三次生长：节点数、版本、当时的节点颜色分类见 services.ts */
export const RING_STAGES = [
  { count: 17, version: 'V6.0', date: '2026-09-24', text: '银河圆环第一次展开，17 个节点像行星一样绕着中心转。' },
  { count: 22, version: 'V7.0', date: '2026-11-13', text: '作业 Pro、自动签到、AI 聊天、垂直管制，入口到了 22 个。' },
  { count: 23, version: 'V8.0', date: '2026-11-28', text: '天气页和 GitHub Picks 上线，入口到了 23 个。' },
];

/** 首页圆环的分类色，和 home/shared.tsx 的 accents 保持一致 */
export const CATEGORY_COLORS: Record<string, string> = {
  blue: '#9abafa', purple: '#c4b5fd', indigo: '#a5b4fc', cyan: '#93c5da',
  green: '#96c9ae', orange: '#e4bb8a', pink: '#deb1cd', red: '#e6a7ab', yellow: '#d9cd95',
};

/* ============================================================
   岁月的痕迹：每个旧版都留下了一些「已经不工作」的东西
   ============================================================ */

export type Trace = { title: string; text: string };

export const LINE_TRACE: Record<LineId, Trace> = {
  home: {
    title: '天气没有来',
    text: '右上角那句「获取失败：未知错误」，从第一天起就挂在那里。天气接口早就停了，这句话反而成了主页的一部分。',
  },
  nav: {
    title: '当年的热闹是算出来的',
    text: '30 天访问趋势是内置算法生成的模拟数据：主页 500–800、搜索页 400–700、作业系统 200–400。真正可信的数字，是这次 500 天才敢放出来的 36 个存档。',
  },
  search: {
    title: '背景图已经加载不出来',
    text: '当年铺满整屏的那张图，没有跟着代码一起留下来——剩下的是骨架、文字，和一块空出来的位置。',
  },
  tool: {
    title: '后端已经睡了',
    text: '作业系统连的 Supabase、语音朗读的访问验证，大多已经停服。页面还能打开，但提交按钮不会再有回应。',
  },
};

export const EXTRA_TRACES: Record<string, Trace[]> = {
  'v8.4': [
    {
      title: '一颗埋了 500 天的时间胶囊',
      text: '「时间胶囊」按钮的 href 是 #，从来没被启用过。它安安静静躺了 500 天，直到今天才被打开。',
    },
  ],
  'v8.27-home': [
    {
      title: '标签页还叫 project_template_react',
      text: '浏览器的标签标题一直是脚手架的默认名，直到 5.30 主页才改成「lyjy 的小站」。',
    },
  ],
  'v5.30-home': [
    {
      title: '名字终于写在了门上',
      text: '这一版把标签页改成了「lyjy 的小站」，也是主页线最大的存档——4.1 万个条目。',
    },
  ],
};

export function tracesFor(snapshot: { id: string; line: LineId }): Trace[] {
  return [LINE_TRACE[snapshot.line], ...(EXTRA_TRACES[snapshot.id] ?? [])];
}

/* ============================================================
   线上门户的七个版本（截图）
   ============================================================ */

export type PortalVersion = {
  id: string;
  label: string;
  date: string;
  /** 还活着的旧部署；现站的两个版本没有独立地址 */
  url?: string;
  note: string;
};

export const PORTAL_VERSIONS: PortalVersion[] = [
  { id: 'v3', label: 'V3.0', date: '2025', url: 'https://lyjyold.netlify.app/', note: '最早的门户，标签页还叫 project_template_react；如今只剩一片星空，内容已经加载不出来' },
  { id: 'v5', label: 'V5.0', date: '2026-07-11', url: 'https://6a6bfe856bfd6a00099eb6a5--lyjy.netlify.app/', note: '新增强力锁、城市深夜电台；列表布局' },
  { id: 'v6', label: 'V6.0', date: '2026-09-24', url: 'https://6add793d0bd0f3dfb0aeddcc--lyjy.netlify.app/', note: '银河圆环首次展开，17 个节点' },
  { id: 'v65', label: 'V6.5', date: '2026-10', url: 'https://6af0097eaeafc87fbd07e7eb--lyjy.netlify.app/', note: '搜索页与格式转换工具箱升级 Pro 版；新增校园助手、试卷批注' },
  { id: 'v7pre', label: 'V7.0 preview', date: '2026-11-07', url: 'https://6ae5ed883430536274ae289b--lyjy.netlify.app/', note: '四项上新，但默认仍是 V6.5，要尝鲜才解锁' },
  { id: 'v7', label: 'V7.0', date: '2026-11-13', note: '22 个入口、手机端适配；当时的线上部署已被后续版本覆盖' },
  { id: 'v8', label: 'V8.0', date: '2026-11-28', note: '天气页、四源对时、GitHub Picks，23 个入口' },
];

export const portalShot = (id: string, size: 'full' | 'thumb' = 'full') =>
  `/anniversary/portal/${id}${size === 'thumb' ? '@640' : ''}.webp`;

/* ============================================================
   最近这一个月：每一行都能点进去
   ============================================================ */

export type Release = {
  date: string;
  version: string;
  title: string;
  text: string;
  href: string;
  cta: string;
};

export const RELEASES: Release[] = [
  {
    date: '2026-11-13', version: 'V7.0',
    title: '一次上线五项',
    text: '作业 Pro、自动签到助手、AI 聊天、垂直管制，外加手机端访问体验优化。',
    href: '/homework/pro', cta: '打开作业 Pro',
  },
  {
    date: '2026-11-15', version: 'V7.5',
    title: '整站开始有光',
    text: '鼠标聚光灯、边缘流光、滚动显现——两天的功夫，整站从「能用」变成「好看」。',
    href: '/', cta: '去首页看',
  },
  {
    date: '2026-11-20', version: 'V7.8',
    title: '三个工具各自翻新',
    text: '番茄钟重做成 LYJY 自习室；工具箱长出 PDF 与图片加工；语音朗读修好了在线合成。',
    href: '/pomodoro', cta: '去自习室',
  },
  {
    date: '2026-11-22', version: 'V8.0 preview',
    title: '天气会自己弹出来',
    text: '进首页 1.5 秒后弹一张天气卡，说当前温度和一句提醒；还有一个完整的天气页。',
    href: '/weather', cta: '看天气',
  },
  {
    date: '2026-11-27', version: 'V8.0 preview Pro',
    title: 'GitHub Picks，和这枚倒计时',
    text: '效率工具里多了一个站主亲手挑的开源项目精选；首页也挂上了 500 天倒计时。',
    href: '/github-picks/index.html', cta: '去逛逛',
  },
  {
    date: '2026-12-04', version: '影视 V3.0',
    title: '影视资源换了整站皮肤',
    text: '深色玻璃风格、本地观看历史、线路实测标签——到目前为止最新的一次更新。',
    href: '/movie', cta: '去看片',
  },
];

/* ============================================================
   其余段落
   ============================================================ */

export const STORY = {
  hero: {
    lead: `500 天前，这里只有一个主页。\n现在是 ${ARCHIVE.services} 个入口、一座门户，和 ${ARCHIVE.snapshots} 份没舍得删的存档。`,
    stats: [
      { value: ARCHIVE.snapshots, label: '份存档' },
      { value: ARCHIVE.playable, label: '份还能打开' },
      { value: ARCHIVE.services, label: '个入口' },
    ],
  },
  /** 起点那扇窗上的就地标注：x / y 是相对画面的百分比 */
  originCallouts: [
    { x: 75.5, y: 30, title: '获取失败：未知错误', text: '天气接口停了，这句话挂了 500 天' },
    { x: 85, y: 58.4, title: '时间胶囊', text: 'href="#"，从没启用过' },
  ],
  recent: {
    kicker: '这一个月',
    title: '最后这一个月，长出来的东西最多。',
    lead: `从 V7.0 到今天，${RELEASES.length} 次更新。每一行都能点进去看。`,
  },
  capsule: {
    kicker: `建站两周年 · ${CAPSULE_UNLOCK_DAY.replaceAll('-', '.')}`,
    // 数字和「天」之间用不换行空格，窄屏上不会被拆成两行
    title: '一颗埋了 500\u00a0天的按钮。',
    lead: '主页8.4 上有个「时间胶囊」，点下去什么也不会发生——它从来没被启用过。现在它真的能用了：写一封信，封存到建站两周年那天再打开。',
  },
  ending: {
    lines: ['这不是一条增长曲线，', '是一个小站慢慢成为家的过程。'],
    note: `${ANNIVERSARY_DAY.replaceAll('-', '.')} · 建站 500 天`,
  },
  author: {
    kicker: '站主有话说',
    lines: [
      'AI 刚火起来那年，我抢到了扣子编程的体验名额。',
      '正巧刷到一条个人主页的视频，灵感就这么来了。',
      '这一做就是 500 天。工具换了一轮又一轮，模型一直在变，',
      '但最开始想做的那件事，没变过。',
      '后面还会继续探索 AI 和科技。',
      '我们两周年再见。',
    ],
  },
  truth: '页面上的每一个数字，都来自 36 份旧存档和站内的更新记录。',
};
