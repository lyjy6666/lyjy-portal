'use client';

import {
  Sparkles, Camera, Gauge, CalendarRange, PenLine, ShieldCheck,
  LayoutDashboard, WifiOff, ArrowRight, Check, MessagesSquare,
  Droplets, Palette, SlidersHorizontal,
} from 'lucide-react';
import { usePro } from '../../hooks/ProContext';
import { PRO_HOME, useProHome } from '../../skins/skin';
import { ProDialog } from '../common/bits';

/**
 * 品牌区三个按钮的介绍弹窗：
 *   Pro → 这一版到底有什么（功能清单 + 与原版关系）
 *   AI  → 本站 AI 到底能干什么（能力清单 + 三因子解释 + 直达入口）
 *   Glass → 澄澈玻璃那一页专属（是什么 + 这一版的更新记录）
 *
 * 之前左上角三个位置点哪个都跳首页，现在各司其职。
 */

const PRO_POINTS = [
  { icon: LayoutDashboard, title: '速览双栏 + 三套主题', desc: '统一速览双栏布局；① 手账纸感 / ② 黑白科技 / ③ 明快俏皮，随时切换。' },
  { icon: Camera, title: 'AI 记作业', desc: '拍照、说一句话、或粘一整段，自动拆成多条并补上科目。' },
  { icon: Gauge, title: 'AI 用时推测', desc: '按年级 + 薄弱项 + 作业内容，逐条估算完成时间。' },
  { icon: CalendarRange, title: 'AI 智能排期', desc: '独立整页，把作业均衡分到每一天，超载的日期会标红。' },
  { icon: PenLine, title: '改期、看板、统计', desc: '拖拽改期、四列看板、热力图与完成趋势、考前复习清单。' },
  { icon: WifiOff, title: '离线可用', desc: '本地缓存 + 断网暂存，联网后自动同步，写入失败会回滚。' },
  { icon: ShieldCheck, title: '数据互通', desc: '与原版共用同一套账号与云端数据，两版随时来回切。' },
];

const AI_POINTS = [
  { icon: Camera, title: '拍照 / 语音记作业', desc: '拍作业本、念一段话，AI 直接整理成待办列表，还能自动补科目和用时。' },
  { icon: PenLine, title: 'AI 批改', desc: '上传作业，逐题判断对错，给出正确答案、解析和同类练习题。' },
  { icon: Gauge, title: 'AI 用时推测', desc: '年级定基准速度，薄弱项额外加 15~25% 时间，估算结果直接写回作业。' },
  { icon: CalendarRange, title: 'AI 智能排期', desc: '把估算出的用时折算成难度，自动均衡到每一天，哪天写不完一眼看得出来。' },
  { icon: MessagesSquare, title: 'AI 问答', desc: '独立聊天页保留多会话记录；两个模型可选，结合学段与薄弱项做深度分析，公式、代码都排版清楚。' },
];

const GLASS_POINTS = [
  { icon: Droplets, title: '单独一页', desc: '澄澈玻璃住在 /homework/pro/glass，不占 Pro 版的位置。' },
  { icon: Palette, title: '数据互通，外观独立', desc: '作业、设置和 AI 会话是同一份；皮肤和通透程度各记各的，互不影响。' },
  { icon: SlidersHorizontal, title: '三档通透程度', desc: '右上角「外观设置」里滑动切换：清透 / 柔雾 / 实底。' },
  { icon: MessagesSquare, title: 'AI 问答、智能排期同款', desc: '聊天页的历史记录栏和排期页，都是同一套玻璃。' },
];

