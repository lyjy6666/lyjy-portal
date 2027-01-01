import { apiFetch } from './client';
import type { UserInfo } from '../core/types';

type AuthResponse = { success: boolean; user: { id: number; username: string }; token?: string; error?: string };

async function call(
  path: string,
  username: string,
  password: string,
  email?: string,
  code?: string,
): Promise<UserInfo> {
  const data = await apiFetch<AuthResponse>(path, {
    method: 'POST',
    body: JSON.stringify({
      username,
      password,
      ...(email ? { email } : {}),
      ...(code ? { code } : {}),
    }),
  });
  if (!data.success || !data.user) throw new Error(data.error || '登录失败');
  return { id: Number(data.user.id), username: data.user.username, token: data.token || '' };
}

export const authApi = {
  /** 登录：用户名或邮箱都可以 */
  login: (username: string, password: string) => call('/api/homework/auth/login', username, password),
  /** 注册：必须带邮箱和验证码 */
  register: (username: string, password: string, email: string, code: string) =>
    call('/api/homework/auth/register', username, password, email, code),
};
