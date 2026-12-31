import { NextRequest, NextResponse } from 'next/server';
import { resolveTrack } from '@/lib/music';
import { qualityFromParams, trackFromParams } from '@/lib/music/params';
import { toTrack } from '@/features/music/library';
import type { TrackRef } from '@/lib/music/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 26;

/** 地址会过期、失败也可能只是上游一时抽风：禁止任何一层 CDN 缓存 GET 结果，免得旧失败/过期地址一直发 */
const NO_STORE = { 'Cache-Control': 'no-store, max-age=0' };

/**
 * 免费音乐·取播放地址。歌曲坐标由 search 接口给，原样带回来：
 *   ?source=kuwo&id=228908&title=晴天&artist=周杰伦&quality=standard&extra=…
 * 可选 alts：搜索结果里同一首歌在其它平台的已知坐标（JSON 数组），换源时不用再重新搜；
 * fresh=1 表示重试或卡死后重取，跳过缓存和失败冷却，直接换一条新路。
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const track = trackFromParams((key) => params.get(key));
  if (!track) {
    return NextResponse.json({ error: '歌曲参数不完整' }, { status: 400, headers: NO_STORE });
  }
  const quality = qualityFromParams(params.get('quality'));

  const alts: TrackRef[] = [];
  const rawAlts = params.get('alts');
  if (rawAlts && rawAlts.length <= 16000) {
    try {
      const parsed: unknown = JSON.parse(rawAlts);
      if (Array.isArray(parsed)) {
        for (const item of parsed.slice(0, 5)) {
          const t = toTrack(item);
          if (t && (t.source !== track.source || t.id !== track.id)) alts.push(t);
        }
      }
    } catch { /* alts 解析失败忽略，走普通换源 */ }
  }

  try {
    const resolved = await resolveTrack(track, quality, { alts, force: params.get('fresh') === '1' });
    return NextResponse.json({
      url: resolved.url,
      expiresAt: resolved.expiresAt,
      quality: resolved.quality,
      via: resolved.via,
      servedBy: resolved.servedBy ?? track.source,
    }, { headers: NO_STORE });
  } catch (error) {
    const message = error instanceof Error && error.message ? error.message : '没取到播放地址';
    return NextResponse.json({ error: message }, { status: 404, headers: NO_STORE });
  }
}
