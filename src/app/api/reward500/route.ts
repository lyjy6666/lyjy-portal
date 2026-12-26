import { NextRequest } from 'next/server';
import nodemailer from 'nodemailer';
import { sql, initDb } from '@/lib/db';
import { verifyCode } from '@/app/api/email-code/route';

// nodemailer 需要 Node 运行时
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** 验证码有效期与长度 */
const CODE_TTL = 10 * 60_000;

/** 简单内存限流：同一 IP 60 秒最多 3 次发码（重启清零，个人项目够用） */
const rateMap = new Map<string, number[]>();
const RATE_WINDOW = 60_000;
const RATE_MAX = 3;

function clientIp(req: NextRequest): string {
  const xff = req.headers.get('x-forwarded-for') || '';
  return (xff.split(',')[0] || '').trim() || 'unknown';
}

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const arr = (rateMap.get(ip) ?? []).filter((t) => now - t < RATE_WINDOW);
  if (arr.length >= RATE_MAX) {
    rateMap.set(ip, arr);
    return true;
  }
  arr.push(now);
  rateMap.set(ip, arr);
  return false;
}

function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const email = raw.trim().toLowerCase();
  if (email.length > 254) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

/** 生成 6 位数字验证码 */
function newCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function mailConfig() {
  const host = process.env.MAIL_HOST;
  const user = process.env.MAIL_USER;
  const pass = process.env.MAIL_PASS;
  if (!host || !user || !pass) return null;
  return {
    host,
    port: Number(process.env.MAIL_PORT) || 465,
    secure: (process.env.MAIL_SECURE ?? 'true') !== 'false',
    user,
    pass,
  };
}

/**
 * GET：查询某邮箱是否已领取（前端回显用）
 * POST：action='send' 发验证码 / action='claim' 校验并开通永久会员
 */
export async function POST(request: NextRequest) {
  let body: { action?: string; email?: unknown; code?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: '请求格式错误' }, { status: 400 });
  }

  const email = normalizeEmail(body.email);
  if (!email) {
    return Response.json({ error: '请填写有效的邮箱地址' }, { status: 400 });
  }

  const cfg = mailConfig();
  if (!cfg) {
    return Response.json({ error: '邮件通道尚未配置，暂时无法发放' }, { status: 503 });
  }

  try {
    await initDb();
  } catch (err) {
    console.error('reward500 db init error:', err);
    return Response.json({ error: '数据库暂时不可用' }, { status: 500 });
  }

  /* ---------- 校验并开通 ---------- */
  if (body.action === 'claim') {
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    if (!/^\d{6}$/.test(code)) {
      return Response.json({ error: '请输入 6 位数字验证码' }, { status: 400 });
    }

    try {
      const verified = await verifyCode(email, 'reward', code);
      if (!verified.ok) return Response.json({ error: verified.error }, { status: 400 });

      // 标记领取（幂等）
      await sql`
        INSERT INTO reward_500_members (email, claimed_at, code)
        VALUES (${email}, NOW(), '')
        ON CONFLICT (email) DO UPDATE SET claimed_at = COALESCE(reward_500_members.claimed_at, NOW())
      `;

      // 同步全站账号：优先更新已有邮箱用户，没有就新建一个（username 用邮箱）
      // 密码随机，用户之后可用邮箱+随机密码登录，也可通过绑定流程换绑
      const randomPass = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
      const rows = await sql`
        INSERT INTO users (username, password, email, is_vip, vip_trial_used, vip_expires_at)
        VALUES (${email}, ${randomPass}, ${email}, TRUE, TRUE, '2099-12-31T23:59:59+08:00')
        ON CONFLICT (email) DO UPDATE
          SET is_vip = TRUE, vip_trial_used = TRUE, vip_expires_at = '2099-12-31T23:59:59+08:00'
        RETURNING id, username, email
      `;

      return Response.json({
        ok: true,
        email,
        userId: rows[0]?.id,
        vipExpiresAt: '2099-12-31T23:59:59+08:00',
        message: '永久会员已开通',
      });
    } catch (err) {
      console.error('reward500 claim error:', err);
      return Response.json({ error: '开通失败，请联系站长' }, { status: 500 });
    }
  }

  return Response.json({ error: '未知操作' }, { status: 400 });
}
