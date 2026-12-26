import { NextRequest, NextResponse } from 'next/server';
import { searchAlbumsAll, searchArtistsAll } from '@/lib/music';
import { cleanKeyword, pageFromParams } from '@/lib/music/params';

export const runtime = 'nodejs';

/**
 * 免费音乐·搜歌手 / 搜专辑（网易、酷我、咪咕、酷狗四路并搜，按名字去重）。
 *   ?kind=artist&keyword=周杰伦&page=1
 *   ?kind=album&keyword=叶惠美&page=1
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const keyword = cleanKeyword(params.get('keyword'));
  if (!keyword) {
    return NextResponse.json({ error: '请输入歌手名或专辑名' }, { status: 400 });
  }
  const page = pageFromParams(params.get('page'));

  try {
    if (params.get('kind') === 'album') {
      const { items, failed } = await searchAlbumsAll(keyword, page);
      return NextResponse.json({ items, failed, page });
    }
    const { items, failed } = await searchArtistsAll(keyword, page);
    return NextResponse.json({ items, failed, page });
  } catch (error) {
    const message = error instanceof Error && error.message ? error.message : '搜索失败，请稍后再试';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
