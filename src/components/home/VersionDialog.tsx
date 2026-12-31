'use client';

import { useState } from 'react';
import { ChevronDown, History } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import UpdateTimeline, { type Release } from '@/components/UpdateTimeline';

/** 折叠进 V8.0 正式版的 preview Pro 内容（2026.11.27 八条原文） */
const V8_PREVIEW_PRO_ITEMS = [
  '新增 GitHub Picks：值得 Star 的开源项目精选，已接入导航系统「效率工具」。',
  '主页更新 V4.3：功能按钮三页宽度统一，排版更整齐。',
  '500 天倒计时已完工，可通过首页查看解锁倒计时，敬请期待。',
  '格式转换工具箱 V3.2：修复文本数据格式互转，不再频繁报错。',
  '访问统计加入数据加载动效',
  '进入首页弹出天气提示卡，显示当前温度与贴心提醒',
  '新增天气页面，快速查看天气',
  '修正圆环布局居中，并修复了一些已知问题',
];

/** 折叠进 V8.0 正式版的 preview 内容（2026.11.22 五条原文） */
const V8_PREVIEW_ITEMS = [
  '访问统计加入数据加载动效',
  '进入首页弹出天气提示卡，显示当前温度与贴心提醒',
  '新增天气页面，快速查看天气',
  '修正圆环布局居中，并修复了一些已知问题',
  '500天倒计时即将完工',
];

/** 通用折叠块：preview Pro / preview 各一个，互不嵌套 */
function FoldBlock({
  label,
  title,
  items,
  note,
}: {
  label: string;
  title: string;
  items: string[];
  note: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <span className="mt-2 block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-slate-300 transition hover:border-sky-400/40 hover:text-sky-200"
      >
        {open ? '收起' : '展开'} {label}
        <ChevronDown size={12} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <span className="mt-2 block rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11px] leading-relaxed text-slate-400">
          <span className="mb-1.5 block font-semibold text-slate-300">{title}</span>
          {items.map((text) => (
            <span key={text} className="mt-1 block">· {text}</span>
          ))}
          <span className="mt-2 block text-slate-500">{note}</span>
        </span>
      )}
    </span>
  );
}

function V8PreviewProFold() {
  return (
    <FoldBlock
      label="v8.0preview Pro"
      title="V8.0 preview Pro · 2026.11.27 · 八条原文"
      items={V8_PREVIEW_PRO_ITEMS}
      note="preview Pro 期的全部更新；正式版发布后内容会合并到这里。"
    />
  );
}

function V8PreviewFold() {
  return (
    <FoldBlock
      label="v8.0preview"
      title="V8.0 preview · 2026.11.22 · 五项原文"
      items={V8_PREVIEW_ITEMS}
      note="preview 原文；「500天倒计时即将完工」现已完成。"
    />
  );
}

/** 折叠进 V7.0 的历史 preview 内容（四项上新原文） */
const PREVIEW_ITEMS = [
  '作业管理系统 PRO 版：深度融合 AI，支持拍照 / 语音记作业、按年级与薄弱项估时、AI 批改和独立整页的智能排期，另有双布局三主题与离线同步。',
  '自动签到助手：Windows 源码包，定时用截图模板匹配自动点签到，跑完还能延迟关机（可取消）。',
  'AI 聊天：Flutter 跨平台客户端，提供 Windows 免安装版与 Android APK，自配任意 OpenAI 兼容接口即可使用。',
  '垂直管制：站内点开即玩的电梯调度模拟器，含值班闯关、自由沙盒与第一人称单人驾驶三种模式。',
];

/**
 * V7.0 preview 不再单独占一个版本框，折叠进 V7.0 条目里。
 * 只用 span / button（phrasing content），因为 UpdateTimeline 会把每个 item 包在 span 内。
 */
