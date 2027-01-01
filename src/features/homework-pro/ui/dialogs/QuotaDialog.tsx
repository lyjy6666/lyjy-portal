'use client';

import Link from 'next/link';
import { Check, Crown, Gift } from 'lucide-react';
import { usePro } from '../../hooks/ProContext';
import {
  BASE_DAILY_BUDGET,
  DAILY_BUDGET,
  USAGE_PROMO_DETAIL,
  useIsVip,
} from '../../hooks/useAiUsage';
import { ProDialog } from '../common/bits';

/**
 * AI 用量与 VIP 说明。
 * 免费版用基础额度，VIP 用 5 倍额度；VIP 目前只通过客服免费领取，没有付费通道。
 */
const FREE_FEATURES = [
  '拍照 / 语音记作业',
  'AI 批改',
  'AI 用时推测',
  'AI 智能排期',
  'AI 问答（基础额度）',
];

const VIP_FEATURES = [
  '免费版全部能力',
  '模型 A 每日 10 万 token',
  '模型 B 每日 30 万 token',
];

const REWARD_URL = `/cs?agent=portal&prefill=${encodeURIComponent('500天纪念奖励')}`;

export function QuotaDialog() {
  const { dialog, closeDialog } = usePro();
  const isVip = useIsVip();

  return (
    <ProDialog
      open={dialog === 'quota'}
      onOpenChange={(v) => { if (!v) closeDialog(); }}
      title="AI 用量与 VIP"
      desc="免费版每日 1 万-3 万 token，VIP 用户享 10 万-30 万 token 每天。VIP 目前只通过客服免费领取，暂不开放付费。"
      className="sm:max-w-[720px]"
    >
      <div className="hw-quota-grid">
        {/* 免费版 */}
        <section className="hw-quota-card" data-current={!isVip ? 'true' : undefined}>
          <div className="flex items-center justify-between gap-2">
            <p className="hw-eyebrow">免费版</p>
            {!isVip && <span className="hw-chip" data-active="true">当前使用</span>}
          </div>
          <p className="hw-quota-price">免费</p>
          <p className="hw-label">
            模型 A {BASE_DAILY_BUDGET.A.toLocaleString()} / 模型 B {BASE_DAILY_BUDGET.B.toLocaleString()} tokens 每日
          </p>
          <p className="hw-label opacity-80">基础额度，每天 0 点归零。</p>
          <ul className="hw-quota-list">
            {FREE_FEATURES.map((f) => (
              <li key={f}><Check size={12} /> {f}</li>
            ))}
          </ul>
          <button type="button" className="hw-btn mt-auto" data-variant="ghost" disabled={isVip}>
            {isVip ? '已开通 VIP' : '当前方案'}
          </button>
        </section>

        {/* VIP：客服免费领取 */}
        <section className="hw-quota-card" data-current={isVip ? 'true' : undefined} data-featured="true">
          <div className="flex items-center justify-between gap-2">
            <p className="hw-eyebrow">VIP</p>
            <Crown size={15} />
          </div>
          <p className="hw-quota-price">客服领取</p>
          <p className="hw-label hw-num">
            模型 A {DAILY_BUDGET.A.toLocaleString()} / 模型 B {DAILY_BUDGET.B.toLocaleString()} tokens 每日
          </p>
          <p className="hw-label opacity-80">{USAGE_PROMO_DETAIL}</p>
          <ul className="hw-quota-list">
            {VIP_FEATURES.map((f) => (
              <li key={f}><Check size={12} /> {f}</li>
            ))}
          </ul>
          {isVip ? (
            <button type="button" className="hw-btn mt-auto" data-variant="ghost" disabled>
              已领取，刷新页面生效
            </button>
          ) : (
            <Link
              href={REWARD_URL}
              onClick={closeDialog}
              className="hw-btn mt-auto justify-center"
              data-variant="primary"
            >
              <Gift size={14} /> 去客服免费领取
            </Link>
          )}
        </section>
      </div>

      <p className="hw-label mt-3 border-t pt-3" style={{ borderColor: 'var(--hw-rule)' }}>
        用量进度是本站按真实 token 做的本地估算，不是平台账单；VIP 状态由客服领取后写入全站登录态。
      </p>
    </ProDialog>
  );
}
