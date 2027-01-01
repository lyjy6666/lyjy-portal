'use client';

import type { RefObject } from 'react';
import { QuickAddBar } from '../task/QuickAddBar';
import {
  TopBar, MainNav, ViewHeading,
  GlancePanel, ToolDock, ContentRouter, Footer,
} from './parts';
import { AIAskDock } from '../features/AIAsk';
import { useClearSkin } from '../clear/useClearSkin';
import { ClearToday } from '../clear/ClearToday';

type LayoutProps = {
  searchRef: RefObject<HTMLInputElement | null>;
  inputRef: RefObject<HTMLTextAreaElement | null>;
};

/**
 * 同一套骨架。澄澈玻璃把「记作业」和「今天」并成一张主角卡：
 * 左边写作业，右边是今天到期的大数字和接下来要做的那一项。
 */
function Content({ inputRef }: { inputRef: RefObject<HTMLTextAreaElement | null> }) {
  const clear = useClearSkin();
  return (
    <>
      <ViewHeading />
      {clear ? (
        <section className="cl-hero" aria-label="记作业与今天">
          <QuickAddBar inputRef={inputRef} embedded />
          <ClearToday />
        </section>
      ) : (
        <QuickAddBar inputRef={inputRef} />
      )}
      <ContentRouter />
    </>
  );
}

/* ============================================================ B 速览 · 双栏 */
export function LayoutB({ searchRef, inputRef }: LayoutProps) {
  const clear = useClearSkin();
  return (
    // 澄澈玻璃：整页是一扇居中的窗口，桌面在它四周露出来
    <div className={`mx-auto max-w-[1280px] px-4 lg:px-8${clear ? ' cl-window' : ''}`}>
      <TopBar searchRef={searchRef} />
      <div className="pb-10 pt-5">
        <MainNav />
        <div className={`grid items-start gap-5 lg:grid-cols-[minmax(0,1.75fr)_minmax(260px,1fr)]${clear ? ' cl-main' : ''}`}>
          {/* 窄屏下把工具区提到正文上方（顶栏已有「记作业」主按钮），
              速览卡只在桌面右栏出现，免得手机上把输入框压到屏幕外 */}
          <aside className="order-1 min-w-0 space-y-4 lg:order-2">
            <div className="hidden lg:block"><GlancePanel /></div>
            <ToolDock />
            <AIAskDock />
          </aside>
          <div className="order-2 min-w-0 lg:order-1"><Content inputRef={inputRef} /></div>
        </div>
        <Footer />
      </div>
    </div>
  );
}
