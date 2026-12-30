import { afterEach, describe, expect, it } from 'vitest';
import {
  parsePlaylistInput, isAllowedShareUrl, weapiForm,
  neteaseTrackOf, qqTrackOf, kugouTrackOf, kuwoTrackOf, miguPlaylistTrackOf,
} from './playlistImport';
import { formatTracksAsText, tracksToCsv } from './exportTracks';
import { trackFromParams } from './params';
import type { TrackRef } from './types';

afterEach(() => {
  delete process.env.HOMEWORK_TOKEN_SECRET;
});

describe('歌单链接/分享文案解析', () => {
  it('识别各平台链接、hash 路由、参数形式', () => {
    expect(parsePlaylistInput('https://music.163.com/playlist?id=3778678')).toMatchObject({ kind: 'url', platform: 'netease', id: '3778678' });
    expect(parsePlaylistInput('https://music.163.com/#/playlist?id=123456')).toMatchObject({ kind: 'url', platform: 'netease', id: '123456' });
    expect(parsePlaylistInput('https://y.qq.com/n/ryqq/playlist/3805603854')).toMatchObject({ kind: 'url', platform: 'qq', id: '3805603854' });
    expect(parsePlaylistInput('https://y.qq.com/n/ryqq/toplist/26')).toMatchObject({ kind: 'url', platform: 'qq', id: '26', toplist: true });
    expect(parsePlaylistInput('http://www.kuwo.cn/playlist_detail/2867496601')).toMatchObject({ kind: 'url', platform: 'kuwo', id: '2867496601' });
    expect(parsePlaylistInput('https://www.kugou.com/yy/html/specialinfo.html?specialid=6409645')).toMatchObject({ kind: 'url', platform: 'kugou', id: '6409645' });
    expect(parsePlaylistInput('https://music.migu.cn/v3/music/playlist/233754996')).toMatchObject({ kind: 'url', platform: 'migu', id: '233754996' });
  });

  it('从整段分享文案里抽出链接，或把短链标记为待展开', () => {
    const r = parsePlaylistInput('分享歌单「周杰伦」：https://music.163.com/playlist?id=999888&userid=1 快来听 (@网易云音乐)');
    expect(r).toMatchObject({ kind: 'url', platform: 'netease', id: '999888' });
    const short = parsePlaylistInput('分享歌单 https://163cn.tv/AbCdEfG 快听');
    expect(short.kind).toBe('short');
  });

  it('纯数字 ID 需要指定平台，否则当关键词搜', () => {
    expect(parsePlaylistInput('6409645', 'kugou')).toMatchObject({ kind: 'id', platform: 'kugou', id: '6409645' });
    expect(parsePlaylistInput('6409645', 'auto')).toMatchObject({ kind: 'search', keyword: '6409645' });
    expect(parsePlaylistInput('周杰伦精选', 'kuwo')).toMatchObject({ kind: 'search', keyword: '周杰伦精选' });
  });

  it('短链展开白名单拒绝内网与陌生域名', () => {
    expect(isAllowedShareUrl('https://163cn.tv/abc')).toBe(true);
    expect(isAllowedShareUrl('https://music.163.com/playlist?id=1')).toBe(true);
    expect(isAllowedShareUrl('http://127.0.0.1:3211/')).toBe(false);
    expect(isAllowedShareUrl('http://169.254.169.254/latest/meta-data')).toBe(false);
    expect(isAllowedShareUrl('https://evil.com/?redirect=163cn.tv')).toBe(false);
  });
});

