'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  Crown,
  Gauge,
  GraduationCap,
  Headset,
  Home,
  LogOut,
  Mic,
  Minus,
  ScanText,
  Sparkles,
  User,
} from 'lucide-react';
import {
  clearUnifiedUser,
  getUnifiedUser,
  onAuthChange,
  syncVipFromCloud,
  type UnifiedUser,
} from '@/lib/unifiedAuth';
import AccountBar, { AccountGlows } from '@/components/account/AccountBar';
import { useClearGlow } from '@/components/account/useClearGlow';
import '@/components/account/clearAccount.css';

const LINKS = [
  { href: '/', label: '导航首页', desc: '全站入口', icon: Home },
  { href: '/tts', label: '语音朗读', desc: '在线合成与音频工具', icon: Mic },
  { href: '/homework/pro', label: '作业管理系统 Pro', desc: '任务、排期与 AI 问答', icon: GraduationCap },
  { href: '/anniversary', label: '500 天纪念日', desc: '星轨、时光机、时间胶囊', icon: Sparkles },
  { href: '/cs', label: '智能客服', desc: 'VIP 领取与站点咨询', icon: Headset },
];

const REWARD_URL = `/cs?agent=portal&prefill=${encodeURIComponent('500天纪念奖励')}`;

const MEMBERSHIP_ROWS = [
  {
    name: 'AI 模型用量',
    free: '模型 A 每日 1 万 token，模型 B 每日 3 万 token',
    vip: '模型 A 每日 10 万 token，模型 B 每日 30 万 token',
    icon: Gauge,
  },
  {
    name: '基础朗读',
    free: '14 种音色、语速与音量调节、下载 MP3、生成历史',
    vip: '免费版全部能力',
    icon: Mic,
  },
  {
    name: '长文本朗读',
    free: '普通模式，一次最多 3000 字',
    vip: '长文本模式，一次最多 10000 字',
    icon: BookOpen,
  },
  {
    name: '图片识别 OCR',
    free: '不可使用',
    vip: '拍照即转文字，识别后直接朗读',
    icon: ScanText,
  },
  {
    name: '背景音乐与混音',
    free: '不可使用',
    vip: '自定义上传配乐，导出语音 + 配乐 WAV',
    icon: Headset,
  },
  {
    name: '音频编辑器',
    free: '不可使用',
    vip: '剪切、合并、淡变、静音',
    icon: Sparkles,
  },
  {
    name: '开通方式',
    free: '注册后即可使用',
    vip: '联系客服免费领取，暂不开放付费',
    icon: Crown,
  },
  {
    name: '生效范围',
    free: '全站通用',
    vip: '全站通用，领取后同步生效',
    icon: Check,
  },
];