export function IntroDialogs() {
  const { dialog, closeDialog, openDialog } = usePro();
  // 澄澈玻璃是单独的一页：从这里跳出去时，要跳到同一套外观下的智能排期和 AI 问答
  const home = useProHome();

  return (
    <>
      {/* ---------------------------------------------------- Pro 版介绍 */}
      <ProDialog
        open={dialog === 'proIntro'}
        onOpenChange={(v) => { if (!v) closeDialog(); }}
        title="作业管理系统 Pro"
        desc="在原版之上重做的版本：同一套账号与数据，交互与视觉全面重做。"
        className="sm:max-w-[620px]"
      >
        <div className="space-y-3">
          <div className="hw-ai-hero p-4">
            <span className="hw-ai-tag"><Sparkles size={13} /> Pro 版</span>
            <p className="hw-ai-title mt-2 text-base">原版的全部功能都在，只是重新排了一遍</p>
            <p className="hw-ai-desc mt-1">
              旧版功能一个没少，改动集中在「少点几下就能记完作业」这件事上：
              输入即拆条、工具不再散落、换肤不掉状态。
            </p>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {PRO_POINTS.map((p) => {
              const Icon = p.icon;
              return (
                <div key={p.title} className="hw-panel flex items-start gap-2.5 p-3">
                  <span className="hw-grade-ico" style={{ width: 30, height: 30, borderRadius: 9 }}>
                    <Icon size={15} />
                  </span>
                  <span className="min-w-0">
                    <span className="hw-title block text-sm">{p.title}</span>
                    <span className="hw-label">{p.desc}</span>
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t pt-3" style={{ borderColor: 'var(--hw-rule)' }}>
            <button type="button" className="hw-btn"
              onClick={() => { closeDialog(); openDialog('updates'); }}>
              <Sparkles size={14} /> 查看完整更新记录
            </button>
            <a href="/homework" className="hw-chip">去用原版（数据互通）</a>
            <button type="button" className="hw-btn ml-auto" onClick={closeDialog}>知道了</button>
          </div>
        </div>
      </ProDialog>

      {/* ---------------------------------------------------- AI 介绍 */}
      <ProDialog
        open={dialog === 'aiIntro'}
        onOpenChange={(v) => { if (!v) closeDialog(); }}
        title="本站 AI 能帮你做什么"
        desc="不是聊天机器人，是五件具体的事：记下来、算清楚、排到每天、批改讲明白、随时问。"
        className="sm:max-w-[620px]"
      >
        <div className="space-y-3">
          <div className="hw-ai-hero p-4">
            <span className="hw-ai-tag"><Sparkles size={13} /> 本站 AI 特色</span>
            <p className="hw-ai-title mt-2 text-base">年级 + 薄弱项 + 作业内容，三件事一起算</p>
            <p className="hw-ai-desc mt-1">
              普通清单只能记录；这里会按你的年级定基准速度，再给薄弱科目多留 15~25% 时间，
              把「今天到底写不写得完」提前算出来。
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <span className="hw-ai-pill"><Check size={12} /> 年级定基准</span>
              <span className="hw-ai-pill"><Check size={12} /> 薄弱项加权</span>
              <span className="hw-ai-pill"><Check size={12} /> 一键排到每天</span>
              <span className="hw-ai-pill"><Check size={12} /> AI 问答</span>
            </div>
          </div>

          <div className="space-y-2">
            {AI_POINTS.map((p) => {
              const Icon = p.icon;
              return (
                <div key={p.title} className="hw-panel flex items-start gap-2.5 p-3">
                  <span className="hw-grade-ico" style={{ width: 30, height: 30, borderRadius: 9 }}>
                    <Icon size={15} />
                  </span>
                  <span className="min-w-0">
                    <span className="hw-title block text-sm">{p.title}</span>
                    <span className="hw-label">{p.desc}</span>
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t pt-3" style={{ borderColor: 'var(--hw-rule)' }}>
            <button type="button" className="hw-btn" data-variant="primary"
              onClick={() => { closeDialog(); openDialog('capture'); }}>
              <Camera size={14} /> 试一下 AI 记作业
            </button>
            <a href={`${home}/planner`} className="hw-btn" onClick={closeDialog}>
              <ArrowRight size={14} /> 去 AI 智能排期
            </a>
            <a href={`${home}/ai`} className="hw-btn" onClick={closeDialog}>
              <MessagesSquare size={14} /> 去 AI 问答
            </a>
            <button type="button" className="hw-btn ml-auto" onClick={closeDialog}>知道了</button>
          </div>
          <p className="hw-label">
            年级与薄弱项在「个人中心」里改；改完立刻影响估算与批改，不用重新登录。
          </p>
        </div>
      </ProDialog>

      {/* ---------------------------------------------------- Glass 介绍（只在澄澈玻璃那一页）；更新记录在它自己的弹窗里 */}
      <ProDialog
        open={dialog === 'glassIntro'}
        onOpenChange={(v) => { if (!v) closeDialog(); }}
        title="作业管理系统 Pro · Glass 版"
        desc="同一份作业，换了一身行头：澄澈玻璃外观单独成页，和 Pro 版数据互通、外观各记各的。"
        className="sm:max-w-[620px]"
      >
        <div className="space-y-3">
          <div className="hw-ai-hero p-4">
            <span className="hw-ai-tag"><Droplets size={13} /> Glass 版</span>
            <p className="hw-ai-title mt-2 text-base">天光桌面 + 毛玻璃窗口，一眼看到今天该做什么</p>
            <p className="hw-ai-desc mt-1">
              功能和 Pro 版一样，一个没少；变的是样子：记作业和「今天到期」并成一张主角卡，
              按钮带追光，完成的作业会绽开一朵翡翠星花。
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <span className="hw-ai-pill"><Check size={12} /> 数据互通</span>
              <span className="hw-ai-pill"><Check size={12} /> 外观独立</span>
              <span className="hw-ai-pill"><Check size={12} /> 三档通透程度</span>
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {GLASS_POINTS.map((p) => {
              const Icon = p.icon;
              return (
                <div key={p.title} className="hw-panel flex items-start gap-2.5 p-3">
                  <span className="hw-grade-ico" style={{ width: 30, height: 30, borderRadius: 9 }}>
                    <Icon size={15} />
                  </span>
                  <span className="min-w-0">
                    <span className="hw-title block text-sm">{p.title}</span>
                    <span className="hw-label">{p.desc}</span>
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t pt-3" style={{ borderColor: 'var(--hw-rule)' }}>
            <button type="button" className="hw-btn"
              onClick={() => { closeDialog(); openDialog('updates'); }}>
              <Sparkles size={14} /> 查看更新记录
            </button>
            <a href={PRO_HOME} className="hw-btn" onClick={closeDialog}>
              <ArrowRight size={14} /> 去 Pro 版（数据互通）
            </a>
            <button type="button" className="hw-btn ml-auto" onClick={closeDialog}>知道了</button>
          </div>
        </div>
      </ProDialog>
    </>
  );
}
