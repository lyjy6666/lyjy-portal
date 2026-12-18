'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  ArrowRight,
  BookOpen,
  Check,
  Crown,
  Gauge,
  GraduationCap,
  Headset,
  Home,
  LogOut,
  Mic,
  Minus,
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

const TTS_FREE = [
  '基础文字转语音与 14 种音色',
  '语速、语音音量调节',
  '下载 MP3',
  '生成历史与本机缓存',
  'Edge 合成失败时浏览器降级朗读',
];

const TTS_VIP = [
  '免费版全部能力',
  '长文本朗读，一次最多 10000 字',
  '图片识别 OCR，拍照即转文字',
  '背景音乐上传与混音导出 WAV',
  '音频编辑器：剪切、合并、淡变、静音',
];

const MEMBERSHIP_ROWS = [
  {
    name: 'AI 模型用量',
    free: '模型 A 每日 1 万 token，模型 B 每日 3 万 token',
    vip: '模型 A 每日 10 万 token，模型 B 每日 30 万 token',
    icon: Gauge,
  },
  {
    name: '语音朗读',
    free: '基础朗读、语速调节、下载 MP3、生成历史',
    vip: '免费版全部能力，另解锁长文本朗读、图片识别、背景音乐与混音导出、音频编辑器',
    icon: Mic,
  },
  {
    name: '开通方式',
    free: '注册后即可使用',
    vip: '联系客服免费领取，暂不开放付费',
    icon: Crown,
  },
];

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
                <dd>{vipValid ? '已开通 VIP' : '免费版'}</dd>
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
              <Gauge size={16} />
              <h2>AI 模型用量</h2>
            </div>
            <p className={styles.cardText}>
              免费版每日 1 万-3 万 token，VIP 用户享 10 万-30 万 token 每天。
            </p>
            <p className={styles.cardText}>
              用量按每一次调用返回的真实 token 累计，每天 0 点归零；这是本站用量估算，不是平台账单余额。
            </p>
            <div className={styles.actions}>
              <Link href="/homework/pro" className={styles.primary}>
                AI 用量 <ArrowRight size={15} />
              </Link>
              {!vipValid ? (
                <Link href={REWARD_URL} className={styles.secondary}>
                  开通 VIP
                </Link>
              ) : null}
            </div>
          </section>
        </div>

        <section className={styles.card} id="membership">
          <div className={styles.cardHead}>
            <Crown size={16} />
            <h2>会员权益对比</h2>
          </div>
          <p className={styles.cardText}>
            免费版和 VIP 的区别如下。VIP 目前仅通过客服免费领取，暂不开放付费；领取后全站同步生效。
          </p>
          <div className={styles.compare}>
            <div className={styles.compareHead} aria-hidden="true">
              <span>权益</span>
              <span>免费版</span>
              <span>VIP</span>
            </div>
            {MEMBERSHIP_ROWS.map(({ name, free, vip, icon: Icon }) => (
              <div className={styles.compareRow} key={name}>
                <div className={styles.compareName}>
                  <Icon size={15} aria-hidden="true" />
                  <strong>{name}</strong>
                </div>
                <div className={styles.compareFree} data-label="免费版">
                  <Minus size={13} aria-hidden="true" />
                  <span>{free}</span>
                </div>
                <div className={styles.compareVip} data-label="VIP">
                  <Check size={13} aria-hidden="true" />
                  <span>{vip}</span>
                </div>
              </div>
            ))}
          </div>
          <div className={styles.membershipFoot}>
            {vipValid ? (
              <p className={styles.hint}>你的 VIP 权益已生效，无需重复领取。</p>
            ) : (
              <Link href={REWARD_URL} className={styles.primary}>
                去客服免费领取 VIP <ArrowRight size={15} />
              </Link>
            )}
          </div>
        </section>

        <section className={styles.card}>
          <div className={styles.cardHead}>
            <Mic size={16} />
            <h2>语音朗读权益</h2>
          </div>
          <p className={styles.cardText}>
            免费版满足日常朗读；VIP 面向长文、图片转文字和音频加工。VIP 目前通过客服免费领取。
          </p>
          <div className={styles.planGrid}>
            <div className={styles.planCard}>
              <div className={styles.planTitle}>
                <Minus size={14} /> 免费版
              </div>
              <ul className={styles.planList}>
                {TTS_FREE.map((item) => (
                  <li key={item}>
                    <Check size={13} /> {item}
                  </li>
                ))}
              </ul>
            </div>
            <div className={styles.planCard} data-vip="true">
              <div className={styles.planTitle}>
                <Crown size={14} /> VIP
              </div>
              <ul className={styles.planList}>
                {TTS_VIP.map((item) => (
                  <li key={item}>
                    <Check size={13} /> {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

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
