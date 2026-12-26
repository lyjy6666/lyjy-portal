import { NextRequest, NextResponse } from 'next/server';
import { lyricOf } from '@/lib/music';
import { trackFromParams } from '@/lib/music/params';

export const runtime = 'nodejs';

/**
 * 免费音乐·歌词。参数和 url 接口一样。本平台没有歌词时会在服务器这边换平台找。
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const track = trackFromParams((key) => params.get(key));
  if (!track) {
    return NextResponse.json({ error: '歌曲参数不完整' }, { status: 400 });
  }

  try {
    const lyric = await lyricOf(track);
    return NextResponse.json(lyric ?? { lrc: null });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    return NextResponse.json({ error: message || '歌词没取到' }, { status: 502 });
  }
}
