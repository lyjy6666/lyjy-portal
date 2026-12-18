'use client';

import { useState } from 'react';
import { SlidersHorizontal, Check, Droplets, ArrowRight } from 'lucide-react';
import { useSkin, PRO_HOME, GLASS_HOME, type GlassLevel } from '../../skins/skin';
import { ProDialog } from '../common/bits';
import { THEME_META, THEME_ORDER } from '../../skins/theme';
import type { SkinId } from '../../core/types';
import { useClearSkin } from '../clear/useClearSkin';
import { Segmented } from '../clear/Segmented';

/** 液态玻璃的通透程度，三档 */
const GLASS_LEVELS: { id: GlassLevel; label: string; desc: string }[] = [
  { id: 'clear', label: '清透', desc: '按钮和滑块近乎透明，只留一道亮边；鼠标划过或按下时才亮起追光。' },
  { id: 'soft', label: '柔雾', desc: '玻璃的底色更实一些，底下的内容只隐约透出来。' },
  { id: 'solid', label: '实底', desc: '完全不透，也不做模糊。系统开了「降低透明度」时就是这个样子。' },
];

/**
 * 顶栏右侧的「外观设置」。两个页面各管各的，互不影响：
 *   · /homework/pro        ：在 ①②③ 三套皮肤之间切换，另有一个入口去澄澈玻璃那一页；
 *   · /homework/pro/glass  ：只调液态玻璃的通透程度（三档滑块）。
 */
export function LayoutPicker() {
  const { skin, setSkin, glass, setGlass } = useSkin();
  const clear = useClearSkin();
  const [open, setOpen] = useState(false);
  const theme = THEME_META[skin];
  const level = GLASS_LEVELS.find((g) => g.id === glass) ?? GLASS_LEVELS[0]!;

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="hw-btn shrink-0"
        title={clear ? '外观设置：液态玻璃的通透程度' : `当前：速览 · 双栏 · 主题${theme.index} ${theme.name}`}
        aria-label="外观设置"
        style={clear ? undefined : { borderColor: 'var(--primary)', color: 'var(--primary)' }}>
        <SlidersHorizontal size={15} />
        {!clear && <span className="hw-num">{theme.index}</span>}
      </button>

      {clear ? (
        <ProDialog open={open} onOpenChange={setOpen} title="外观设置"
          desc="澄澈玻璃的通透程度，点一下即时生效。" className="sm:max-w-[480px]">
          <div className="space-y-4">
            <section>
              <div className="cl-card-head">
                <p className="hw-eyebrow">液态玻璃</p>
                <span className="hw-label hw-num">{level.label}</span>
              </div>
              <Segmented className="mt-2" label="液态玻璃的通透程度"
                value={glass} options={GLASS_LEVELS} onChange={setGlass} />
              <p className="hw-label mt-3">{level.desc}</p>
            </section>
            <a href={PRO_HOME} className="hw-btn cl-swap-link">
              <Droplets size={14} /> 换一套：手账纸感 / 黑白科技 / 明快俏皮 <ArrowRight size={13} />
            </a>
          </div>
        </ProDialog>
      ) : (
        <ProDialog open={open} onOpenChange={setOpen} title="外观设置"
          desc="速览 · 双栏布局，搭配 ①②③ 三套视觉主题，点击即时生效。" className="sm:max-w-[720px]">
          <div className="space-y-5">
            <section>
              <p className="hw-eyebrow">视觉主题</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-3">
                {THEME_ORDER.map((id: SkinId) => {
                  const meta = THEME_META[id];
                  const active = skin === id;
                  return (
                    <button key={id} type="button" onClick={() => setSkin(id)}
                      className="hw-panel p-3 text-left"
                      style={active ? { borderColor: 'var(--primary)', borderWidth: 2 } : undefined}>
                      <div className="flex items-center gap-2">
                        <span className="hw-title text-lg">{meta.index}</span>
                        <span className="hw-title text-sm">{meta.name}</span>
                        {active && <Check size={14} className="ml-auto" style={{ color: 'var(--primary)' }} />}
                      </div>
                      <div className="mt-2 flex gap-1">
                        {meta.swatch.map((c) => (
                          <span key={c} className="h-5 flex-1 rounded" style={{ background: c }} />
                        ))}
                      </div>
                      <p className="hw-label mt-2">{meta.desc}</p>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 澄澈玻璃是单独的一页：同一份作业，另一套外观 */}
            <a href={GLASS_HOME} className="hw-btn" title="单独的一页，作业数据和这里互通">
              <Droplets size={14} /> 澄澈玻璃 · 单独一页 <ArrowRight size={13} />
            </a>

            <p className="hw-label border-t pt-3" style={{ borderColor: 'var(--hw-rule)' }}>
              当前：布局 <span className="hw-num hw-title">① 速览 · 双栏</span>
              {' · '}主题 <span className="hw-num hw-title">{theme.index} {theme.name}</span>
            </p>
          </div>
        </ProDialog>
      )}
    </>
  );
}
