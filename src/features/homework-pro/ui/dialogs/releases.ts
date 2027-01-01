import type { Release } from '@/components/UpdateTimeline';

/** Pro 版专用版本历史：只记录 Pro，不与原版版本混写 */

export type ProHighlight = { no: string; title: string; desc: string };

/**
 * 重磅升级：更新记录里的独立大卡片单独呈现，不混在普通条目列表里。
 * 按版本分组：V0.1 是 AI 全线打通与三因子估时，V0.2 是 AI 问答上线。
 */
export const HOMEWORK_PRO_HIGHLIGHTS: ProHighlight[] = [
  {
    no: '01',
    title: 'AI 全线打通',
    desc: 'AI 记作业（拍照 / 语音 / 一句话解析）、AI 批改、AI 智能排期（独立整页）',
  },
  {
    no: '02',
    title: '三因子用时推测',
    desc: 'AI 根据年级、薄弱项与作业内容三因子推测完成用时',
  },
];

export const HOMEWORK_PRO_V02_HIGHLIGHTS: ProHighlight[] = [
  {
    no: '03',
    title: 'AI 问答',
    desc: '独立聊天页与多会话记录；双模型可选、平台审核，按学段与薄弱项深度分析，公式与代码清晰排版',
  },
];


export const HOMEWORK_PRO_V03_HIGHLIGHTS: ProHighlight[] = [
  { no: '04', title: '添加作业更稳', desc: '同步刷新不再冲掉新作业；改用本地克制拆分，一条归一条、多科目自动分开' },
  { no: '05', title: '黑白科技主题', desc: '新增第 ② 套视觉主题，黑白基底 + 科技蓝点缀；侧栏工作台下线，统一速览双栏' },
];

export const HOMEWORK_PRO_V05_HIGHLIGHTS: ProHighlight[] = [
  { no: '06', title: '澄澈玻璃外观', desc: 'Glass 版单独一页 /homework/pro/glass：天光桌面 + 居中窗口，磨砂玻璃标题栏与菜单，按钮带追光' },
  { no: '07', title: '主角卡', desc: '记作业和「今天到期」并成一张卡：大数字 + 接下来先做哪一项，抬头就能看到' },
  { no: '08', title: '数据互通，外观独立', desc: '和 Pro 版共用同一份作业、设置与 AI 会话；皮肤和通透程度各记各的，互不影响' },
];

/** 每个版本的大 Card 标题，避免 V0.1 里提前出现 V0.2 的能力 */
export const HOMEWORK_PRO_HIGHLIGHT_TITLE: Record<string, string> = {
  'Pro V0.1': 'AI 深度融合，作业从记录到排期全链接管',
  'Pro V0.2': 'AI 问答上线 · 不懂的地方随时问',
  'Pro V0.3': '添加作业与视觉体验打磨',
  'Pro V0.5': 'Glass 版上线 · 澄澈玻璃单独一页',
};

/** 某个版本的重磅升级卡片；V0.4 这类只有常规条目的版本返回空 */
export function proHighlightsOf(version: string): ProHighlight[] {
  switch (version) {
    case 'Pro V0.5': return HOMEWORK_PRO_V05_HIGHLIGHTS;
    case 'Pro V0.3': return HOMEWORK_PRO_V03_HIGHLIGHTS;
    case 'Pro V0.2': return HOMEWORK_PRO_V02_HIGHLIGHTS;
    case 'Pro V0.1': return HOMEWORK_PRO_HIGHLIGHTS;
    default: return [];
  }
}

export const HOMEWORK_PRO_RELEASES: Release[] = [
  {
    version: 'Pro V0.5',
    date: '2026.12.13',
    tag: '全新外观',
    latest: true,
    items: [
      '新增澄澈玻璃外观（Glass 版），单独一页 /homework/pro/glass：天光桌面 + 居中窗口，标题栏与菜单是磨砂玻璃，按钮带追光',
      '记作业和「今天到期」并成一张主角卡：大数字 + 接下来先做哪一项',
      '导航的选中项是一块会滑过去的玻璃；AI 问答的模型选择改成分段滑块，下面配用量表',
      '快捷工具改成带说明的工具块；AI 问答页的历史会话栏换成毛玻璃，选中的会话浮起来',
      '外观设置改成三档滑块：清透 / 柔雾 / 实底；系统要求降低透明度时自动退回实底',
      'Glass 版与 Pro 版数据互通、外观各记各的；手机上窗口铺满整屏，弹窗改成贴底抽屉',
    ],
  },
  {
    version: 'Pro V0.4',
    date: '2026.12.05',
    tag: '体验更新',
    items: [
      '离线改动同步可见：顶栏显示待同步条数，可手动重试；同步失败会明确提示，不再静默堆积',
      '长清单渐进渲染：每个分组先显示 50 条，需要时再展开，筛选排序更流畅',
      '导入更聪明：粘贴文本自动识别日期、优先级与预计时长，导入即设好截止时间',
    ],
  },
  {
    version: 'Pro V0.3',
    date: '2026.11.15',
    tag: '体验更新',
    items: [
      '新增第 ② 套视觉主题「黑白科技」：黑白基底 + 科技蓝点缀，克制极简',
      '下线「侧栏 · 工作台」布局，统一为「速览 · 双栏」',
      '原版截止日期时区修正，不再差 8 小时',
    ],
  },
  {
    version: 'Pro V0.2',
    date: '2026.11.13',
    tag: '重磅更新',
    items: [
      '独立聊天页 /homework/pro/ai：左侧会话列表（可新建 / 切换 / 删除），右侧聊天记录，多会话自动保留',
      '模型 A / 模型 B 两个档位可选：A 质量高、速度较慢、用量较高；B 质量较低、速度快、用量较低',
      '发送前平台审核，可开启深度分析，回答按 Markdown 排版',
      'Pro 版刚发布用量狂欢，基础 1 万 / 3 万 tokens 翻三倍为 3 万 / 9 万',
    ],
  },
  {
    version: 'Pro V0.1',
    date: '2026.11.07',
    tag: '全新重构',
    items: [
      '建档学习画像（年级 + 薄弱项），个人中心随时修改',
      '图片识别与文本 AI 均支持多通道自动降级，单通道限流不影响使用，可选快速模式',
      '全新分层架构，原版功能全部保留，两版并存且数据互通',
      '两套布局 ①② 与三套视觉主题 ①②③，编号即排列顺序，点击即时切换',
      '周计划时间轴、看板、统计热力图、今日聚焦、考前复习清单',
      '子任务检查清单、优先级、标签、预计 / 实际耗时、迟交标记',
      '本地缓存与离线暂存、乐观更新失败回滚、8 秒撤销删除',
      '专注计时支持自定义时长，结束只记耗时、不自动完成作业',
      '开屏光波介绍：从左上角 AI 标识展开，介绍深度融合的 AI 系统',
    ],
  },
];

/** 下一版预告：与已发布版本分开渲染，明确是计划中的内容 */
export const HOMEWORK_PRO_PREVIEW = {
  version: 'Pro V0.6',
  title: 'AI 问答与导入体验继续打磨',
  items: [
    'AI 问答支持更多题型与学科适配',
    '批量导入继续增强：识别更多日期格式与复杂作业描述',
  ],
  note: '以上为计划内容，具体功能以上线版本为准。',
} as const;
