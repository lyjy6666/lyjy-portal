/**
 * 500 天 · 方案 A / C 的数据层
 *
 * 独立于 anniversary.ts（相册方案），避免改动已完成的页面。
 * 事实来源：过去程序-500天整理/时间线.md 附录 36 条 + 站内版本记录。
 * dist 路径对应 public/versions/<id>/index.html（13 个可运行快照）。
 */

export const SITE_START = '2025-08-04';
export const ANNIVERSARY_DAY = '2026-12-18';

export const ARCHIVE_STATS = {
  snapshots: 36,
  playable: 13,
  services: 23,
  peakPerDay: 150000,
  maxSnapshot: 386231,
  lines: 4,
} as const;

export type SnapshotCategory = '主页' | '导航' | '搜索' | '工具';

export type Snapshot = {
  id: string;
  date: string;
  label: string;
  category: SnapshotCategory;
  files: number;
  note?: string;
  /** 可运行快照（相对站点根） */
  dist?: string;
};

export const SNAPSHOTS: Snapshot[] = [
  { id: 'v8.4', date: '2025-08-04', label: '主页8.4', category: '主页', files: 12206, note: '起点', dist: '/versions/v8.4/index.html' },
  { id: 'v8.6-home', date: '2025-08-06', label: '8.6更新，主页', category: '主页', files: 12205, dist: '/versions/v8.6-home/index.html' },
  { id: 'v8.6-search', date: '2025-08-06', label: '搜索页8.6', category: '搜索', files: 9883, note: '第二条线', dist: '/versions/v8.6-search/index.html' },
  { id: 'v8.10-nav', date: '2025-08-10', label: '导航页8.10', category: '导航', files: 9884, note: '第三条线', dist: '/versions/v8.10-nav/index.html' },
  { id: 'v8.10-search', date: '2025-08-10', label: '搜索页8.10', category: '搜索', files: 9883, dist: '/versions/v8.10-search/index.html' },
  { id: 'v8.11-home', date: '2025-08-11', label: '主页8.11', category: '主页', files: 12206, dist: '/versions/v8.11-home/index.html' },
  { id: 'v8.23-nav', date: '2025-08-23', label: '导航页8.23', category: '导航', files: 9883, dist: '/versions/v8.23-nav/index.html' },
  { id: 'v8.23plus-nav', date: '2025-08-23', label: '导航页8.23+', category: '导航', files: 9884, note: '当日加强版', dist: '/versions/v8.23plus-nav/index.html' },
  { id: 'v8.27-home', date: '2025-08-27', label: '8.27主页', category: '主页', files: 12211, note: '2025 收官', dist: '/versions/v8.27-home/index.html' },
  { id: 'v8.27-nav', date: '2025-08-27', label: '8.27导航页', category: '导航', files: 9885, dist: '/versions/v8.27-nav/index.html' },
  { id: 'v8.27-search', date: '2025-08-27', label: '8.27搜索页', category: '搜索', files: 9883, dist: '/versions/v8.27-search/index.html' },
  { id: 'v1.29-home', date: '2026-01-29', label: '1.29主页', category: '主页', files: 37, note: '纯源码存档' },
  { id: 'v1.29-home-new', date: '2026-01-29', label: '1.29主页新', category: '主页', files: 12153, note: '回归', dist: '/versions/v1.29-home/index.html' },
  { id: 'v1.29-nav', date: '2026-01-29', label: '1.29导航', category: '导航', files: 27 },
  { id: 'v1.29-search', date: '2026-01-29', label: '1.29搜索', category: '搜索', files: 25 },
  { id: 'v1.30-homework', date: '2026-01-30', label: '1.30作业', category: '工具', files: 107, note: '工具线雏形' },
  { id: 'v1.30-homework-new', date: '2026-01-30', label: '1.30作业 新', category: '工具', files: 109 },
  { id: 'v1.30-convert', date: '2026-01-30', label: '1.30转换', category: '工具', files: 100 },
  { id: 'v1.30-nav', date: '2026-01-30', label: '1.30导航', category: '导航', files: 28 },
  { id: 'v2.5-nav', date: '2026-02-05', label: '2.5导航', category: '导航', files: 28 },
  { id: 'v2.28-nav', date: '2026-02-28', label: '2.28导航页', category: '导航', files: 29 },
  { id: 'v3.1-nav', date: '2026-03-01', label: '3.1导航页', category: '导航', files: 30 },
  { id: 'v3.11-search', date: '2026-03-11', label: '3.11搜索', category: '搜索', files: 34 },
  { id: 'v3.14-home', date: '2026-03-14', label: '3.14主页', category: '主页', files: 52 },
  { id: 'v3.14-home2', date: '2026-03-14', label: '3.14主页2', category: '主页', files: 52 },
  { id: 'v3.21-home', date: '2026-03-21', label: '3.21主页', category: '主页', files: 69 },
  { id: 'v3.21-tool', date: '2026-03-21', label: '3.21工具', category: '工具', files: 102 },
  { id: 'v3.28-home', date: '2026-03-28', label: '3.28主页', category: '主页', files: 71 },
  { id: 'v4.1-home', date: '2026-04-01', label: '4.1主页', category: '主页', files: 75 },
  { id: 'v5.30-home', date: '2026-05-30', label: '5.30主页', category: '主页', files: 41263, note: '主页线最大存档', dist: '/versions/v5.30-home/index.html' },
  { id: 'v6.5-nav', date: '2026-06-05', label: '6.5导航页', category: '导航', files: 31282 },
  { id: 'v6.5-search', date: '2026-06-05', label: '6.5搜索页', category: '搜索', files: 31912 },
  { id: 'v6.5-homework', date: '2026-06-05', label: '6.5作业', category: '工具', files: 386231, note: 'Supabase 后端' },
  { id: 'v6.5-convert', date: '2026-06-05', label: '6.5格式转换工具箱', category: '工具', files: 332421 },
  { id: 'v6.5-pomodoro', date: '2026-06-05', label: '6.5番茄钟', category: '工具', files: 316627 },
  { id: 'v6.5-tts', date: '2026-06-05', label: '6.5语音朗读', category: '工具', files: 314728 },
];

