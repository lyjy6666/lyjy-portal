'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, KeyRound, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export const GD_ENGLISH_INVITE_EVENT = 'lyjy:gd-english-invite';
const STORAGE_KEY = 'lyjy_gd_english_invite_ok';

/** 广东高考英语听说模拟平台 · 邀请码内测弹窗 */
export default function InviteCodeDialog() {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'ok' | 'error'>('idle');
  const [message, setMessage] = useState('');

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(GD_ENGLISH_INVITE_EVENT, onOpen);
    return () => window.removeEventListener(GD_ENGLISH_INVITE_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    try {
      if (localStorage.getItem(STORAGE_KEY) === '1') {
        setState('ok');
        setMessage('邀请码已验证，内测资格已记录。');
      }
    } catch {
      /* 隐私模式下忽略 */
    }
  }, [open]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (state === 'sending') return;
    setState('sending');
    setMessage('');
    try {
      const res = await fetch('/api/gd-english-speaking/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string };
      if (data.ok) {
        setState('ok');
        setMessage('邀请码验证通过，内测资格已记录；平台开放后会在这里提供入口。');
        try { localStorage.setItem(STORAGE_KEY, '1'); } catch { /* 忽略 */ }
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
            输入 16 位邀请码验证内测资格。目前仅凭邀请码体验，正式上线后仅 VIP 用户可用。
          </DialogDescription>
        </DialogHeader>

        {state === 'ok' ? (
          <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-4 text-center">
            <CheckCircle2 size={28} className="mx-auto text-emerald-300" />
            <p className="mt-2 text-sm font-medium text-emerald-100">验证成功</p>
            <p className="mt-1 text-xs leading-relaxed text-emerald-200/80">{message}</p>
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
