import { NextRequest } from 'next/server';
import nodemailer from 'nodemailer';
import { sql, initDb } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CODE_TTL = 10 * 60_000;

/** purpose 白名单：别让调用方拿去发任意内容的邮件 */
const PURPOSES = {
  register: { subject: '注册验证码', body: '完成 LYJY 全站账号注册' },
  bind: { subject: '绑定邮箱验证码', body: '把邮箱绑定到你的 LYJY 老账号' },
  reward: { subject: '500 天纪念奖励验证码', body: '领取 LYJY 全站永久会员' },
  reset: { subject: '找回密码验证码', body: '重置你的 LYJY 全站账号密码' },
} as const;
type Purpose = keyof typeof PURPOSES;

const rateMap = new Map<string, number[]>();
function rateLimited(ip: string): boolean {
  const now = Date.now();
  const arr = (rateMap.get(ip) ?? []).filter((t) => now - t < 60_000);
  if (arr.length >= 3) { rateMap.set(ip, arr); return true; }
  arr.push(now);
  rateMap.set(ip, arr);
  return false;
}

function clientIp(req: NextRequest): string {
  const xff = req.headers.get('x-forwarded-for') || '';
  return (xff.split(',')[0] || '').trim() || 'unknown';
}

function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const email = raw.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254 ? email : null;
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

/** 校验验证码（供其他 API 内部调用，不经过 HTTP） */
export async function verifyCode(email: string, purpose: Purpose, code: string): Promise<{ ok: boolean; error?: string }> {
  await initDb();
  const rows = await sql`
    SELECT code, sent_at, used_at FROM email_codes WHERE email = ${email} AND purpose = ${purpose}
  `;
  const row = rows[0];
  if (!row) return { ok: false, error: '请先发送验证码' };
  if (row.used_at) return { ok: false, error: '验证码已使用，请重新发送' };
  const sentAt = new Date(row.sent_at).getTime();
  if (!Number.isFinite(sentAt) || Date.now() - sentAt > CODE_TTL) {
    return { ok: false, error: '验证码已过期，请重新发送' };
  }
  if (row.code !== code) {
    await sql`UPDATE email_codes SET code = '' WHERE email = ${email} AND purpose = ${purpose}`;
    return { ok: false, error: '验证码不对，请重新发送' };
  }
  await sql`UPDATE email_codes SET used_at = NOW() WHERE email = ${email} AND purpose = ${purpose}`;
  return { ok: true };
}

export async function POST(request: NextRequest) {
  let body: { action?: string; email?: unknown; purpose?: unknown; code?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: '请求格式错误' }, { status: 400 });
  }

  const email = normalizeEmail(body.email);
  const purpose = body.purpose as Purpose;
  if (!email) return Response.json({ error: '请填写有效的邮箱地址' }, { status: 400 });
  if (!Object.prototype.hasOwnProperty.call(PURPOSES, purpose)) {
    return Response.json({ error: '用途不合法' }, { status: 400 });
  }

  const cfg = mailConfig();
  if (!cfg) return Response.json({ error: '邮件通道尚未配置，暂时无法发送' }, { status: 503 });

  try {
    await initDb();
  } catch (err) {
    console.error('email-code db init error:', err);
    return Response.json({ error: '数据库暂时不可用' }, { status: 500 });
  }

  if (body.action === 'send') {
    if (rateLimited(clientIp(request))) {
      return Response.json({ error: '发送太频繁，请稍后再试' }, { status: 429 });
    }
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const meta = PURPOSES[purpose];
    try {
      await sql`
        INSERT INTO email_codes (email, purpose, code, sent_at, used_at)
        VALUES (${email}, ${purpose}, ${code}, NOW(), NULL)
        ON CONFLICT (email, purpose) DO UPDATE
          SET code = EXCLUDED.code, sent_at = NOW(), used_at = NULL
      `;
      const transporter = nodemailer.createTransport({
        host: cfg.host, port: cfg.port, secure: cfg.secure,
        auth: { user: cfg.user, pass: cfg.pass },
      });
      await transporter.sendMail({
        from: `"LYJY导航" <${cfg.user}>`,
        to: email,
        subject: `[LYJY] ${meta.subject}`,
        text: `你的验证码是：${code}\n\n${meta.body}。\n10 分钟内有效，请勿转发给他人。\n若非本人操作，忽略即可。`,
      });
      return Response.json({ ok: true, message: '验证码已发送，10 分钟内有效' });
    } catch (err) {
      console.error('email-code send error:', err);
      return Response.json({ error: '验证码发送失败，请检查邮箱配置后重试' }, { status: 500 });
    }
  }

  if (body.action === 'check') {
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    if (!/^\d{6}$/.test(code)) return Response.json({ ok: false, error: '请输入 6 位数字验证码' });
    const result = await verifyCode(email, purpose, code);
    return Response.json(result);
  }

  return Response.json({ error: '未知操作' }, { status: 400 });
}
