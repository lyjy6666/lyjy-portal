'use client';

import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  ArrowLeft,
  CircleAlert,
  Crown,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react';
import {
  clearUnifiedUser,
  getUnifiedUser,
  onAuthChange,
  setUnifiedUser,
  vipOf,
  type UnifiedUser,
} from '@/lib/unifiedAuth';
import AccountBar, { AccountGlows } from '@/components/account/AccountBar';
import { useClearGlow } from '@/components/account/useClearGlow';
import { useCountUp } from '@/components/account/useCountUp';
import { getAnniversaryPhase } from '@/components/home/anniversaryPhase';
import { SITE_START, formatDate } from '@/data/anniversaryDates';
import '@/components/account/clearAccount.css';

type Mode = 'login' | 'register' | 'bind' | 'reset';

const MODES: { id: Mode; label: string }[] = [
  { id: 'login', label: '登录' },
  { id: 'register', label: '注册' },
  { id: 'bind', label: '老账号绑定' },
];

/** 分段滑块停在第几格 */
const MODE_INDEX: Record<Mode, number> = { login: 0, register: 1, bind: 2, reset: 0 };

/** 每种方式自己的标题和一句话说明 */
const MODE_COPY: Record<Mode, { title: string; desc: string }> = {
  login: { title: '登录 LYJY', desc: '一个账号通全站：首页、语音朗读、作业管理与个人主页。' },
  register: { title: '注册账号', desc: '注册后全站通用：首页、语音朗读、作业管理与个人主页。' },
  bind: { title: '老账号绑定邮箱', desc: '绑定以后用邮箱登录，原来的账号和数据都还在。' },
  reset: { title: '找回密码', desc: '用注册邮箱接收验证码，验证通过后设置新密码。' },
};

function safeNext(raw: string | null): string {
  if (!raw) return '/profile';
  return raw.startsWith('/') && !raw.startsWith('//') ? raw : '/profile';
}