export default function ProfilePage() {
  useClearGlow();
  const [user, setUser] = useState<UnifiedUser | null>(null);
  const [ready, setReady] = useState(false);
  const [showVip, setShowVip] = useState(false);

  useEffect(() => {
    setUser(getUnifiedUser());
    setReady(true);
    // 会员状态以云端数据库为准：打开时对一次，本地那份只是缓存
    void syncVipFromCloud().then((latest) => { if (latest) setUser(latest); });
    return onAuthChange(() => setUser(getUnifiedUser()));
  }, []);

  // 还没读到登录态：先把桌面铺上，免得深色的站点底色闪一下
  if (!ready) return <main className="cl-acc-desk" data-cl-account />;

  if (!user) {
    return (
      <main className="cl-acc-desk cl-acc-desk--center" data-cl-account>
        <AccountGlows />
        <div className="cl-acc-window cl-acc-window--narrow">
          <AccountBar title="个人主页" />
          <div className="cl-acc-body">
            <span className="cl-acc-avatar"><User size={22} /></span>
            <p className="cl-acc-eyebrow">LYJY ACCOUNT</p>
            <h1 className="cl-acc-title">还没有登录</h1>
            <p className="cl-acc-text">登录后在这里查看你的账号信息和全站会员状态。</p>
            <div className="cl-acc-stack">
              <Link href="/login?next=/profile" className="cl-acc-btn cl-acc-btn--primary cl-acc-btn--block">
                去登录 <ArrowRight size={16} />
              </Link>
              <Link href="/" className="cl-acc-btn cl-acc-btn--block">返回导航首页</Link>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const initials = (user.email ?? user.username).slice(0, 2).toUpperCase();
  const vipExpiry = user.vipExpiresAt ? new Date(user.vipExpiresAt) : null;
  const vipValid = Boolean(user.isVip && (!vipExpiry || vipExpiry.getTime() > Date.now()));
  const expiryText = vipExpiry && !Number.isNaN(vipExpiry.getTime())
    ? (vipExpiry.getFullYear() >= 2099 ? '永久' : vipExpiry.toLocaleString('zh-CN'))
    : '—';

  const logout = () => {
    clearUnifiedUser();
    toast('已退出登录');
  };

  return (
    <main className="cl-acc-desk" data-cl-account>
      <AccountGlows />
      <div className="cl-acc-window">
        <AccountBar title="个人主页" back={{ href: '/', label: '返回首页' }} />

        <div className="cl-acc-body cl-acc-grid">
          <section className="cl-acc-hero cl-acc-area-hero" aria-label="账号与会员状态">
            <div className="cl-acc-identity">
              <span className="cl-acc-avatar">{initials}</span>
              <div className="cl-acc-identity-text">
                <p className="cl-acc-eyebrow">LYJY ACCOUNT · 全站统一账号</p>
                <h1 className="cl-acc-title cl-acc-title--hero">{user.email ?? user.username}</h1>
                <div className="cl-acc-badges">
                  {vipValid ? (
                    <span className="cl-acc-chip cl-acc-chip--gold">
                      <Crown size={12} /> 永久会员
                    </span>
                  ) : (
                    <span className="cl-acc-chip">免费版</span>
                  )}
                </div>
              </div>
            </div>
            <div className="cl-acc-status">
              <span className="cl-acc-eyebrow">会员状态</span>
              <span className={`cl-acc-status-value${vipValid ? ' cl-acc-status-value--vip' : ''}`}>
                {vipValid ? '已开通 VIP' : '免费版'}
              </span>
              <span className="cl-acc-note">
                {vipValid ? `有效期：${expiryText}` : '开通后全站同步生效，暂不开放付费。'}
              </span>
              {vipValid ? (
                <span className="cl-acc-chip cl-acc-chip--ok">
                  <Check size={12} /> 权益已生效，无需重复领取
                </span>
              ) : (
                <Link href={REWARD_URL} className="cl-acc-btn cl-acc-btn--primary">
                  去客服免费领取 VIP <ArrowRight size={15} />
                </Link>
              )}
            </div>
          </section>

          <section className="cl-acc-card cl-acc-area-account" aria-labelledby="acc-info-title">
            <div className="cl-acc-card-head">
              <BookOpen size={16} />
              <h2 id="acc-info-title">账号信息</h2>
            </div>
            <dl className="cl-acc-rows">
              <div>
                <dt>账号 ID</dt>
                <dd>{user.id}</dd>
              </div>
              <div>
                <dt>用户名</dt>
                <dd>{user.username}</dd>
              </div>
              <div>
                <dt>登录邮箱</dt>
                <dd>{user.email ?? '未绑定'}</dd>
              </div>
              <div>
                <dt>会员状态</dt>
                <dd>{vipValid ? '已开通 VIP' : '免费版'}</dd>
              </div>
              <div>
                <dt>有效期</dt>
                <dd>{expiryText}</dd>
              </div>
            </dl>
          </section>

          <section className="cl-acc-card cl-acc-area-membership" id="membership" aria-labelledby="acc-vip-title">
            <div className="cl-acc-card-head">
              <Crown size={16} />
              <h2 id="acc-vip-title">会员权益</h2>
            </div>
            <p className="cl-acc-text">
              免费版与 VIP 的区别如下。VIP 目前仅通过客服免费领取，暂不开放付费；领取后全站同步生效。
            </p>
            <button
              type="button"
              className="cl-acc-btn cl-acc-btn--toggle"
              onClick={() => setShowVip((v) => !v)}
              aria-expanded={showVip}
              aria-controls="acc-vip-compare"
            >
              <span>{showVip ? '收起 VIP 权益' : '查看 VIP'}</span>
              <ChevronDown size={16} />
            </button>

            {showVip ? (
              <div className="cl-acc-panel" id="acc-vip-compare">
                <div className="cl-acc-compare">
                  <div className="cl-acc-cmp-head" aria-hidden="true">
                    <span>权益</span>
                    <span>免费版</span>
                    <span>VIP</span>
                  </div>
                  {MEMBERSHIP_ROWS.map(({ name, free, vip, icon: Icon }) => (
                    <div className="cl-acc-cmp-row" key={name}>
                      <div className="cl-acc-cmp-name">
                        <Icon size={15} aria-hidden="true" />
                        <strong>{name}</strong>
                      </div>
                      <div className="cl-acc-cmp-free" data-label="免费版">
                        {/* 只有「不可使用」才画一道横线；免费版也有的，照实写 */}
                        {free === '不可使用' ? <Minus size={13} aria-hidden="true" /> : null}
                        <span>{free}</span>
                      </div>
                      <div className="cl-acc-cmp-vip" data-label="VIP">
                        <Check size={13} aria-hidden="true" />
                        <span>{vip}</span>
                      </div>
                    </div>
                  ))}
                </div>
                <p className="cl-acc-note cl-acc-panel-note">
                  AI 模型用量按每一次调用返回的真实 token 累计，每天 0 点归零；这是本站用量估算，不是平台账单余额。
                </p>
                <div className="cl-acc-panel-foot">
                  {vipValid ? (
                    <span className="cl-acc-chip cl-acc-chip--ok">你的 VIP 权益已生效，无需重复领取。</span>
                  ) : (
                    <Link href={REWARD_URL} className="cl-acc-btn cl-acc-btn--primary">
                      去客服免费领取 VIP <ArrowRight size={15} />
                    </Link>
                  )}
                </div>
              </div>
            ) : null}
          </section>

          <section className="cl-acc-card cl-acc-area-links" aria-labelledby="acc-links-title">
            <div className="cl-acc-card-head">
              <Home size={16} />
              <h2 id="acc-links-title">快捷入口</h2>
            </div>
            <div className="cl-acc-tiles">
              {LINKS.map(({ href, label, desc, icon: Icon }) => (
                <Link key={href} href={href} className="cl-acc-tile">
                  <span className="cl-acc-tile-ico">
                    <Icon size={16} />
                  </span>
                  <span className="cl-acc-tile-text">
                    <span className="cl-acc-tile-name">{label}</span>
                    <span className="cl-acc-tile-sub">{desc}</span>
                  </span>
                  <ArrowRight size={15} className="cl-acc-tile-arrow" />
                </Link>
              ))}
            </div>
          </section>

          <div className="cl-acc-logout-row cl-acc-area-logout">
            <button type="button" className="cl-acc-btn cl-acc-btn--ghost cl-acc-btn--danger" onClick={logout}>
              <LogOut size={15} /> 退出全站登录
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
