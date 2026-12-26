/**
 * 全站统一登录态。
 *
 * 后端所有站共用 users 表，但过去各站把登录结果存在各自的 localStorage key
 * （homeworkUser / tts_user），互不相通。这里用公共 key `lyjy_user` 承载统一会话：
 * 任一站登录/退出，其他站通过 storage 事件（跨标签页）和自定义事件（同标签页）感知。
 *
 * 字段兼容：homeworkUser 里的 token（作业 Pro 签名凭证）继续保留在原 key，
 * 统一态里也带一份，Pro 版初始化时两者都看。
 */

const KEY = 'lyjy_user';
/** 同标签页内的登录态变化通知 */
export const AUTH_EVENT = 'lyjy_auth_change';

export type UnifiedUser = {
  id: number;
  username: string;
  email: string | null;
  isVip?: boolean;
  vipExpiresAt?: string | null;
  /** 作业 Pro 的签名凭证，仅 homework API 认 */
  token?: string;
};

export function getUnifiedUser(): UnifiedUser | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const u = JSON.parse(raw) as UnifiedUser;
    if (!u || typeof u.id !== 'number') return null;
    return u;
  } catch {
    return null;
  }
}

export function setUnifiedUser(user: UnifiedUser): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(user));
    window.dispatchEvent(new Event(AUTH_EVENT));
  } catch {
    /* 隐私模式下存不了：本次会话内仍可用 */
  }
}

export function clearUnifiedUser(): void {
  try {
    localStorage.removeItem(KEY);
    window.dispatchEvent(new Event(AUTH_EVENT));
  } catch {
    /* 忽略 */
  }
}

/** 登录接口带回来的会员字段；旧接口没带时这两项是 undefined */
export type ServerVip = { isVip?: boolean; vipExpiresAt?: string | null };

/**
 * 会员状态以云端数据库为准（登录接口从 users 表带回来的那一份数）。
 * 只有接口没带这两个字段时，才退回本地记着的。
 */
export function vipOf(server: ServerVip | undefined, prev: UnifiedUser | null): Pick<UnifiedUser, 'isVip' | 'vipExpiresAt'> {
  if (server && typeof server.isVip === 'boolean') {
    return { isVip: server.isVip, vipExpiresAt: server.vipExpiresAt ?? null };
  }
  return { isVip: prev?.isVip ?? false, vipExpiresAt: prev?.vipExpiresAt ?? null };
}

/**
 * 向云端核对一次会员状态，以数据库为准改写本地登录态。
 * 本地那份只是缓存：领取之后、换设备、清了浏览器数据，它都可能过期或丢失。
 * 网络失败或查不到时什么都不做。
 */
export async function syncVipFromCloud(): Promise<UnifiedUser | null> {
  const current = getUnifiedUser();
  if (!current) return null;
  try {
    const res = await fetch('/api/tts/vip/status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: current.id }),
    });
    const data: { success?: boolean; user?: { id?: number; isVip?: boolean; vipExpiresAt?: string | null } } = await res.json();
    const remote = data?.user;
    if (!res.ok || !data?.success || !remote || Number(remote.id) !== current.id || typeof remote.isVip !== 'boolean') {
      return null;
    }
    const stamp = (v?: string | null) => (v ? new Date(v).getTime() : Number.NaN);
    const changed = remote.isVip !== Boolean(current.isVip)
      || stamp(remote.vipExpiresAt) !== stamp(current.vipExpiresAt);
    const next: UnifiedUser = { ...current, isVip: remote.isVip, vipExpiresAt: remote.vipExpiresAt ?? null };
    if (changed) setUnifiedUser(next);
    return next;
  } catch {
    return null;
  }
}

/** 订阅登录态变化：storage 事件管跨标签页，自定义事件管同标签页 */
export function onAuthChange(cb: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) cb();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(AUTH_EVENT, cb);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(AUTH_EVENT, cb);
  };
}
