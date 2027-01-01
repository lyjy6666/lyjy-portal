import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { requireProUser } from '@/lib/homeworkAuth';
import { consumeGdEnglishInvite, hasRedeemedGdEnglishInvite } from '@/lib/gdEnglishInvites';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** 只有已核销用户才能拿到的隧道直达地址（含门禁钥匙，仅服务端环境变量配置） */
function buildEnterUrl(): string | null {
  const base = (process.env.CELST_PUBLIC_URL || '').trim().replace(/\/+$/, '');
  if (!base || !/^https?:\/\//.test(base)) return null;
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(base);
  const key = (process.env.CELST_GATE_KEY || '').trim();
  return key && !isLocal ? `${base}/?gate_key=${encodeURIComponent(key)}` : base;
}

/** 查询当前登录用户是否已核销过邀请码 */
export async function GET(request: NextRequest) {
  const uid = requireProUser(request);
  if (!uid) return NextResponse.json({ ok: false, code: 'login_required', message: '请先登录' }, { status: 401 });
  const verified = await hasRedeemedGdEnglishInvite(uid);
  return NextResponse.json({ ok: true, verified, enterUrl: verified ? buildEnterUrl() : null });
}

/** 先登录（验签 Bearer），再一次性核销邀请码 */
export async function POST(request: NextRequest) {
  const uid = requireProUser(request);
  if (!uid) {
    return NextResponse.json({ ok: false, code: 'login_required', message: '请先登录后再输入邀请码' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: '请求格式不正确' }, { status: 400 });
  }

  const code =
    body && typeof body === 'object' && 'code' in body && typeof (body as { code?: unknown }).code === 'string'
      ? (body as { code: string }).code
      : '';

  const result = await consumeGdEnglishInvite(code, uid);
  if (!result.ok) {
    const message =
      result.reason === 'used' ? '该邀请码已被使用，请换一个'
        : result.reason === 'error' ? '核销失败，请稍后重试'
          : '邀请码无效，请核对后重试';
    return NextResponse.json({ ok: false, reason: result.reason, message }, { status: 200 });
  }

  return NextResponse.json({ ok: true, message: '邀请码已验证', enterUrl: buildEnterUrl() });
}
