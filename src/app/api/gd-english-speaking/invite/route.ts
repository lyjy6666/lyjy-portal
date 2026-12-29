import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { requireProUser } from '@/lib/homeworkAuth';
import { consumeGdEnglishInvite } from '@/lib/gdEnglishInvites';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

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

  return NextResponse.json({ ok: true, message: '邀请码已验证' });
}
