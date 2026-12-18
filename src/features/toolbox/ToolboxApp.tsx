'use client';

import { useState } from 'react';
import Link from 'next/link';
import { SkinProvider, useSkin, usePortalContainer, SKIN_META, SKIN_ORDER, type SkinId } from './skins/skin';
import { fontClassNames } from './skins/fonts';
import { VersionHistoryDialog } from '@/components/VersionHistoryDialog';
import type { Release } from '@/components/UpdateTimeline';
import dynamic from 'next/dynamic';
import SegmentedTabs from './ui/SegmentedTabs';

/**
 * 各工具按需加载 —— 音视频/文档/开发工具都依赖 MB 级组件
 * （FFmpeg、tesseract、jsPDF、@zxing），不能进首屏。
 */
const ImageTool = dynamic(() => import('./ui/ImageTool'), { ssr: false });
const ImageExtraTool = dynamic(() => import('./ui/ImageExtraTool'), { ssr: false });
const DataTool = dynamic(() => import('./ui/DataTool'), { ssr: false });
const CodeTool = dynamic(() => import('./ui/CodeTool'), { ssr: false });
const CompressTool = dynamic(() => import('./ui/CompressTool'), { ssr: false });
const WatermarkTool = dynamic(() => import('./ui/WatermarkTool'), { ssr: false });
const DocumentTool = dynamic(() => import('./ui/DocumentTool'), { ssr: false });
const MediaTool = dynamic(() => import('./ui/MediaTool'), { ssr: false });
const DevTool = dynamic(() => import('./ui/DevTool'), { ssr: false });
const AboutTool = dynamic(() => import('./ui/AboutTool'), { ssr: false });

/** 格式转换工具箱版本历史：新版 + 原版历史，越靠前越新 */
const TOOLBOX_RELEASES: Release[] = [
  {
    version: 'V3.3', date: '2026.12.18', latest: true, tag: '修复',
    items: [
      '修好 MP4、MOV、MP3 转换：以前核心文件加载不到，一转就失败。',
      '转换核心改为随站部署，不再依赖国外 CDN，加载过程可以取消。',
      '低采样率音频转 OGG 不再失败。',
      '修复条码识别：以前把彩色数据当灰度图读，条码识别不出来。',
      'CSS 格式化与压缩不再改坏 url(http://…) 和 content:"a:b"，并保留「.a :hover」这类有意义的空格。',
      'PDF 图片提取更稳：黑白二值图、共享对象里的图片也能取出来。',
    ],
  },
  {
    version: 'V3.2', date: '2026.11.27', tag: '修复',
    items: [
      '修复文本数据格式互转：JSON 转 XML、数组转 XML/TOML、含 null 转 TOML 不再报错，自动补齐根节点与格式限制。',
      '自动处理会在结果区如实提示，不悄悄改数据。',
    ],
  },
  {
    version: 'V3.1.0', date: '2026.11.20', tag: '功能更新',
    items: [
      '新增 PDF 合并、拆分（每页或页码范围）与旋转，加密文件明确报错。',
      '新增 PDF 转图片与内嵌图片提取，解析器随站点本地部署。',
      '新增「图片加工」：长图拼接、九宫格切图、固定比例裁剪、EXIF 清除。',
      '音视频支持裁剪、淡入淡出与多段拼接；文本数据新增批量处理。',
    ],
  },
  {
    version: 'V3.0.0', date: '2026.10.7', tag: '整体重写',
    items: [
      '9 个工具全部重写，修复已知计算错误与虚假格式选项。',
      '文档转 PDF 支持中文，图片、代码、ZIP 与开发工具全部本地处理。',
      '新增「说明」页，列清能力边界与做不到的事。',
    ],
  },
  { version: 'V2.3', date: '2026.7.29', items: ['新增了水印工具'] },
  { version: 'V2.2', date: '2026.7.9', items: ['修复了一些已知问题'] },
  { version: 'V2.1', date: '2026.3.1', items: ['新增了大量功能', '增加了独立桌面应用', '已经修复了已知问题'] },
  { version: 'V2.0', date: '2026.1.31', items: ['网站焕新上线了，原网站已停用', '修复了已知问题，界面美观提升'] },
];

export type ToolTab = {
  id: string;
  name: string;
  icon: string;
  desc: string;
};