export type MilestoneTag = '起点' | '诞生' | '空窗' | '回归' | '爆发' | '合并' | '打磨' | '上新' | '现在';

export type Milestone = {
  date: string;
  title: string;
  text: string;
  tag: MilestoneTag;
};

export const MILESTONES: Milestone[] = [
  { date: '2025-08-04', title: '一台电脑，一个主页', text: '「主页8.4」存档。那天产生了 15 万个文件，是档案期的单日峰值——绝大多数是依赖包，真正手写的只有几个页面。', tag: '起点' },
  { date: '2025-08-06', title: '第二天，多了一个搜索页', text: '三条线里的第二条诞生。主页与搜索页各自独立开发、独立部署，那时还没有「导航系统」这个概念。', tag: '诞生' },
  { date: '2025-08-10', title: '导航页出现，三条线凑齐', text: '导航页带着 Canvas 粒子动画和一套访问统计上线。散落的页面第一次有了「入口」的意义。', tag: '诞生' },
  { date: '2025-08-27', title: '2025 年的三件套收官', text: '主页、导航页、搜索页同时存档。当时没人知道，下一次存档要等到五个月后。', tag: '诞生' },
  { date: '2025-09', title: '空窗的五个月', text: '2025 年 9 月到 2026 年 1 月，档案里没有任何存档。这一段没有代码，但也是 500 天的一部分。', tag: '空窗' },
  { date: '2026-01-29', title: '回来了，一天四个存档', text: '主页、主页新、导航、搜索，一天之内全部重新存档。工具线的第一个雏形也开始出现。', tag: '回归' },
  { date: '2026-06-05', title: '一天，六个项目', text: '导航页、搜索页、作业管理、格式转换、番茄钟、语音朗读同日产出。工具线正式成型，也是合并前最后一次大爆发。', tag: '爆发' },
  { date: '2026-06-29', title: '合并：多站整合到一个域名', text: 'V4.0 上线，「全新统一门户系统上线，多站整合到单一域名」。从这天起，不再有互相独立的版本存档。', tag: '合并' },
  { date: '2026-09-24', title: '银河圆环：17 个节点', text: 'V6.0 把入口重做成星轨道环形布局，17 个服务像行星一样绕着中心转。', tag: '合并' },
  { date: '2026-11-13', title: 'V7.0：22 个入口', text: '作业 Pro、自动签到、AI 聊天、垂直管制、手机端适配——V7.0 把这 500 天里长出来的东西收进同一张星图。', tag: '合并' },
  { date: '2026-11-15', title: 'V7.5：给页面加上呼吸', text: '鼠标聚光灯、边缘流光、滚动显现、数字递增、打字机、3D 倾斜——两天的功夫，整站从「能用」变成「好看」，还多了一套黑白科技主题。', tag: '打磨' },
  { date: '2026-11-20', title: 'V7.8：三个工具各自翻新', text: '番茄钟重做成 LYJY 自习室，工具箱长出 PDF 处理与图片加工，语音朗读修好了在线合成、加了下载与历史缓存。', tag: '上新' },
  { date: '2026-11-27', title: 'V8.0：天气、对时和 GitHub Picks', text: '首页会弹天气卡，新增天气页；四个网络时间源给 500 天倒计时对表；效率工具里多了一个站主亲手挑的开源项目精选。入口到了 23 个。', tag: '现在' },
];

