import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { hashPassword } from '@/lib/password';
import { signHomeworkToken } from '@/lib/homeworkAuth';
import { verifyCode } from '@/app/api/email-code/route';

export async function POST(request: NextRequest) {
  try {
    const { username, password, email, code } = await request.json();

    if (!username || !password || !email || !code) {
      return NextResponse.json({ error: '请填写用户名、邮箱、验证码和密码' }, { status: 400 });
    }

    if (username.length < 2) {
      return NextResponse.json({ error: '用户名至少需要2个字符' }, { status: 400 });
    }
    const normalizedEmail = String(email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return NextResponse.json({ error: '请填写有效的邮箱地址' }, { status: 400 });
    }

    if (password.length < 4) {
      return NextResponse.json({ error: '密码至少需要4个字符' }, { status: 400 });
    }

    // 邮箱验证码必须先通过
    const verified = await verifyCode(normalizedEmail, 'register', String(code).trim());
    if (!verified.ok) return NextResponse.json({ error: verified.error }, { status: 400 });

    const existingUsers = await sql`SELECT id FROM users WHERE username = ${username} OR email = ${normalizedEmail}`;
    if (existingUsers.length > 0) {
      return NextResponse.json({ error: '用户名或邮箱已存在' }, { status: 409 });
    }

    // 新账号一律写哈希；旧明文账号在下次登录时由 login 路由透明升级
    const hashed = await hashPassword(password);
    const newUsers = await sql`
      INSERT INTO users (username, password, email)
      VALUES (${username}, ${hashed}, ${normalizedEmail})
      RETURNING id, username, email
    `;

    const newUser = newUsers[0];
    const id = Number(newUser.id);
    return NextResponse.json({
      success: true,
      user: { id, username: newUser.username, email: newUser.email, isVip: false, vipExpiresAt: null },
      token: signHomeworkToken(id),
    });
  } catch (error) {
    console.error('注册失败:', error);
    return NextResponse.json({ error: '注册失败，请重试' }, { status: 500 });
  }
}