export const TABS: ToolTab[] = [
  { id: 'image', name: '图片', icon: 'fa-image', desc: '格式互转、缩放、旋转、批量、压缩' },
  {
    id: 'image-extra',
    name: '图片加工',
    icon: 'fa-scissors',
    desc: '长图拼接、九宫格切图、固定比例裁剪、EXIF 清除',
  },
  { id: 'document', name: '文档', icon: 'fa-file-lines', desc: '图片/文本/表格转 PDF、PDF 处理、OCR' },
  { id: 'data', name: '文本数据', icon: 'fa-table', desc: 'JSON / YAML / TOML / XML / CSV 互转' },
  { id: 'code', name: '代码', icon: 'fa-code', desc: '格式化与安全压缩' },
  { id: 'media', name: '音视频', icon: 'fa-film', desc: '真实转码、提取音频、裁剪、抽帧' },
  { id: 'compress', name: '压缩', icon: 'fa-file-zipper', desc: '图片压缩、ZIP 打包' },
  { id: 'watermark', name: '水印', icon: 'fa-droplet', desc: '加文字/图片水印，区域遮挡' },
  { id: 'dev', name: '开发工具', icon: 'fa-screwdriver-wrench', desc: '哈希、颜色、二维码、条码、时间戳…' },
  { id: 'about', name: '说明', icon: 'fa-circle-info', desc: '能力边界与已知限制' },
];

/* ============================ 皮肤选择器 ============================ */

