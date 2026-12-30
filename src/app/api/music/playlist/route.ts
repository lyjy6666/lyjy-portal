import { NextRequest, NextResponse } from 'next/server';
import { isSourceId, type SourceId } from '@/lib/music/types';
import {
  fetchPublicPlaylistTracks, resolvePlaylistInput, searchPlaylists, MAX_IMPORT_TRACKS,
} from '@/lib/music/playlistImport';
import { fetchPersonalPlaylistTracks, readCredential } from '@/lib/music/playlistAuth';
import { rateLimitOk } from '@/lib/music/apiGuard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * 免费音乐·歌单导入
 *   GET  ?action=search&keyword=周杰伦&platform=all|netease|qq|kugou|kuwo|migu
 *        → { items: PlaylistSummary[], failed: SourceId[] }
 *   POST { action: 'preview', input, platform: SourceId | 'auto', credential? , hintName? }
 *        → { playlist, tracks, totalCount, truncated }
 *   POST { action: 'preview-user', platform, listId, credential, hintName? }
 *        → 已扫码登录的「我的歌单」曲目
 */
export async function GET(request: NextRequest) {
  if (!rateLimitOk(request, 'playlist-search', 25)) {
    return NextResponse.json({ error: '搜索太频繁了，请稍后再试' }, { status: 429 });
  }
  const params = request.nextUrl.searchParams;
  if (params.get('action') !== 'search') return NextResponse.json({ error: '不支持的 action' }, { status: 400 });
  const keyword = (params.get('keyword') || '').trim().slice(0, 60);
  if (!keyword) return NextResponse.json({ error: '请输入歌单关键词' }, { status: 400 });
  const pf = params.get('platform') || 'all';
  const platforms = pf !== 'all' && isSourceId(pf) ? [pf] : undefined;
  try {
    const res = await searchPlaylists(keyword, platforms);
    return NextResponse.json(res);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : '搜索失败' }, { status: 502 });
  }
}

export async function POST(request: NextRequest) {
  if (!rateLimitOk(request, 'playlist-preview', 20)) {
    return NextResponse.json({ error: '拉取太频繁了，请一分钟后重试' }, { status: 429 });
  }
  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    body = parsed && typeof parsed === 'object' ? parsed as Record<string, unknown> : {};
  } catch {
    return NextResponse.json({ error: '请求格式不正确' }, { status: 400 });
  }

  const action = String(body.action || 'preview');
  try {
    if (action === 'preview-user') {
      const platform = body.platform;
      const listId = typeof body.listId === 'string' ? body.listId.trim() : '';
      const credential = typeof body.credential === 'string' ? body.credential : '';
      const hintName = typeof body.hintName === 'string' ? body.hintName : undefined;
      if (!isSourceId(platform) || !listId || !credential) {
        return NextResponse.json({ error: '缺少歌单参数或登录凭证' }, { status: 400 });
      }
      const result = await fetchPersonalPlaylistTracks(platform, listId, credential, hintName);
      return NextResponse.json({ ...result, cap: MAX_IMPORT_TRACKS });
    }

    const input = typeof body.input === 'string' ? body.input : '';
    if (!input.trim()) return NextResponse.json({ error: '请粘贴歌单链接或输入歌单 ID' }, { status: 400 });
    const hint = body.platform === 'auto' || body.platform === undefined ? 'auto' : (isSourceId(body.platform) ? body.platform : 'auto');
    const parsed = await resolvePlaylistInput(input, hint);
    if (parsed.kind === 'search' || !parsed.id || !parsed.platform) {
      return NextResponse.json({ error: '没认出这是哪个平台的歌单，请粘贴完整歌单链接（或切到对应平台标签后输入纯数字 ID）' }, { status: 400 });
    }

    let cookie: string | undefined;
    if (typeof body.credential === 'string' && body.credential) {
      try {
        const cred = readCredential(body.credential);
        if (cred.platform === parsed.platform) cookie = cred.cookie;
      } catch { /* 凭证无效时按匿名公开歌单继续 */ }
    }
    const hintName = typeof body.hintName === 'string' ? body.hintName : undefined;
    const result = await fetchPublicPlaylistTracks(parsed.platform, parsed.id, { cookie, hintName, toplist: parsed.toplist });
    return NextResponse.json({ ...result, cap: MAX_IMPORT_TRACKS });
  } catch (err) {
    const msg = err instanceof Error && err.message ? err.message : '歌单拉取失败，请稍后重试';
    const upstream = /上游超时|上游连接失败|上游返回/.test(msg);
    return NextResponse.json({ error: upstream ? `平台接口暂时没响应（${msg}），稍后再试或换关键词搜歌单` : msg }, { status: upstream ? 502 : 200 });
  }
}
