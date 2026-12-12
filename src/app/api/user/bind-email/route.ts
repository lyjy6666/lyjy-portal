import { NextRequest } from 'next/server';
import { sql, initDb } from '@/lib/db';
import { verifyPassword, hashPassword, isHashed } from '@/lib/password';
import { verifyCode } from '@/app/api/email-code/route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * 老用户绑定邮箱：用户名 + 密码 + 邮箱 + 验证码。
 * 密码必须在服务端验证过才允许改邮箱，避免别人拿你的用户名抢绑。
 */
export async function POST(request: NextRequest) {
  let body: { username?: unknown; password?: unknown; email?: unknown; code?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: '请求格式错误' }, { status: 400 });
  }

  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const code = typeof body.code === 'string' ? body.code.trim() : '';

  if (!username || !password || !email || !code) {
    return Response.json({ error: '请填写用户名、密码、邮箱和验证码' }, { status: 400 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ error: '请填写有效的邮箱地址' }, { status: 400 });
  }

  try {
    await initDb();

    // 先验证密码（老明文账号兼容）
    const rows = await sql`SELECT id, username, password, email FROM users WHERE username = ${username}`;
    const user = rows[0];
    if (!user || !(await verifyPassword(password, String(user.password)))) {
      return Response.json({ error: '用户名或密码错误' }, { status: 401 });
    }
    if (user.email) {
      return Response.json({ error: '这个账号已经绑定过邮箱了' }, { status: 409 });
    }

    // 再验证邮箱验证码
    const verified = await verifyCode(email, 'bind', code);
    if (!verified.ok) return Response.json({ error: verified.error }, { status: 400 });

    // 邮箱唯一性：已绑到别的账号就拒绝
    const taken = await sql`SELECT id FROM users WHERE email = ${email}`;
    if (taken.length) {
      return Response.json({ error: '这个邮箱已绑定到其他账号' }, { status: 409 });
    }

    await sql`UPDATE users SET email = ${email} WHERE id = ${user.id}`;

    // 顺手把老明文密码升级成哈希
    if (!isHashed(String(user.password))) {
      try {
        const hashed = await hashPassword(password);
        await sql`UPDATE users SET password = ${hashed} WHERE id = ${user.id}`;
      } catch (err) {
        console.error('绑定时密码升级失败（不影响绑定）:', err);
      }
    }

    return Response.json({ ok: true, username: user.username, email, message: '邮箱绑定成功' });
  } catch (err) {
    console.error('bind email error:', err);
    return Response.json({ error: '绑定失败，请稍后重试' }, { status: 500 });
  }
}