function SkinPicker() {
  const { skin, setSkin } = useSkin();
  const [open, setOpen] = useState(false);
  const meta = SKIN_META[skin];

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="tb-btn"
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        {/* 用三个代表色做预览 */}
        <span className="flex overflow-hidden" style={{ borderRadius: 2 }}>
          {meta.swatch.map((c) => (
            <span key={c} style={{ background: c, width: 7, height: 14 }} />
          ))}
        </span>
        <span className="hidden sm:inline">{meta.name}</span>
        <i className={`fa-solid fa-chevron-${open ? 'up' : 'down'} text-[10px] opacity-60`} />
      </button>

      {open && (
        <>
          {/* 点击遮罩关闭 */}
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div
            role="listbox"
            className="tb-panel absolute right-0 z-50 mt-2 w-[22rem] max-w-[calc(100vw-2rem)] p-2"
            style={{ boxShadow: 'var(--tb-shadow)' }}
          >
            <p className="tb-label px-2 py-1.5">选择外观 · {SKIN_ORDER.length} 种</p>
            <div className="max-h-[60vh] overflow-y-auto">
              {SKIN_ORDER.map((id) => {
                const m = SKIN_META[id];
                const active = id === skin;
                return (
                  <button
                    key={id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => {
                      setSkin(id);
                      setOpen(false);
                    }}
                    className="flex w-full items-start gap-3 px-2 py-2.5 text-left transition-colors"
                    style={{
                      background: active ? 'var(--accent)' : 'transparent',
                      borderLeft: active ? '3px solid var(--primary)' : '3px solid transparent',
                    }}
                  >
                    <span className="mt-0.5 flex shrink-0 overflow-hidden" style={{ borderRadius: 2 }}>
                      {m.swatch.map((c) => (
                        <span key={c} style={{ background: c, width: 9, height: 18 }} />
                      ))}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="text-[13px] font-semibold">{m.name}</span>
                        <span
                          className="rounded-sm px-1 py-px text-[10px]"
                          style={{
                            background: 'var(--muted)',
                            color: 'var(--muted-foreground)',
                          }}
                        >
                          {m.tone === 'dark' ? '深色' : '浅色'}
                        </span>
                      </span>
                      <span
                        className="mt-0.5 block text-[11px] leading-snug"
                        style={{ color: 'var(--muted-foreground)' }}
                      >
                        {m.desc}
                      </span>
                    </span>
                    {active && (
                      <i
                        className="fa-solid fa-check mt-1 shrink-0 text-[11px]"
                        style={{ color: 'var(--primary)' }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/* ============================ 标签内容（P2~P6 分批接入） ============================ */

function TabContent({ tab }: { tab: string }) {
  switch (tab) {
    case 'image':
      return <ImageTool />;
    case 'image-extra':
      return <ImageExtraTool />;
    case 'document':
      return <DocumentTool />;
    case 'data':
      return <DataTool />;
    case 'code':
      return <CodeTool />;
    case 'media':
      return <MediaTool />;
    case 'compress':
      return <CompressTool />;
    case 'watermark':
      return <WatermarkTool />;
    case 'dev':
      return <DevTool />;
    case 'about':
      return <AboutTool />;
    default:
      return null;
  }
}

/* ============================ 外壳 ============================ */

function Shell() {
  const { skin } = useSkin();
  const portalContainer = usePortalContainer();
  const [tab, setTab] = useState('image');
  const meta = SKIN_META[skin];
  const current = TABS.find((t) => t.id === tab);

  return (
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-4 py-6 sm:px-6">
      {/* 顶栏：左侧品牌，右侧操作 */}
      <header className="mb-7 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className="flex h-11 w-11 items-center justify-center"
            style={{
              background: 'var(--primary)',
              borderRadius: 'var(--tb-panel-radius)',
              boxShadow: 'var(--tb-shadow)',
            }}
          >
            <i className="fa-solid fa-atom text-lg" style={{ color: 'var(--primary-foreground)' }} />
          </div>
          <div>
            <p className="tb-label" style={{ marginBottom: 2 }}>
              LYJY TOOLBOX
            </p>
            <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
              全部处理在浏览器本地完成 · 文件不上传
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <SkinPicker />
          <Link
            href="/"
            className="tb-btn"
            title="返回导航首页"
            style={{ padding: '0.5rem 0.65rem' }}
          >
            <i className="fa-solid fa-house text-[11px]" />
          </Link>
        </div>
      </header>

      {/* 大标题：渐变字 + BETA 徽章（沿用本站原有的处理方式） */}
      <div className="mb-7 text-center">
        <h1 className="tb-hero-title text-[2.1rem] sm:text-[2.6rem]">
          lyjy格式转换工具箱
        </h1>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <span
            className="px-2.5 py-0.5 text-[11px] font-semibold"
            style={{
              background: 'linear-gradient(92deg, var(--primary), var(--tb-accent-2))',
              color: 'var(--primary-foreground)',
              borderRadius: 999,
            }}
          >
            BETA
          </span>
          {/* PRO 徽章：标出这是 Pro 版 */}
          <span
            className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-semibold"
            title="Pro 版：完全重写，修复全部已知问题"
            style={{
              background: 'linear-gradient(92deg, #f0abfc, #c4b5fd 55%, #67e8f9)',
              color: '#1e1235',
              borderRadius: 999,
              boxShadow: 'var(--tb-shadow)',
            }}
          >
            <i className="fa-solid fa-crown text-[9px]" />
            PRO
          </span>
          <span className="text-[12px]" style={{ color: 'var(--muted-foreground)' }}>
            图片、文档、文本数据、代码、音视频、压缩、水印与开发工具
          </span>
        </div>
      </div>

      {/* 分段菜单：玻璃胶囊标记选中项，切换时近端先伸出、尾端追上、轻微回弹 */}
      <div className="mb-6 flex justify-center">
        <SegmentedTabs tabs={TABS} value={tab} onChange={setTab} />
      </div>

      <main className="flex-1">
        {/* 当前工具的标题区，让每个标签有明确的落点 */}
        <div className="mb-4">
          <h2 className="tb-title text-xl">{current?.name}</h2>
          <p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>
            {current?.desc}
          </p>
        </div>
        <TabContent tab={tab} />
      </main>

      <VersionHistoryDialog
        releases={TOOLBOX_RELEASES}
        subtitle="格式转换工具箱 · 版本历史"
        tone="themed"
        portalContainer={portalContainer}
      />

      <footer className="mt-10 pb-2">
        <hr className="tb-hr mb-4" />
        <div
          className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
          style={{ color: 'var(--muted-foreground)' }}
        >
          <span>所有转换均在本地浏览器完成，文件不会上传服务器</span>
          <span>
            {meta.name} · {meta.tone === 'dark' ? '深色' : '浅色'}主题
          </span>
        </div>
      </footer>
    </div>
  );
}

export default function ToolboxApp() {
  return (
    <div className={fontClassNames}>
      <SkinProvider>
        <Shell />
      </SkinProvider>
    </div>
  );
}
