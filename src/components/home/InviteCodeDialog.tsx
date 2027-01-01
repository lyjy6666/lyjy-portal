'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, ExternalLink, KeyRound, Loader2, LogIn } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { getUnifiedUser, onAuthChange, type UnifiedUser } from '@/lib/unifiedAuth';

export const GD_ENGLISH_INVITE_EVENT = 'lyjy:gd-english-invite';

/** 广东高考英语听说模拟平台 · 邀请码内测弹窗（先登录，一码一次） */
export default function InviteCodeDialog() {
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState<UnifiedUser | null>(null);
  const [code, setCode] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'ok' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [enterUrl, setEnterUrl] = useState<string | null>(null);

  useEffect(() => {
    setUser(getUnifiedUser());
    return onAuthChange(() => setUser(getUnifiedUser()));
  }, []);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(GD_ENGLISH_INVITE_EVENT, onOpen);
    return () => window.removeEventListener(GD_ENGLISH_INVITE_EVENT, onOpen);
  }, []);

  const storageKey = user ? `lyjy_gd_english_invite_ok_${user.id}` : '';

  useEffect(() => {
    if (!open || !user?.token) return;
    let cancelled = false;
    setState('idle');
    setMessage('');
    fetch('/api/gd-english-speaking/invite', {
      headers: { Authorization: `Bearer ${user.token}` },
      cache: 'no-store',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { verified?: boolean; enterUrl?: string | null } | null) => {
        if (cancelled) return;
        if (data?.verified) {
          setState('ok');
          setEnterUrl(data.enterUrl || null);
          setMessage('你的账号已核销过邀请码，可直接进入平台。');
          try { localStorage.setItem(storageKey, '1'); } catch { /* 忽略 */ }
        }
      })
      .catch(() => { /* 网络失败时忽略，仍可手动输入 */ });
    return () => { cancelled = true; };
  }, [open, storageKey, user?.token]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (state === 'sending' || !user?.token) return;
    setState('sending');
    setMessage('');
    try {
      const res = await fetch('/api/gd-english-speaking/invite', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${user.token}`,
        },
        body: JSON.stringify({ code }),
      });
      const data = (await res.json()) as { ok?: boolean; code?: string; message?: string; enterUrl?: string | null };
      if (data.ok) {
        setState('ok');
        setEnterUrl(data.enterUrl || null);
        setMessage(data.enterUrl ? '邀请码验证通过，现在可以直接进入平台练习。' : '邀请码验证通过并已核销，内测资格已记录；平台入口配置完成后会在这里提供。');
        try { localStorage.setItem(storageKey, '1'); } catch { /* 忽略 */ }
      } else {
        setState('error');
        setMessage(data.message ?? '邀请码无效，请核对后重试');
      }
    } catch {
      setState('error');
      setMessage('网络异常，请稍后重试');
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-[420px] border-white/10 bg-slate-900/95 text-white shadow-2xl shadow-black/50 backdrop-blur-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-semibold text-sky-100">
            <KeyRound size={17} className="text-sky-400" />
            广东高考英语听说模拟平台 · 邀请码内测
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed text-slate-400">
            需先登录，再输入 16 位邀请码验证内测资格；每个邀请码仅限使用一次，正式上线后仅 VIP 用户可用。
          </DialogDescription>
        </DialogHeader>

        {state === 'ok' ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-4 text-center">
              <CheckCircle2 size={28} className="mx-auto text-emerald-300" />
              <p className="mt-2 text-sm font-medium text-emerald-100">验证成功</p>
              <p className="mt-1 text-xs leading-relaxed text-emerald-200/80">{message}</p>
            </div>
            {enterUrl && (
              <div className="space-y-2">
                <a
                  href={enterUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/25 py-2.5 text-sm font-semibold text-emerald-50 transition hover:bg-emerald-500/35"
                >
                  进入英语听说模拟平台 <ExternalLink size={15} />
                </a>
                <p className="text-center text-[11px] leading-relaxed text-slate-400">
                  需在新标签页打开并授权麦克风；首次进入后 30 天内再次打开无需重复验证。
                </p>
              </div>
            )}
          </div>
        ) : !user?.token ? (
          <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-4 text-center">
            <p className="text-sm font-medium text-amber-100">请先登录</p>
            <p className="mt-1 text-xs leading-relaxed text-amber-200/75">登录后才能核销邀请码，避免被他人冒领。</p>
            <a
              href="/login?next=%2F"
              onClick={() => setOpen(false)}
              className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/20 px-4 py-2 text-xs font-semibold text-amber-100 transition hover:bg-amber-500/30"
            >
              <LogIn size={14} /> 去登录
            </a>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <input
              type="text"
              value={code}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16));
                if (state === 'error') { setState('idle'); setMessage(''); }
              }}
              placeholder="请输入 16 位邀请码"
              aria-label="邀请码"
              autoComplete="off"
              spellCheck={false}
              maxLength={16}
              className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 font-mono text-sm tracking-[0.18em] text-white placeholder:font-sans placeholder:tracking-normal placeholder:text-slate-500 focus:border-sky-400/60 focus:outline-none"
            />
            {state === 'error' && (
              <p className="text-xs text-rose-300" role="alert">{message}</p>
            )}
            <button
              type="submit"
              disabled={state === 'sending' || code.length !== 16}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-sky-400/40 bg-sky-500/20 py-2.5 text-sm font-semibold text-sky-100 transition hover:bg-sky-500/30 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {state === 'sending' ? <Loader2 size={16} className="animate-spin" /> : <KeyRound size={16} />}
              {state === 'sending' ? '验证中…' : '验证邀请码'}
            </button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
