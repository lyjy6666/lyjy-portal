import { NextRequest, NextResponse } from 'next/server';
import { hotWords, searchAll, searchSource } from '@/lib/music';
import { cleanKeyword, pageFromParams } from '@/lib/music/params';
import { isSourceId } from '@/lib/music/types';

export const runtime = 'nodejs';

/**
 * 免费音乐·搜索。
 *   ?keyword=晴天&page=1            五个平台并搜，按歌去重
 *   ?keyword=晴天&page=1&source=kuwo 只搜一个平台（kuwo / migu / netease / qq / kugou）
 *   ?hot=1                          热搜词
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;

  if (params.get('hot') === '1') {
    return NextResponse.json({ words: await hotWords() });
  }

  const keyword = cleanKeyword(params.get('keyword'));
  if (!keyword) {
    return NextResponse.json({ error: '请输入要搜的歌名或歌手' }, { status: 400 });
  }
  const page = pageFromParams(params.get('page'));
  const source = params.get('source');

  try {
    if (!source || source === 'all') {
      const { items, failed } = await searchAll(keyword, page);
      return NextResponse.json({ items, failed, page });
    }
    if (!isSourceId(source)) {
      return NextResponse.json({ error: '不认识的音源' }, { status: 400 });
    }
    const { items, total } = await searchSource(source, keyword, page);
    return NextResponse.json({ items, total, page });
  } catch (error) {
    const message = error instanceof Error && error.message ? error.message : '搜索失败，请稍后再试';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