function PreviewFold() {
  const [open, setOpen] = useState(false);
  return (
    <span className="mt-2 block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-slate-300 transition hover:border-sky-400/40 hover:text-sky-200"
      >
        {open ? '收起' : '展开'} v7.0preview
        <ChevronDown size={12} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <span className="mt-2 block rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11px] leading-relaxed text-slate-400">
          <span className="mb-1.5 block font-semibold text-slate-300">V7.0 preview · 2026.11.07 · 四项上新</span>
          {PREVIEW_ITEMS.map((text) => (
            <span key={text} className="mt-1 block">· {text}</span>
          ))}
          <span className="mt-2 block text-slate-500">上述内容已于 2026.11.13 合并进 V7.0 正式版。</span>
        </span>
      )}
    </span>
  );
}

/** 站点版本历史（越靠前越新） */
const SITE_RELEASES: Release[] = [
  {
    version: 'V9.5',
    date: '2026.12.31',
    latest: true,
    items: [
      '首页新增「广东高考英语听说模拟平台」入口：可直接在线练习并查看口语打分；目前为邀请码内测（先登录、每码限用一次），在「查看详情」里核验通过后即可进入平台。',
      '免费音乐支持导入外部歌单：粘贴网易云 / QQ / 酷狗 / 酷我 / 咪咕歌单链接或搜索关键词，预览后新建歌单或追加到已有歌单（自动去重，单张上限 1000 首）。',
      '网易云音乐、QQ 音乐支持扫码登录（或粘贴 Cookie），读取「我喜欢的音乐」和个人歌单并一键导入；平台凭证加密保存、随时可退出清除。',
      '「我喜欢的音乐」和每张自建歌单支持导出：一键复制「歌名 - 歌手」纯文本，或复制 / 下载 CSV 表格。',
      '免费音乐播放提速与防卡死：多平台取地址并行竞速、切歌自动取消旧请求，缓冲 10 秒无进展自动换地址重试或切下一首；同时拦截酷我「登录状态已过期 / 看广告」语音提示，不再把提示音当歌播放。',
      '进站弹窗改为纯「新年快乐」祝福，不再带进入圣诞树按钮；右下角圣诞树入口保留直达祝福工坊，并标注「即将下线」。',
    ],
  },
  {
    version: 'V9.1',
    date: '2026.12.26',
    items: [
      '手机版完美适配：手机导航首页改成桌面式——顶部标题与搜索条、应用图标网格、更多服务文件夹和底部底坞。',
      '手机版更新记录、更新预告、服务详情与更多服务改用底部面板，支持下拉收起。',
      '免费影视资源手机版适配（V4.0），免费音乐手机版适配（V2.0）。',
      '补齐番茄钟、免费音乐、GitHub Picks 的图标映射，不再显示兜底图标。',
    ],
  },
  {
    version: 'V9.0',
    date: '2026.12.25',
    items: [
      '首页新增圣诞树弹窗：9 款 3D 粒子主题，可写祝福、配乐并导出 MP4。',
      '免费音乐上线（Beta）：五个平台一起搜歌，支持队列、歌词、收藏与歌单。',
      '全站账号中心改版：统一登录页、个人主页、找回密码，会员权益对比更清楚。',
      '影视资源适配手机端：重排布局与播放控制，修复横屏播放，采集站测速更稳。',
      'AI 用量口径更新：免费版每日 1 万-3 万 token，VIP 每日 10 万-30 万 token。',
    ],
  },
  {
    version: 'V8.8·500',
    date: '2026.12.18',
    items: [
      '500 天纪念日：从 2025.08.04 到今天，12.18 20:00 开放。纪念日一共三页：星轨、时光机、时间胶囊。纪念日开放后，全站进页面会弹一张邀请卡，一直弹到 12.25。',
      '全站统一登录，登录方式改成邮箱；老账号绑定一次邮箱，以后用邮箱登录。',
      <>
        找智能客服，兑换 500 天纪念暗号「
        <span className="text-sky-300">500天纪念奖励</span>
        」。
      </>,
      '智能客服重做：各位专员排成一圈星环。',
      'AI 换至中国版接口，提高了稳定性。',
      '导航首页的圆环多了「查看详情」，有服务的完整介绍和所有版本的入口。',
      '作业管理系统更新 Pro glass版：澄澈玻璃外观单独成页，和 Pro 版数据互通、外观各记各的。',
      '换了新站标「星轨」：浏览器标签页和添加到主屏幕的图标一起换。',
      '格式转换工具箱修好 MP4、MOV、MP3 转换：以前核心文件加载不到，一转就失败；现在核心随站部署，不再依赖国外 CDN。条码识别、CSS 格式化和 PDF 图片提取也修了几处。',
      '改名：「LYJY 自习室」改回「番茄钟·自习室」，「影视资源」改成「免费影视资源」。更新预告换成 AI 资讯和免费音乐两个方向。',
    ],
  },
  {
    version: 'V8.0',
    date: '2026.12.05',
    items: [
      '500 天纪念日上线，敬请期待最后的倒计时',
      '影视资源 V3.0：修复播放的根因，采集站复测并新增节点实时延迟。',
      '作业管理系统 Pro V0.4：离线同步可见、长清单渐进渲染、导入自动识别日期与优先级；用量狂欢延长至 12.31 并翻五倍。',
      '新增 GitHub Picks：值得 Star 的开源项目精选，已接入导航系统「效率工具」，站主精选的开源项目增至 20 个。',
      '主页更新 V4.3：功能按钮三页宽度统一，排版更整齐。',
      '格式转换工具箱 V3.2：修复文本数据格式互转，不再频繁报错。',
      '访问统计加入数据加载动效',
      '进入首页弹出天气提示卡，显示当前温度与贴心提醒',
      '新增天气页面，快速查看天气',
      '修正圆环布局居中，并修复了一些已知问题',
      <V8PreviewProFold />,
      <V8PreviewFold />,
    ],
  },
  {
    version: 'V7.8',
    date: '2026.11.20',
    items: [
      '番茄钟全新重构为 LYJY 自习室',
      '格式转换工具箱新增 PDF 合并拆分旋转、图片加工、音频剪辑与文本批处理，浏览器本地就能用。',
      '语音朗读修复在线合成 403，新增下载 MP3、历史缓存与混音导出，登录更安全。',
    ],
  },
  {
    version: 'V7.5',
    date: '2026.11.15',
    items: [
      '界面美化：鼠标聚光灯、边缘流光、流光扫过等轻量动效；新增黑白科技主题；长页面使用滚动显现、数字递增、打字机与卡片错峰入场，支持鼠标跟随的 3D 倾斜。',
      '作业管理系统 V0.3：添加作业更稳，黑白科技主题，统一速览双栏布局。',
      '搜索页 v1.1：本地搜索建议、语音输入、更多引擎入口与网络提示、手机端优化。',
    ],
  },
  {
    version: 'V7.0',
    date: '2026.11.13',
    items: [
      <>
        <span className="block font-semibold text-slate-200">作业管理系统 PRO 版</span>
        <span className="mt-1 block">
          <span className="text-sky-300">（v0.1）</span>
          深度融合 AI，支持拍照 / 语音记作业、按年级与薄弱项估时、AI 批改和独立整页的智能排期，另有双布局三主题与离线同步。
        </span>
        <span className="mt-1 block">
          <span className="text-sky-300">（v0.2）</span>
          新增 AI 问答独立聊天页：左右两栏多会话记录、模型 A / B 可选，发送前平台审核，可开启按学段与薄弱项的深度分析，回答按 Markdown 排版；Pro 版刚发布用量狂欢，基础 1 万 / 3 万 tokens 翻三倍为 3 万 / 9 万。
        </span>
      </>,
      '自动签到助手：Windows 源码包，定时用截图模板匹配自动点签到，跑完还能延迟关机（可取消）。',
      'AI 聊天：Flutter 跨平台客户端，提供 Windows 免安装版与 Android APK，自配任意 OpenAI 兼容接口即可使用。',
      '垂直管制：站内点开即玩的电梯调度模拟器，含值班闯关、自由沙盒与第一人称单人驾驶三种模式。',
      '影视资源：优化影片播放与界面排版，播放更稳定、片单更好翻。',
      '手机端访问体验优化：自动识别手机并给出「建议使用电脑版 / 访问桌面版」全屏说明，补齐圆环与 Pro 版访问提醒、弹窗滚动与列表布局；趣味应用及无安卓版的产品下载统一置灰并彻底拦截，避免显示错位、乱码与无法安装。',
      <PreviewFold />,
    ],
  },
  {
    version: 'V6.5',
    date: '2026.10-11',
    items: [
      '搜索页、格式转换工具箱全面升级 Pro 版，原版同步关停服务',
      '强力锁等产品下载页全面重构',
      '新增「校园助手」「试卷批注」两款产品',
      '下架「格式转换工具箱（桌面版）」与「视频播放器」两个版本',
    ],
  },
  {
    version: 'V6.0',
    date: '2026.9.24',
    items: [
      '新增银河圆环布局：17 个服务节点环绕分布，按分类绘制弧线',
      '悬停任意节点，中心区域固定展示该服务的介绍与进入按钮',
      '下载专区界面重做：4 个产品各自独立介绍页，补齐文件大小、运行环境与 SHA-256 校验值',
      '访问统计重做：服务热度星环 + 30 天每日趋势，可悬停查看单项数据',
      '圆环 / 列表双布局，右下角按钮一键切换并记住选择',
    ],
  },
  {
    version: 'V5.0',
    date: '2026.7.11',
    items: ['新增强力锁、城市深夜电台 · 声音星系', '优化排版布局，分类展示更清晰', '统一子站返回首页按钮样式'],
  },
  {
    version: 'V4.0',
    date: '2026.6.29',
    items: ['全新统一门户系统上线，多站整合到单一域名', '新增多个子站模块', '访问统计升级'],
  },
  {
    version: 'V3.0',
    date: '历史版本',
    items: ['导航系统换新升级，整个页面更加美观科幻'],
  },
  {
    version: '回到过去',
    date: '旧站入口',
    items: [
      <>
        想回到过去版本的网站，请访问{' '}
        <a
          href="https://lyjyold.netlify.app"
          target="_blank"
          rel="noopener noreferrer"
          className="text-sky-300 underline decoration-sky-400/40 underline-offset-2 transition hover:text-sky-200"
        >
          lyjyold.netlify.app
        </a>
        。旧版站点保留作纪念，内容可能已无法完整加载。
      </>,
    ],
  },
];

/** 对外展示的最新版本号 / 日期：跟随更新记录第一条，避免写死 */
export const CURRENT_VERSION = SITE_RELEASES[0].version;
export const CURRENT_DATE = SITE_RELEASES[0].date;

/** 更新记录的内容本身（不含弹窗外壳）：手机版首页把它放进底部面板里 */
export function SiteUpdateLog() {
  return <UpdateTimeline releases={SITE_RELEASES} effects />;
}

export default function VersionDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-[680px] bg-slate-900/95 text-white border-white/10 shadow-2xl shadow-black/50 backdrop-blur-xl">
        {/* 顶部高光条 */}
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/60 to-transparent" />

        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-semibold">
            <History size={17} className="text-sky-400" />
            更新记录
          </DialogTitle>
          <p className="text-[11px] tracking-wide text-slate-500">LYJY导航系统 · 当前 {CURRENT_VERSION}（{CURRENT_DATE}）</p>
        </DialogHeader>

        <div className="max-h-[60vh] overflow-y-auto py-3 pr-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          <UpdateTimeline releases={SITE_RELEASES} effects />
        </div>
      </DialogContent>
    </Dialog>
  );
}
