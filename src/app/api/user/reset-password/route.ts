import { NextRequest, NextResponse } from 'next/server';
import { initDb, sql } from '@/lib/db';
import { hashPassword } from '@/lib/password';
import { verifyCode } from '@/app/api/email-code/route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const email = raw.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254 ? email : null;
}

/**
 * 忘记密码：邮箱验证码校验通过后重置密码。
 * 新密码统一写成 scrypt 格式；作业与语音朗读的登录都已兼容这一格式。
 */
export async function POST(request: NextRequest) {
  let body: { email?: unknown; code?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: '请求格式错误' }, { status: 400 });
  }

  const email = normalizeEmail(body.email);
  const code = typeof body.code === 'string' ? body.code.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!email) return NextResponse.json({ error: '请填写有效的邮箱地址' }, { status: 400 });
  if (!/^\d{6}$/.test(code)) return NextResponse.json({ error: '请输入 6 位数字验证码' }, { status: 400 });
  if (password.length < 8 || password.length > 128) {
    return NextResponse.json({ error: '新密码长度需在 8 到 128 位之间' }, { status: 400 });
  }

  try {
    await initDb();
  } catch (err) {
    console.error('reset-password db init error:', err);
    return NextResponse.json({ error: '数据库暂时不可用' }, { status: 500 });
  }

  const verified = await verifyCode(email, 'reset', code);
  if (!verified.ok) return NextResponse.json({ error: verified.error || '验证码无效' }, { status: 400 });

  try {
    const rows = await sql`SELECT id FROM users WHERE email = ${email}`;
    if (!rows.length) return NextResponse.json({ error: '该邮箱尚未注册账号' }, { status: 404 });

    const passwordHash = await hashPassword(password);
    await sql`UPDATE users SET password = ${passwordHash} WHERE email = ${email}`;
    return NextResponse.json({ ok: true, message: '密码已重置，请用新密码登录' });
  } catch (err) {
    console.error('reset-password error:', err);
    return NextResponse.json({ error: '重置失败，请稍后重试' }, { status: 500 });
  }
}
