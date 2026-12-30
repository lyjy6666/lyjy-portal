import { NextRequest, NextResponse } from 'next/server';
import {
  createNeteaseQr, createQqQr, pollNeteaseQr, pollQqQr,
  credentialFromPastedCookie, listUserPlaylists,
} from '@/lib/music/playlistAuth';
import { rateLimitOk } from '@/lib/music/apiGuard';
import type { SourceId } from '@/lib/music/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * 免费音乐·平台歌单授权（只支持网易云、QQ 音乐扫码；Cookie 始终加密保存在 credential 里，绝不明文回传）
 *   POST { action: 'qr-create', platform: 'netease' | 'qq' }
 *   POST { action: 'qr-poll', platform: 'netease' | 'qq', sessionId }
 *   POST { action: 'cookie-login', platform: SourceId, cookie }
 *   POST { action: 'playlists', credential }
 */
export async function POST(request: NextRequest) {
  if (!rateLimitOk(request, 'platform-auth', 45)) {
    return NextResponse.json({ error: '操作太频繁了，请稍后再试' }, { status: 429 });
  }
  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    body = parsed && typeof parsed === 'object' ? parsed as Record<string, unknown> : {};
  } catch {
    return NextResponse.json({ error: '请求格式不正确' }, { status: 400 });
  }

  const action = String(body.action || '');
  const platform = body.platform === 'qq' ? 'qq' : body.platform === 'netease' ? 'netease' : null;

  try {
    if (action === 'qr-create') {
      if (!platform) return NextResponse.json({ error: '扫码登录支持网易云音乐和 QQ 音乐' }, { status: 400 });
      const res = platform === 'netease' ? await createNeteaseQr() : await createQqQr();
      return NextResponse.json(res);
    }
    if (action === 'qr-poll') {
      if (!platform || typeof body.sessionId !== 'string') return NextResponse.json({ error: '缺少 sessionId' }, { status: 400 });
      const res = platform === 'netease' ? await pollNeteaseQr(body.sessionId) : await pollQqQr(body.sessionId);
      return NextResponse.json(res);
    }
    if (action === 'cookie-login') {
      const pf = typeof body.platform === 'string' ? body.platform as SourceId : 'netease';
      const rawCookie = typeof body.cookie === 'string' ? body.cookie : '';
      const res = await credentialFromPastedCookie(pf, rawCookie);
      return NextResponse.json(res);
    }
    if (action === 'playlists') {
      const credential = typeof body.credential === 'string' ? body.credential : '';
      const res = await listUserPlaylists(credential);
      return NextResponse.json(res);
    }
    return NextResponse.json({ error: '不支持的 action' }, { status: 400 });
  } catch (err) {
    const msg = err instanceof Error && err.message ? err.message : '操作失败，请稍后重试';
    return NextResponse.json({ error: msg }, { status: 200 });
  }
}
