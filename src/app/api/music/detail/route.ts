import { NextRequest, NextResponse } from 'next/server';
import { albumSongs, artistSongs } from '@/lib/music';
import type { MergedAlbum, MergedArtist } from '@/lib/music/browse';
import { cleanText, safeId } from '@/lib/music/params';
import { isSourceId, type AlbumRef, type ArtistRef, type SourceId } from '@/lib/music/types';

export const runtime = 'nodejs';

/**
 * 免费音乐·一位歌手的热门歌曲 / 一张专辑的曲目。
 *   ?kind=artist&name=周杰伦&refs=kuwo:336,netease:6452
 *   ?kind=album&name=叶惠美&artist=周杰伦&refs=kuwo:1293,netease:18905
 * refs 是这位歌手 / 这张专辑在各平台的坐标，搜出来的时候页面已经拿到了，这里原样带回来。
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const kind = params.get('kind') === 'album' ? 'album' : 'artist';
  const name = cleanText(params.get('name'), 80);
  const artist = cleanText(params.get('artist'), 80);
  if (!name || (kind === 'album' && !artist)) {
    return NextResponse.json({ error: '缺少歌手或专辑的名字' }, { status: 400 });
  }

  const artists: Partial<Record<SourceId, ArtistRef>> = {};
  const albums: Partial<Record<SourceId, AlbumRef>> = {};
  for (const part of (params.get('refs') ?? '').split(',')) {
    const [source, id] = part.split(':');
    if (!isSourceId(source) || !safeId(id)) continue;
    artists[source] = { source, id, name };
    albums[source] = { source, id, name, artist };
  }
  if (!Object.keys(artists).length) {
    return NextResponse.json({ error: '没有可用的平台坐标' }, { status: 400 });
  }

  try {
    if (kind === 'album') {
      const { items, partial } = await albumSongs({ key: '', name, artist, sources: albums, rank: 0 } satisfies MergedAlbum);
      return NextResponse.json({ items, partial });
    }
    const items = await artistSongs({ key: '', name, sources: artists, rank: 0 } satisfies MergedArtist);
    return NextResponse.json({ items });
  } catch (error) {
    const message = error instanceof Error && error.message ? error.message : '没取到曲目，请稍后再试';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
