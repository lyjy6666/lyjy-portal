'use client';

/* finesse · component: tts-vip-dialog · register=product
 * states: default · hover · focus-visible · active · disabled · loading · error · success
 * tokens: inherited (slate / amber) */

import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowUpRight,
  FileText,
  Gift,
  KeyRound,
  Music2,
  ScanText,
  ShieldCheck,
  SlidersHorizontal,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { TtsUser } from './types';

interface VipPricingDialogProps {
  isOpen: boolean;
  onClose: () => void;
  user: TtsUser | null;
  // 保留接口兼容，当前不使用
  onTrialActivated: (user: TtsUser) => void;
  // 触发登录（用户未登录时）
  onRequireLogin: () => void;
}

const VIP_FEATURES: { icon: LucideIcon; name: string; desc: string }[] = [
  { icon: FileText, name: '长文本朗读', desc: '一次最多 10000 字' },
  { icon: ScanText, name: '图片识别 OCR', desc: '拍照即转文字' },
  { icon: Music2, name: '背景音乐与混音导出', desc: '自定义配乐 + WAV 导出' },
  { icon: SlidersHorizontal, name: '音频编辑器', desc: '剪切 / 合并 / 淡变 / 静音' },
];

export default function VipPricingDialog({
  isOpen,
  onClose,
  user,
  onRequireLogin,
}: VipPricingDialogProps) {
  const reduce = useReducedMotion();
  const ease: [number, number, number, number] = [0.16, 1, 0.3, 1];

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 z-[95] flex items-center justify-center overflow-y-auto bg-slate-950/80 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0 : 0.18 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="tts-vip-title"
            className="relative w-full max-w-[520px] overflow-hidden rounded-2xl border border-white/10 bg-slate-900/95 shadow-[0_30px_90px_-30px_rgba(2,6,23,0.95)] ring-1 ring-white/5"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.985 }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.99 }}
            transition={reduce ? { duration: 0 } : { duration: 0.24, ease }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* 顶部一道细金线，不用发光块 */}
            <div className="h-px w-full bg-gradient-to-r from-transparent via-amber-300/60 to-transparent" />

            <button
              type="button"
              onClick={onClose}
              aria-label="关闭"
              className="absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-lg text-slate-500 outline outline-2 outline-transparent outline-offset-2 transition-colors hover:bg-white/5 hover:text-slate-200 focus-visible:outline-amber-300 active:translate-y-px"
            >
              <X className="h-4 w-4" />
            </button>

            {/* 头部 */}
            <div className="px-7 pb-6 pt-7">
              <div className="flex items-start gap-4">
                <div className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-amber-300/25 bg-amber-400/10 text-amber-300">
                  <KeyRound className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-amber-300/70">
                    Membership
                  </p>
                  <h2
                    id="tts-vip-title"
                    className="mt-1 text-2xl font-semibold tracking-[-0.02em] text-slate-50"
                  >
                    开通 VIP，解锁高级功能
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-slate-400">
                    免费版仍可朗读、调语速、下载 MP3。下面这些功能仅 VIP 可用。
                  </p>
                </div>
              </div>
            </div>

            {/* 功能清单：纵向列表，不用四张一模一样的卡片 */}
            <div className="border-t border-white/10">
              {VIP_FEATURES.map(({ icon: Icon, name, desc }) => (
                <div
                  key={name}
                  className="flex items-center gap-3 border-b border-white/[0.06] px-7 py-3.5"
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/5 text-slate-300 ring-1 ring-white/10">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-100">{name}</p>
                    <p className="mt-0.5 truncate text-xs text-slate-500">{desc}</p>
                  </div>
                  <span className="rounded-full border border-amber-300/20 bg-amber-400/10 px-2 py-0.5 text-[10px] font-medium text-amber-200">
                    VIP
                  </span>
                </div>
              ))}
            </div>

            {/* 领取说明 */}
            <div className="mx-7 mt-6 rounded-xl border border-amber-300/20 bg-amber-400/[0.06] p-4">
              <div className="flex items-start gap-3">
                <Gift className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <div>
                  <p className="text-sm font-medium text-amber-100">目前只通过客服免费领取</p>
                  <p className="mt-1 text-xs leading-5 text-slate-400">
                    暂未开放自助付费。领取后刷新页面即可生效。
                  </p>
                </div>
              </div>
            </div>

            {/* 操作区 */}
            <div className="mt-6 flex flex-col gap-3 border-t border-white/10 px-7 py-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 text-[11px] text-slate-500">
                <ShieldCheck className="h-3.5 w-3.5" />
                无需付费 · 免费版可基础朗读
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex h-11 items-center justify-center rounded-lg px-4 text-sm text-slate-400 outline outline-2 outline-transparent outline-offset-2 transition-colors hover:bg-white/5 hover:text-slate-100 focus-visible:outline-amber-300 active:translate-y-px"
                >
                  稍后再说
                </button>
                {user ? (
                  <Link
                    href={`/cs?agent=portal&prefill=${encodeURIComponent('500天纪念奖励')}`}
                    onClick={onClose}
                    className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg bg-amber-300 px-4 text-sm font-semibold text-slate-950 outline outline-2 outline-transparent outline-offset-2 transition-colors hover:bg-amber-200 focus-visible:outline-amber-300 active:translate-y-px"
                  >
                    去客服领取
                    <ArrowUpRight className="h-4 w-4" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={onRequireLogin}
                    className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg bg-amber-300 px-4 text-sm font-semibold text-slate-950 outline outline-2 outline-transparent outline-offset-2 transition-colors hover:bg-amber-200 focus-visible:outline-amber-300 active:translate-y-px"
                  >
                    先登录
                    <ArrowUpRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
