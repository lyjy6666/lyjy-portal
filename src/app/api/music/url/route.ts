import { NextRequest, NextResponse } from 'next/server';
import { resolveTrack } from '@/lib/music';
import { qualityFromParams, trackFromParams } from '@/lib/music/params';

export const runtime = 'nodejs';

/**
 * 免费音乐·取播放地址。歌曲坐标由 search 接口给，原样带回来：
 *   ?source=kuwo&id=228908&title=晴天&artist=周杰伦&quality=standard&extra=…
 * 本平台拿不到时会在服务器这边换平台找同一首，servedBy 会说明最后是谁给的。
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const track = trackFromParams((key) => params.get(key));
  if (!track) {
    return NextResponse.json({ error: '歌曲参数不完整' }, { status: 400 });
  }
  const quality = qualityFromParams(params.get('quality'));

  try {
    const resolved = await resolveTrack(track, quality);
    return NextResponse.json({
      url: resolved.url,
      expiresAt: resolved.expiresAt,
      quality: resolved.quality,
      via: resolved.via,
      servedBy: resolved.servedBy ?? track.source,
    });
  } catch (error) {
    const message = error instanceof Error && error.message ? error.message : '没取到播放地址';
    return NextResponse.json({ error: message }, { status: 404 });
  }
}