describe('各平台曲目映射成 TrackRef（能通过站内 trackFromParams 校验）', () => {
  const roundTrip = (t: TrackRef | null) => {
    expect(t).not.toBeNull();
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(t!)) {
      params.set(k, k === 'extra' ? JSON.stringify(v) : String(v));
    }
    const restored = trackFromParams((k) => params.get(k));
    expect(restored).toBeTruthy();
    return restored!;
  };

  it('网易：保留 ar/al 与 fee', () => {
    const t = roundTrip(neteaseTrackOf({ id: 3472139655, name: '因为你还喜欢', ar: [{ name: '知晏' }], al: { name: '专辑', picUrl: 'http://p1.music.126.net/x.jpg' }, dt: 188823, fee: 0 }));
    expect(t.artist).toBe('知晏');
    expect(t.duration).toBe(189);
    expect(t.cover).toBe('https://p1.music.126.net/x.jpg');
    expect(t.extra?.fee).toBe('0');
  });

  it('QQ：songmid/songname/albummid 映射', () => {
    const t = roundTrip(qqTrackOf({ songmid: '004TXEXY2G2c7C', songname: '江南', albummid: '000y5gq7449K9I', singer: [{ name: '林俊杰' }], interval: 267 }));
    expect(t.id).toBe('004TXEXY2G2c7C');
    expect(t.cover).toContain('T002R300x300M000000y5gq7449K9I.jpg');
    expect(t.artist).toBe('林俊杰');
  });

  it('酷狗：从 filename 拆歌手和歌名，hash 转小写', () => {
    const t = roundTrip(kugouTrackOf({ hash: '0AE369F40DD14EE0F15F824E248345E2', filename: '周杰伦、阿信 - 摇滚圣徒', duration: 228, album_id: '220', album_audio_id: 100 }));
    expect(t.id).toBe('0ae369f40dd14ee0f15f824e248345e2');
    expect(t.artist).toBe('周杰伦、阿信');
    expect(t.title).toBe('摇滚圣徒');
    expect(t.extra?.albumAudioId).toBe('100');
  });

  it('酷我：字符串时长与数字 ID', () => {
    const t = roundTrip(kuwoTrackOf({ id: '226543302', name: '最伟大的作品', artist: '周杰伦', duration: '244' }));
    expect(t.duration).toBe(244);
    expect(t.id).toBe('226543302');
  });

  it('咪咕：songList 里的 songName/singerList/copyrightId 映射，艺术家为空补兜底', () => {
    const t = roundTrip(miguPlaylistTrackOf({
      songId: '3790007', songName: '晴天', singerList: [{ id: '112', name: '周杰伦' }], album: '叶惠美',
      duration: 270, img1: '/data/oss/a.webp', contentId: '600902', copyrightId: '600547', lrcUrl: 'https://d.musicapp.migu.cn/lrc/1',
    }));
    expect(t.title).toBe('晴天');
    expect(t.cover).toBe('https://d.musicapp.migu.cn/data/oss/a.webp');
    expect(t.extra).toMatchObject({ contentId: '600902', copyrightId: '600547' });
    expect(roundTrip(neteaseTrackOf({ id: '1', name: '无歌手测试' })).artist).toBe('未知歌手');
  });
});

describe('导出文本与 CSV', () => {
  const tracks: TrackRef[] = [
    { source: 'kuwo', id: '1', title: '晴天', artist: '周杰伦', album: '叶惠美', duration: 269 },
    { source: 'migu', id: '2', title: '说"笑",就好', artist: 'A, B' },
  ];
  it('按行输出 歌名 - 歌手', () => {
    expect(formatTracksAsText(tracks)).toBe('晴天 - 周杰伦\n说"笑",就好 - A, B');
  });
  it('CSV 正确转义逗号和引号', () => {
    const csv = tracksToCsv(tracks);
    expect(csv).toContain('"说""笑"",就好"');
    expect(csv).toContain('"A, B"');
  });
});

describe('网易云 weapi 表单生成', () => {
  it('生成 256 位十六进制 encSecKey 与 params', () => {
    const form = new URLSearchParams(weapiForm({ id: '123' }, ''));
    expect(form.get('params')?.length).toBeGreaterThan(20);
    expect(form.get('encSecKey')).toMatch(/^[0-9a-f]{256}$/);
  });
});

describe('平台凭证 AES-GCM 封装与过期校验', () => {
  it('加密后能解出原 Cookie，篡改则拒绝', async () => {
    process.env.HOMEWORK_TOKEN_SECRET = 'unit-test-secret-key';
    const { issueCredential, readCredential, sealPayload, openPayload } = await import('./playlistAuth');
    const token = issueCredential('netease', 'MUSIC_U=abc123; __csrf=t1', { nickname: '小明' });
    expect(token).not.toContain('abc123');
    const back = readCredential(token);
    expect(back.cookie).toContain('MUSIC_U=abc123');
    expect(back.nickname).toBe('小明');

    const bad = token.slice(0, -4) + 'AAAA';
    expect(() => readCredential(bad)).toThrow();

    const expired = sealPayload({ a: 1 }, -10);
    expect(openPayload(expired)).toBeNull();
  });
});