export const SERVICE_GROWTH = [
  { date: '2025-08-04', count: 1, label: '主页' },
  { date: '2025-08-06', count: 2, label: '搜索页' },
  { date: '2025-08-10', count: 3, label: '导航页' },
  { date: '2026-06-05', count: 7, label: '四个工具' },
  { date: '2026-09-24', count: 17, label: '银河圆环' },
  { date: '2026-11-13', count: 22, label: 'V7.0' },
  { date: '2026-11-27', count: 23, label: 'V8.0 · GitHub Picks' },
];

export const LINES: { id: SnapshotCategory; color: string; desc: string }[] = [
  { id: '主页', color: '#38bdf8', desc: 'React + Vite + Tailwind，个人门户' },
  { id: '导航', color: '#a78bfa', desc: 'Framer Motion + Recharts，粒子与统计' },
  { id: '搜索', color: '#34d399', desc: '带登录认证门的 SPA' },
  { id: '工具', color: '#fbbf24', desc: 'Next.js 家族，作业系统带 Supabase' },
];

/** 13 个可运行快照，按时间正序 */
export const PLAYABLE = SNAPSHOTS.filter((s): s is Snapshot & { dist: string } => Boolean(s.dist));

export function monthOf(date: string) {
  return date.slice(0, 7);
}

export function formatDate(date: string) {
  return date.replaceAll('-', '.');
}

/** 距起点的天数（用于星图横轴） */
export function dayOffset(date: string) {
  const start = new Date(`${SITE_START}T00:00:00+08:00`).getTime();
  const cur = new Date(`${date.length === 7 ? `${date}-01` : date}T00:00:00+08:00`).getTime();
  return Math.round((cur - start) / 86400000);
}

/** 线上部署快照：Netlify 上的历代门户，可直接 iframe（均已确认无 X-Frame-Options） */
export type PortalVersion = {
  id: string;
  label: string;
  date: string;
  url: string;
  shot: string;
  note: string;
};

export const PORTAL_VERSIONS: PortalVersion[] = [
  { id: 'p3', label: 'V3.0', date: '2025', shot: '/portal-shots/v3.png', url: 'https://lyjyold.netlify.app/', note: '最早的门户，标签页还叫 project_template_react；如今只剩一片星空，内容已经加载不出来' },
  { id: 'p5', label: 'V5.0', date: '2026-07-11', shot: '/portal-shots/v5.png', url: 'https://6a6bfe856bfd6a00099eb6a5--lyjy.netlify.app/', note: '城市深夜电台 · 声音星系，列表布局' },
  { id: 'p6', label: 'V6.0', date: '2026-09-24', shot: '/portal-shots/v6.png', url: 'https://6add793d0bd0f3dfb0aeddcc--lyjy.netlify.app/', note: '银河圆环首次展开，17 个节点' },
  { id: 'p65', label: 'V6.5', date: '2026-10', shot: '/portal-shots/v65.png', url: 'https://6af0097eaeafc87fbd07e7eb--lyjy.netlify.app/', note: '搜索页与工具箱全面 Pro 版化，22 个节点' },
  { id: 'p7pre', label: 'V7.0 preview', date: '2026-11-07', shot: '/portal-shots/v7pre.png', url: 'https://6ae5ed883430536274ae289b--lyjy.netlify.app/', note: '四项上新，但默认仍是 V6.5，要尝鲜才解锁' },
  { id: 'p7', label: 'V7.0', date: '2026-11-14', shot: '/portal-shots/v7.png', url: '/', note: '22 个入口、手机端适配；当时的线上部署已被后续版本覆盖，这张图是那天的定格' },
  { id: 'now', label: 'V8.0', date: '2026-11-27', shot: '/portal-shots/v8.png', url: '/', note: '此刻的版本：天气页、四源对时、GitHub Picks，23 个入口' },
];

/** 搜索页快照的「岁月痕迹」说明：背景图没跟着代码留下来 */
export const SEARCH_FADED_NOTE =
  '随着岁月的痕迹，这一页的背景图已经加载不出来了。当年铺满整屏的那张图，没有跟着代码一起留下来——剩下的是骨架、文字，和一块空出来的位置。';

