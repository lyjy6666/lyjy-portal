import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { verifyPassword, hashPassword, isHashed } from '@/lib/password';
import { signHomeworkToken } from '@/lib/homeworkAuth';

export async function POST(request: NextRequest) {
  try {
    const { username, password } = await request.json();

    if (!username || !password) {
      return NextResponse.json({ error: '请输入邮箱和密码' }, { status: 400 });
    }
    // 全站强制邮箱登录：用户名只用于老账号绑定邮箱流程，不再能登录
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(username)) {
      return NextResponse.json({ error: '请用邮箱登录；老账号请先绑定邮箱' }, { status: 400 });
    }
    const users = await sql`
      SELECT id, username, password, is_vip, vip_expires_at
      FROM users WHERE email = ${username.toLowerCase()}
    `;

    if (users.length === 0) {
      return NextResponse.json({ error: '用户不存在' }, { status: 401 });
    }

    const user = users[0];
    const stored = String(user.password);

    if (!(await verifyPassword(password, stored))) {
      return NextResponse.json({ error: '密码错误' }, { status: 401 });
    }

    // 老账号仍是明文：登录成功时透明升级为 scrypt 哈希。
    // WHERE password = 明文 防止并发重复升级；原版前端不读 token，零感知。
    if (!isHashed(stored)) {
      try {
        const hashed = await hashPassword(password);
        await sql`UPDATE users SET password = ${hashed} WHERE id = ${user.id} AND password = ${stored}`;
      } catch (err) {
        console.error('密码升级失败（不影响本次登录）:', err);
      }
    }

    const id = Number(user.id);
    // 会员状态从数据库带回来：全站以这份为准，换设备、清了浏览器数据也不会丢
    const vipExpiresAt = user.vip_expires_at ? new Date(user.vip_expires_at).toISOString() : null;
    const exp = vipExpiresAt ? new Date(vipExpiresAt).getTime() : Number.NaN;
    const isVip = Number.isNaN(exp) ? Boolean(user.is_vip) : exp > Date.now();
    return NextResponse.json({
      success: true,
      user: { id, username: user.username, isVip, vipExpiresAt },
      token: signHomeworkToken(id),
    });
  } catch (error) {
    console.error('登录失败:', error);
    return NextResponse.json({ error: '登录失败，请重试' }, { status: 500 });
  }
}
