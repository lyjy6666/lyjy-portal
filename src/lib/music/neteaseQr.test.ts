import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

function jsonResponse(obj: unknown, setCookies: string[] = []) {
  return {
    ok: true,
    status: 200,
    text: async () => JSON.stringify(obj),
    headers: {
      get: (key: string) => (key.toLowerCase() === 'set-cookie' && setCookies.length ? setCookies.join(',') : null),
      getSetCookie: () => setCookies,
    },
  };
}

beforeEach(() => {
  process.env.HOMEWORK_TOKEN_SECRET = 'unit-test-secret';
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.HOMEWORK_TOKEN_SECRET;
});

describe('网易云扫码登录轮询', () => {
  it('801 等待、802 已扫码、800 过期状态正确映射', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { pollNeteaseQr } = await import('./playlistAuth');

    fetchMock.mockResolvedValueOnce(jsonResponse({ code: 801, message: '等待扫码' }));
    expect((await pollNeteaseQr('key-1')).status).toBe('waiting');

    fetchMock.mockResolvedValueOnce(jsonResponse({ code: 802, message: '待确认' }));
    expect((await pollNeteaseQr('key-1')).status).toBe('scanned');

    fetchMock.mockResolvedValueOnce(jsonResponse({ code: 800, message: '二维码不存在或已过期' }));
    expect((await pollNeteaseQr('key-1')).status).toBe('expired');
  });

  it('803 能从 JSON cookie 字段解析 MUSIC_U/__csrf，换取账号信息并签发可解密的凭证', async () => {
    const fetchMock = vi.fn(async (url: string, init?: { headers?: Record<string, string> }) => {
      if (url.includes('/login/qrcode/client/login')) {
        return jsonResponse({
          code: 803,
          message: '授权登陆成功',
          cookie: 'MUSIC_U=abc123xyz; Max-Age=1296000; Expires=Thu, 15 Jan 2027 00:00:00 GMT; Path=/; __csrf=tok999',
        });
      }
      if (url.includes('/weapi/nuser/account/get')) {
        // 校验发往 weapi 的请求头确实带了从 803 解析出的 Cookie
        expect(init?.headers?.Cookie).toContain('MUSIC_U=abc123xyz');
        expect(init?.headers?.Cookie).toContain('__csrf=tok999');
        return jsonResponse({ code: 200, profile: { userId: 42, nickname: '小明', avatarUrl: 'http://p1.music.126.net/a.jpg' } });
      }
      return jsonResponse({ code: -1 });
    });
    vi.stubGlobal('fetch', fetchMock);
    const { pollNeteaseQr, readCredential } = await import('./playlistAuth');

    const res = await pollNeteaseQr('key-2');
    expect(res.status).toBe('ok');
    expect(res.profile?.nickname).toBe('小明');
    expect(res.profile?.avatar).toBe('https://p1.music.126.net/a.jpg');
    expect(res.credential).toBeTruthy();

    const cred = readCredential(res.credential!);
    expect(cred.platform).toBe('netease');
    expect(cred.cookie).toContain('MUSIC_U=abc123xyz');
    expect(cred.cookie).toContain('__csrf=tok999');
    expect(cred.cookie).toContain('appver=2.10.0');
    expect(cred.nickname).toBe('小明');
  });

  it('803 响应里 cookie 只在整段 JSON 文本中出现时也能抓到', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes('/login/qrcode/client/login')) {
        return {
          ok: true,
          status: 200,
          text: async () => '{"code":803,"message":"授权登陆成功","cookie":"MUSIC_U=rawjson456; __csrf=c777"}',
          headers: { get: () => null, getSetCookie: () => [] },
        };
      }
      return jsonResponse({ code: 200, profile: { userId: 7, nickname: '小红' } });
    });
    vi.stubGlobal('fetch', fetchMock);
    const { pollNeteaseQr, readCredential } = await import('./playlistAuth');

    const res = await pollNeteaseQr('key-3');
    expect(res.status).toBe('ok');
    expect(readCredential(res.credential!).cookie).toContain('MUSIC_U=rawjson456');
  });

  it('803 却拿不到 MUSIC_U 时给出明确错误，而不是误报超时', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValueOnce(jsonResponse({ code: 803, message: '授权登陆成功', cookie: 'Max-Age=3600; Path=/' }));
    const { pollNeteaseQr } = await import('./playlistAuth');

    const res = await pollNeteaseQr('key-4');
    expect(res.status).toBe('error');
    expect(res.message).toContain('MUSIC_U');
  });
});
