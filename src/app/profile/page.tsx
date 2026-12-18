'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  ArrowRight,
  BookOpen,
  Crown,
  GraduationCap,
  Headset,
  Home,
  LogOut,
  Mic,
  Sparkles,
  User,
} from 'lucide-react';
import {
  clearUnifiedUser,
  getUnifiedUser,
  onAuthChange,
  type UnifiedUser,
} from '@/lib/unifiedAuth';
import styles from './profile.module.css';

const LINKS = [
  { href: '/', label: '导航首页', desc: '全站入口', icon: Home },
  { href: '/tts', label: '语音朗读', desc: '在线合成与音频工具', icon: Mic },
  { href: '/homework/pro', label: '作业管理系统 Pro', desc: '任务、排期与 AI 问答', icon: GraduationCap },
  { href: '/anniversary', label: '500 天纪念日', desc: '星轨、时光机、时间胶囊', icon: Sparkles },
  { href: '/cs', label: '智能客服', desc: 'VIP 领取与站点咨询', icon: Headset },
];

const REWARD_URL = `/cs?agent=portal&prefill=${encodeURIComponent('500天纪念奖励')}`;

export default function ProfilePage() {
  const [user, setUser] = useState<UnifiedUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setUser(getUnifiedUser());
    setReady(true);
    return onAuthChange(() => setUser(getUnifiedUser()));
  }, []);

  if (!ready) return null;

  if (!user) {
    return (
      <main className={styles.shell}>
        <div className={styles.card}>
          <div className={styles.avatar}>
            <User size={24} />
          </div>
          <p className={styles.eyebrow}>LYJY ACCOUNT</p>
          <h1 className={styles.title}>还没有登录</h1>
          <p className={styles.desc}>登录后在这里查看你的账号信息和全站会员状态。</p>
          <Link href="/login?next=/profile" className={styles.primary}>
            去登录 <ArrowRight size={16} />
          </Link>
          <Link href="/" className={styles.secondary}>返回导航首页</Link>
        </div>
      </main>
    );
  }

  const initials = (user.email ?? user.username).slice(0, 2).toUpperCase();
  const vipExpiry = user.vipExpiresAt ? new Date(user.vipExpiresAt) : null;
  const vipValid = Boolean(user.isVip && (!vipExpiry || vipExpiry.getTime() > Date.now()));

  const logout = () => {
    clearUnifiedUser();
    toast('已退出登录');
  };

  return (
    <main className={styles.shell}>
      <div className={styles.wrap}>
        <header className={styles.header}>
          <div className={styles.avatar}>{initials}</div>
          <div className={styles.identity}>
            <p className={styles.eyebrow}>LYJY ACCOUNT</p>
            <h1 className={styles.title}>{user.email ?? user.username}</h1>
            <div className={styles.badges}>
              <span className={styles.badge}>全站统一账号</span>
              {vipValid ? (
                <span className={styles.vipBadge}>
                  <Crown size={12} /> 永久会员
                </span>
              ) : (
                <Link href={REWARD_URL} className={styles.vipLink}>
                  <Crown size={12} /> 开通 VIP
                </Link>
              )}
            </div>
          </div>
          <Link href="/" className={styles.back}>返回首页</Link>
        </header>

        <div className={styles.grid}>
          <section className={styles.card}>
            <div className={styles.cardHead}>
              <BookOpen size={16} />
              <h2>账号信息</h2>
            </div>
            <dl className={styles.info}>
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
                <dd>{vipValid ? '已开通' : '免费版'}</dd>
              </div>
              <div>
                <dt>有效期</dt>
                <dd>
                  {vipExpiry && !Number.isNaN(vipExpiry.getTime())
                    ? vipExpiry.getFullYear() >= 2099
                      ? '永久'
                      : vipExpiry.toLocaleString('zh-CN')
                    : '—'}
                </dd>
              </div>
            </dl>
          </section>

          <section className={styles.card}>
            <div className={styles.cardHead}>
              <Headset size={16} />
              <h2>会员说明</h2>
            </div>
            <p className={styles.cardText}>
              {vipValid
                ? '你的会员在全站通用：语音朗读高级功能与作业 AI 加倍额度都已解锁。'
                : '免费版可以用基础朗读和作业 AI 基础额度。VIP 目前通过客服免费领取，暂不开放付费。'}
            </p>
            {!vipValid ? (
              <Link href={REWARD_URL} className={styles.primary}>
                去客服免费领取 VIP <ArrowRight size={15} />
              </Link>
            ) : (
              <p className={styles.hint}>权益已生效，无需重复领取。</p>
            )}
          </section>
        </div>

        <section className={styles.card}>
          <div className={styles.cardHead}>
            <Home size={16} />
            <h2>快捷入口</h2>
          </div>
          <div className={styles.linkGrid}>
            {LINKS.map(({ href, label, desc, icon: Icon }) => (
              <Link key={href} href={href} className={styles.linkCard}>
                <span className={styles.linkIcon}>
                  <Icon size={17} />
                </span>
                <span>
                  <strong>{label}</strong>
                  <small>{desc}</small>
                </span>
                <ArrowRight size={15} className={styles.linkArrow} />
              </Link>
            ))}
          </div>
        </section>

        <button type="button" className={styles.logout} onClick={logout}>
          <LogOut size={15} /> 退出全站登录
        </button>
      </div>
    </main>
  );
}