/** 岁月的痕迹：每个旧版都留下了一些「已经不工作」的东西 */
export type Trace = { title: string; text: string };

export const TRACE_BY_CATEGORY: Record<SnapshotCategory, Trace> = {
  主页: {
    title: '天气没有来',
    text: '右上角那句「获取失败： 未知错误」，从第一天起就挂在那里。天气接口早就停了，这句话反而成了主页的一部分。',
  },
  搜索: {
    title: '背景图已经加载不出来',
    text: SEARCH_FADED_NOTE,
  },
  导航: {
    title: '当年的热闹是算出来的',
    text: '30 天访问趋势是内置算法生成的模拟数据：主页 500–800、搜索页 400–700、作业系统 200–400。真正可信的数字，是这次 500 天才敢放出来的 36 个存档。',
  },
  工具: {
    title: '后端已经睡了',
    text: '作业系统连的 Supabase、语音朗读的访问验证，大多已经停服。页面还能打开，但提交按钮不会再有回应。',
  },
};

/** 个别版本额外的痕迹 */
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
      text: '直到 5.30 主页，浏览器标签才从脚手架默认名改成「lyjy 的小站」。之前访客看到的，一直是模板的名字。',
    },
  ],
  'v5.30-home': [
    {
      title: '名字终于写在了门上',
      text: '这一版把标签页改成了「lyjy 的小站」，也是主页线最大的存档——4.1 万个条目，绝大多数是依赖包。',
    },
  ],
};

export function tracesFor(snapshot: { id: string; category?: SnapshotCategory }): Trace[] {
  const extra = EXTRA_TRACES[snapshot.id] ?? [];
  const base = snapshot.category ? [TRACE_BY_CATEGORY[snapshot.category]] : [];
  return [...base, ...extra];
}

/** 星图末尾的「痕迹墙」：把散落在各版本里的失效点汇总成一面墙 */
export const TRACE_WALL: Trace[] = [
  TRACE_BY_CATEGORY.主页,
  TRACE_BY_CATEGORY.搜索,
  TRACE_BY_CATEGORY.导航,
  TRACE_BY_CATEGORY.工具,
  ...EXTRA_TRACES['v8.4'],
  ...EXTRA_TRACES['v8.27-home'],
];

/**
 * 「最近两周」：V7.5 到 V8.0 之间密集长出来的新东西。
 * 和里程碑不同——里程碑讲节点，这里讲具体是哪些页面、能点进去看。
 */
export type RecentItem = {
  date: string;
  version: string;
  title: string;
  text: string;
  href: string;
  cta: string;
  tag: '工具' | '界面' | '纪念';
};

export const RECENT_ITEMS: RecentItem[] = [
  {
    date: '2026-11-15', version: 'V7.5', tag: '界面',
    title: '整站开始有光',
    text: '鼠标聚光灯跟着指针走，卡片边缘有流光扫过，长页面滚动到哪显现到哪；另加一套黑白科技主题。',
    href: '/', cta: '去首页看',
  },
  {
    date: '2026-11-20', version: 'V7.8', tag: '工具',
    title: '番茄钟变成 LYJY 自习室',
    text: '专注计时、今日计划、白噪音与记录，原版番茄钟的数据无缝搬过来。',
    href: '/pomodoro', cta: '去自习室',
  },
  {
    date: '2026-11-20', version: 'V7.8', tag: '工具',
    title: '工具箱长出 PDF 与图片加工',
    text: 'PDF 合并、拆分、旋转、转图片；长图拼接、九宫格切图、EXIF 清除——全部在浏览器本地完成。',
    href: '/toolbox/pro', cta: '打开工具箱',
  },
  {
    date: '2026-11-22', version: 'V8.0', tag: '工具',
    title: '天气会自己弹出来',
    text: '进首页 1.5 秒后弹一张天气卡，说当前温度和一句提醒；想知道更多，有一个完整的天气页。',
    href: '/weather', cta: '看天气',
  },
  {
    date: '2026-11-27', version: 'V8.0', tag: '纪念',
    title: '给 500 天倒计时对表',
    text: '四个网络时间源每秒刷新，系统时间只要和其中两个对得上就能进纪念日——不让差几分钟的时钟偷走这一天。',
    href: '/anniversary', cta: '看对时',
  },
  {
    date: '2026-11-27', version: 'V8.0', tag: '工具',
    title: 'GitHub Picks：站主挑的开源项目',
    text: 'LocalSend、RustDesk、REA、Handy……18 个值得 Star 的仓库，每一个都是自己用过才放进去的。本周精选按星数排。',
    href: '/github-picks/index.html', cta: '去逛逛',
  },
];