export default function LoginPage() {
  useClearGlow();
  const router = useRouter();
  const [user, setUser] = useState<UnifiedUser | null>(null);
  const [backTo, setBackTo] = useState('/profile');
  const [mode, setMode] = useState<Mode>('login');
  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [codeWait, setCodeWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setUser(getUnifiedUser());
    const params = new URLSearchParams(window.location.search);
    setBackTo(safeNext(params.get('next')));
    return onAuthChange(() => setUser(getUnifiedUser()));
  }, []);

  // 这个站从建站到今天走了多少天：和首页倒计时胶囊用的是同一个函数，两边永远一致
  const [days, setDays] = useState(0);
  useEffect(() => {
    const phase = getAnniversaryPhase();
    setDays(phase ? Math.max(0, 500 - phase.days) : 0);
  }, []);
  const shownDays = useCountUp(days);

  const switchMode = (next: Mode) => {
    setMode(next);
    setError('');
  };

  const sendCode = async () => {
    const mail = (mode === 'reset' ? account : email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
      setError('请填写有效的邮箱地址');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/email-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send',
          purpose: mode === 'bind' ? 'bind' : mode === 'reset' ? 'reset' : 'register',
          email: mail,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || '验证码发送失败');
      toast.success('验证码已发送，10 分钟内有效');
      setCodeWait(60);
      const timer = window.setInterval(() => {
        setCodeWait((n) => {
          if (n <= 1) {
            window.clearInterval(timer);
            return 0;
          }
          return n - 1;
        });
      }, 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : '验证码发送失败');
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    setError('');
    const mail = (mode === 'reset' ? account : email).trim().toLowerCase();

    if (mode === 'login') {
      if (!account.trim() || !password) {
        setError('请填写邮箱和密码');
        return;
      }
      setBusy(true);
      try {
        const res = await fetch('/api/homework/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: account.trim().toLowerCase(), password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) throw new Error(data.error || '登录失败');
        // 会员状态以云端数据库为准：登录接口把它从 users 表带回来
        setUnifiedUser({
          id: data.user.id,
          username: data.user.username,
          email: data.user.email ?? account.trim().toLowerCase(),
          token: data.token,
          ...vipOf(data.user, getUnifiedUser()),
        });
        toast.success('登录成功，全站生效');
        router.replace(backTo);
      } catch (err) {
        setError(err instanceof Error ? err.message : '登录失败');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (mode === 'bind') {
      if (!account.trim() || !password || !mail || !/^\d{6}$/.test(code.trim())) {
        setError('请填写用户名、密码、邮箱和 6 位验证码');
        return;
      }
      setBusy(true);
      try {
        const res = await fetch('/api/user/bind-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: account.trim(), password, email: mail, code: code.trim() }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || '绑定失败');
        toast.success('邮箱绑定成功，请用邮箱登录');
        setMode('login');
        setAccount(mail);
        setPassword('');
        setCode('');
      } catch (err) {
        setError(err instanceof Error ? err.message : '绑定失败');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (mode === 'reset') {
      if (!mail || !/^\d{6}$/.test(code.trim()) || password.length < 8) {
        setError('请填写邮箱、6 位验证码和至少 8 位的新密码');
        return;
      }
      setBusy(true);
      try {
        const res = await fetch('/api/user/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: mail, code: code.trim(), password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || '重置失败');
        toast.success('密码已重置，请用新密码登录');
        setMode('login');
        setAccount(mail);
        setPassword('');
        setCode('');
      } catch (err) {
        setError(err instanceof Error ? err.message : '重置失败');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!account.trim() || !password || !mail || !/^\d{6}$/.test(code.trim())) {
      setError('请填写用户名、密码、邮箱和 6 位验证码');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/homework/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: account.trim(), password, email: mail, code: code.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || '注册失败');
      setUnifiedUser({
        id: data.user.id,
        username: data.user.username,
        email: data.user.email ?? mail,
        token: data.token,
        ...vipOf(data.user, getUnifiedUser()),
      });
      toast.success('注册成功，全站生效');
      router.replace(backTo);
    } catch (err) {
      setError(err instanceof Error ? err.message : '注册失败');
    } finally {
      setBusy(false);
    }
  };

  const logout = () => {
    clearUnifiedUser();
    toast('已退出登录');
  };

  /** 回车和点按钮走同一条路 */
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submit();
  };

  if (user) {
    const initials = (user.email ?? user.username).slice(0, 2).toUpperCase();
    return (
      <main className="cl-acc-desk cl-acc-desk--center" data-cl-account>
        <AccountGlows />
        <div className="cl-acc-window cl-acc-window--narrow">
          <AccountBar title="LYJY 统一账号" back={{ href: '/', label: '返回导航首页' }} />
          <div className="cl-acc-body">
            <div className="cl-acc-who">
              <span className="cl-acc-avatar">{initials}</span>
              <div>
                <p className="cl-acc-eyebrow">LYJY ACCOUNT</p>
                <h1 className="cl-acc-title">已登录</h1>
              </div>
            </div>
            <p className="cl-acc-text">当前账号在全站通用，无需重复登录。</p>
            <div className="cl-acc-account">
              <span>{user.email ?? user.username}</span>
              {user.isVip ? (
                <span className="cl-acc-chip cl-acc-chip--gold">
                  <Crown size={12} /> 永久会员
                </span>
              ) : null}
            </div>
            <div className="cl-acc-stack">
              <Link href="/profile" className="cl-acc-btn cl-acc-btn--primary cl-acc-btn--block">
                <User size={16} /> 进入个人主页
              </Link>
              <Link href={backTo} className="cl-acc-btn cl-acc-btn--block">返回原页面</Link>
              <button type="button" className="cl-acc-btn cl-acc-btn--ghost cl-acc-btn--danger" onClick={logout}>
                <LogOut size={15} /> 退出登录
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const isMail = mode === 'login' || mode === 'reset';
  const copy = MODE_COPY[mode];

  return (
    <main className="cl-acc-desk cl-acc-desk--center" data-cl-account>
      <AccountGlows />
      <div className="cl-acc-window cl-acc-window--login">
        <AccountBar title="LYJY 统一账号" back={{ href: '/', label: '返回导航首页' }} />
        <div className="cl-acc-login">
          {/* 品牌区：站标、星轨、这个站走了多少天 */}
          <section className="cl-acc-stage cl-acc-in" style={{ '--i': 0 } as CSSProperties} aria-label="LYJY 统一账号">
            <span
              className="cl-acc-orbit"
              aria-hidden="true"
              style={{ '--r': '190px', '--t': '38s' } as CSSProperties}
            />
            <span
              className="cl-acc-orbit"
              aria-hidden="true"
              style={{
                '--r': '320px',
                '--t': '54s',
                '--dir': 'reverse',
                '--dot': 'var(--acc-emerald)',
                '--dot-halo': 'var(--acc-emerald-soft)',
              } as CSSProperties}
            />
            <span
              className="cl-acc-orbit"
              aria-hidden="true"
              style={{ '--r': '470px', '--t': '72s', '--dot': '#c9932e', '--dot-halo': 'var(--acc-gold-soft)' } as CSSProperties}
            />
            <span className="cl-acc-stage-mark">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/lyjy-icon.svg" alt="" width={48} height={48} draggable={false} />
            </span>
            <p className="cl-acc-eyebrow">LYJY 统一账号</p>
            <p className="cl-acc-days" aria-label={`这个站已经走了 ${days} 天`}>
              <span className="cl-acc-days-num" aria-hidden="true">{shownDays}</span>
              <span className="cl-acc-days-unit" aria-hidden="true">天</span>
            </p>
            <p className="cl-acc-text">
              从 {formatDate(SITE_START)} 到今天，这个小站一直在长。一个账号，通全站。
            </p>
            <div className="cl-acc-badges" aria-hidden="true">
              <span className="cl-acc-chip">导航系统</span>
              <span className="cl-acc-chip">语音朗读</span>
              <span className="cl-acc-chip">作业管理</span>
              <span className="cl-acc-chip">个人主页</span>
            </div>
          </section>

          {/* 表单区 */}
          <div className="cl-acc-formcol">
            <form className="cl-acc-form" noValidate onSubmit={onSubmit}>
              <div className="cl-acc-in" style={{ '--i': 1 } as CSSProperties}>
                <h1 className="cl-acc-title">{copy.title}</h1>
                <p className="cl-acc-text">{copy.desc}</p>
              </div>

              {mode === 'reset' ? null : (
                <div
                  className="cl-acc-seg cl-acc-in"
                  style={{ '--seg-count': MODES.length, '--i': 2 } as CSSProperties}
                  role="tablist"
                  aria-label="登录方式"
                >
                  <span
                    className="cl-acc-seg-thumb"
                    aria-hidden="true"
                    style={{ transform: `translateX(${MODE_INDEX[mode] * 100}%)` }}
                  />
                  {MODES.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={mode === item.id}
                      className="cl-acc-seg-btn"
                      data-active={mode === item.id ? 'true' : undefined}
                      onClick={() => switchMode(item.id)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}

              {/* 输入区跟着登录方式变：换一种方式就重新浮入一次 */}
              <div key={mode} className="cl-acc-in" style={{ '--i': 3 } as CSSProperties}>
                <div className="cl-acc-field">
                  <label className="cl-acc-label" htmlFor="acc-account">
                    {isMail ? '邮箱' : mode === 'register' ? '用户名' : '用户名（老账号）'}
                  </label>
                  <div className="cl-acc-input">
                    <User size={16} aria-hidden="true" />
                    <input
                      id="acc-account"
                      type={isMail ? 'email' : 'text'}
                      value={account}
                      onChange={(e) => setAccount(e.target.value)}
                      placeholder={isMail ? 'name@example.com' : '请输入用户名'}
                      autoComplete={isMail ? 'email' : 'username'}
                    />
                  </div>
                </div>

                <div className="cl-acc-field">
                  <span className="cl-acc-label">
                    <label htmlFor="acc-password">{mode === 'reset' ? '新密码' : '密码'}</label>
                    {mode === 'login' ? (
                      <button type="button" className="cl-acc-link" onClick={() => switchMode('reset')}>
                        忘记密码？
                      </button>
                    ) : null}
                  </span>
                  <div className="cl-acc-input">
                    <Lock size={16} aria-hidden="true" />
                    <input
                      id="acc-password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'reset' ? '至少 8 位新密码' : mode === 'login' ? '登录密码' : '设置密码'}
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    />
                  </div>
                </div>

                {mode === 'register' || mode === 'bind' ? (
                  <div className="cl-acc-field">
                    <label className="cl-acc-label" htmlFor="acc-email">邮箱</label>
                    <div className="cl-acc-input">
                      <Mail size={16} aria-hidden="true" />
                      <input
                        id="acc-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@example.com"
                        autoComplete="email"
                      />
                    </div>
                  </div>
                ) : null}

                {mode !== 'login' ? (
                  <div className="cl-acc-field">
                    <label className="cl-acc-label" htmlFor="acc-code">验证码</label>
                    <div className="cl-acc-row">
                      <div className="cl-acc-input">
                        <KeyRound size={16} aria-hidden="true" />
                        <input
                          id="acc-code"
                          value={code}
                          onChange={(e) => setCode(e.target.value)}
                          placeholder="6 位数字"
                          maxLength={6}
                          inputMode="numeric"
                          autoComplete="one-time-code"
                        />
                      </div>
                      <button
                        type="button"
                        className="cl-acc-btn cl-acc-btn--slot"
                        onClick={() => void sendCode()}
                        disabled={busy || codeWait > 0}
                      >
                        {codeWait > 0 ? `${codeWait}s` : busy ? '发送中' : '发验证码'}
                      </button>
                    </div>
                  </div>
                ) : null}

                {error ? (
                  <p className="cl-acc-error" role="alert">
                    <CircleAlert size={14} aria-hidden="true" />
                    {error}
                  </p>
                ) : null}

                <button type="submit" className="cl-acc-btn cl-acc-btn--primary cl-acc-btn--block" disabled={busy}>
                  {busy ? '处理中…' : mode === 'login' ? '登录' : mode === 'register' ? '注册' : mode === 'bind' ? '绑定邮箱' : '重置密码'}
                </button>

                {mode === 'reset' ? (
                  <div className="cl-acc-center">
                    <button type="button" className="cl-acc-btn cl-acc-btn--ghost" onClick={() => switchMode('login')}>
                      <ArrowLeft size={14} /> 返回登录
                    </button>
                  </div>
                ) : null}
              </div>

              <p className="cl-acc-note cl-acc-foot cl-acc-in" style={{ '--i': 4 } as CSSProperties}>
                <ShieldCheck size={13} aria-hidden="true" />
                登录态统一保存在本机，退出后全站同步失效。
              </p>
            </form>
          </div>
        </div>
      </div>
    </main>
  );
}
