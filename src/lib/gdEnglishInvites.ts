import { createHash } from 'node:crypto';
import { ensureGdEnglishInvitesTable, sql } from './db';

/**
 * 广东高考英语听说模拟平台 · 邀请码内测名单（服务端专用）
 *
 * 只存 SHA-256 摘要，明文邀请码不进仓库；核销记录写进 gd_english_invites，
 * 每个码只能用一次（5 个旧码 + 3 个新码）。不要从客户端组件导入。
 */
const INVITE_HASHES = [
  // 旧 5 个
  '93d6152cdf1b19dcbc30db4d15b1861dd0085d5c8c6331930d86c537a0a848cd',
  'e66de7d73f214ce1a8bfb533475e45c7728ef1d3f41b1051f61ee9989ce676cc',
  'cd69c8bb3f207c59e90f5814dca3535e1cd29938deb62a5565f1ed61c2789b1e',
  '605b7aefb7aea33cfbe3b59a2e6efc0b51eec468b05a45e55eaca28b7c6f09f4',
  'bc5a791a58bbd9f1ddc0942de7842c1f88c63c2b1c8b7ffa4425cd73dc9b56fc',
  // 新 3 个
  '4993ab27b3f9802e94efd3f6de96c780da43d4e453dc585fb24816324f166121',
  '9542abae239abe2bf145def8a77c91f701cfe02b94cf136fcc5094248f41bfee',
  '20aecb397590ef44a842e84d698412278a8749f7720f89154e0c2044164d7e4e',
];

export type InviteResult =
  | { ok: true }
  | { ok: false; reason: 'invalid' | 'used' | 'error' };

/** 该用户是否已核销过任意一张邀请码 */
export async function hasRedeemedGdEnglishInvite(uid: number): Promise<boolean> {
  try {
    await ensureGdEnglishInvitesTable();
    const rows = (await sql`SELECT code_hash FROM gd_english_invites WHERE used_by = ${uid} LIMIT 1`) as unknown as Array<{ code_hash: string }>;
    return rows.length > 0;
  } catch {
    return false;
  }
}

export async function consumeGdEnglishInvite(raw: string, uid: number): Promise<InviteResult> {
  const code = raw.trim().toUpperCase();
  if (!/^[A-Z0-9]{16}$/.test(code)) return { ok: false, reason: 'invalid' };
  const hash = createHash('sha256').update(code).digest('hex');
  if (!INVITE_HASHES.includes(hash)) return { ok: false, reason: 'invalid' };

  try {
    await ensureGdEnglishInvitesTable();
    // 同一用户重复提交时幂等通过，不消耗第二个码
    const mine = (await sql`SELECT code_hash FROM gd_english_invites WHERE used_by = ${uid} LIMIT 1`) as unknown as Array<{ code_hash: string }>;
    if (mine.length > 0) return { ok: true };

    // 主键冲突说明这个码已被别人核销过
    const inserted = (await sql`
      INSERT INTO gd_english_invites (code_hash, used_by)
      VALUES (${hash}, ${uid})
      ON CONFLICT (code_hash) DO NOTHING
      RETURNING code_hash
    `) as unknown as Array<{ code_hash: string }>;
    return inserted.length > 0 ? { ok: true } : { ok: false, reason: 'used' };
  } catch (err) {
    console.error('consumeGdEnglishInvite failed:', err);
    return { ok: false, reason: 'error' };
  }
}
