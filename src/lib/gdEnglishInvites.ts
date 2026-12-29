import { createHash, timingSafeEqual } from 'node:crypto';

/**
 * 广东高考英语听说模拟平台 · 邀请码内测名单（服务端专用）
 *
 * 只存 SHA-256 摘要，明文邀请码不进仓库；API 路由校验后返回结果。
 * 不要从客户端组件导入这个文件。
 */
const INVITE_HASHES = [
  '93d6152cdf1b19dcbc30db4d15b1861dd0085d5c8c6331930d86c537a0a848cd',
  'e66de7d73f214ce1a8bfb533475e45c7728ef1d3f41b1051f61ee9989ce676cc',
  'cd69c8bb3f207c59e90f5814dca3535e1cd29938deb62a5565f1ed61c2789b1e',
  '605b7aefb7aea33cfbe3b59a2e6efc0b51eec468b05a45e55eaca28b7c6f09f4',
  'bc5a791a58bbd9f1ddc0942de7842c1f88c63c2b1c8b7ffa4425cd73dc9b56fc',
];

export function verifyGdEnglishInvite(raw: string): boolean {
  const code = raw.trim().toUpperCase();
  if (!/^[A-Z0-9]{16}$/.test(code)) return false;
  const hash = createHash('sha256').update(code).digest();
  return INVITE_HASHES.some((hex) => timingSafeEqual(hash, Buffer.from(hex, 'hex')));
}
