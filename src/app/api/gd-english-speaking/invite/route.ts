import { NextResponse } from 'next/server';
import { verifyGdEnglishInvite } from '@/lib/gdEnglishInvites';

export async function POST(request: Request) {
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

  if (!verifyGdEnglishInvite(code)) {
    return NextResponse.json({ ok: false, message: '邀请码无效，请核对后重试' }, { status: 200 });
  }

  return NextResponse.json({ ok: true, message: '邀请码已验证' });
}
