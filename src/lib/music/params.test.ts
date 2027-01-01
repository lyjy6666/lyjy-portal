import { describe, expect, it } from 'vitest';
import { cleanKeyword, isHttpUrl, pageFromParams, qualityFromParams, trackFromParams, trackToParams } from './params';
import { sizeMatchesDuration } from './http';
import { playableUrl } from './index';
import type { TrackRef } from './types';

const full: TrackRef = {
  source: 'migu',
  id: '3790007',
  title: '晴天',
  artist: '周杰伦',
  album: '叶惠美',
  duration: 269,
  cover: 'https://d.musicapp.migu.cn/a.jpg',
  extra: {
    contentId: '600902000006889366',
    copyrightId: '60054701923',
    lyricUrl: 'https://d.musicapp.migu.cn/data/oss/resource/00/5b/lyric.lrc',
    trcUrl: '',
  },
};

const fromObject = (object: Record<string, string>) => trackFromParams((key) => object[key]);

describe('trackFromParams / trackToParams', () => {
  it('拼成参数再还原，坐标不丢', () => {
    const params: Record<string, string> = {};
    trackToParams(full).forEach((value, key) => { params[key] = value; });
    const back = fromObject(params);
    expect(back).toMatchObject({ source: 'migu', id: '3790007', title: '晴天', artist: '周杰伦', album: '叶惠美', duration: 269 });
    expect(back?.extra).toMatchObject({ contentId: '600902000006889366', copyrightId: '60054701923', lyricUrl: full.extra?.lyricUrl });
  });

  it('缺平台、缺 id、缺歌名歌手都不要', () => {
    expect(fromObject({ id: '1', title: 'a', artist: 'b' })).toBeNull();
    expect(fromObject({ source: 'kuwo', title: 'a', artist: 'b' })).toBeNull();
    expect(fromObject({ source: 'kuwo', id: '1', artist: 'b' })).toBeNull();
    expect(fromObject({ source: 'kuwo', id: '1', title: 'a' })).toBeNull();
    expect(fromObject({ source: 'xxx', id: '1', title: 'a', artist: 'b' })).toBeNull();
  });

  it('id 里不能带路径和符号', () => {
    expect(fromObject({ source: 'kuwo', id: '../x', title: 'a', artist: 'b' })).toBeNull();
    expect(fromObject({ source: 'kuwo', id: '1?x=1', title: 'a', artist: 'b' })).toBeNull();
    expect(fromObject({ source: 'kuwo', id: '228908', title: 'a', artist: 'b' })?.id).toBe('228908');
  });

  it('extra 只收白名单里的键；歌词地址只认咪咕域名下的 https', () => {
    const back = fromObject({
      source: 'migu', id: '1', title: 'a', artist: 'b',
      extra: JSON.stringify({
        copyrightId: '60054701923',
        lyricUrl: 'https://evil.example.com/x.lrc',
        trcUrl: 'http://d.musicapp.migu.cn/x.lrc',
        cookie: 'secret',
        contentId: 'has space',
        fee: '8',
      }),
    });
    expect(back?.extra).toEqual({ copyrightId: '60054701923', fee: '8' });
  });

  it('extra 不是 JSON 就当没带；时长和封面不合法就丢掉', () => {
    expect(fromObject({ source: 'kuwo', id: '1', title: 'a', artist: 'b', extra: '{bad' })?.extra).toBeUndefined();
    const back = fromObject({ source: 'kuwo', id: '1', title: 'a', artist: 'b', duration: 'abc', cover: 'javascript:alert(1)' });
    expect(back?.duration).toBeUndefined();
    expect(back?.cover).toBeUndefined();
  });

  it('控制字符会被清掉，过长的文字截断', () => {
    const back = fromObject({ source: 'kuwo', id: '1', title: '晴天\n\u0000', artist: '周杰伦', album: 'x'.repeat(500) });
    expect(back?.title).toBe('晴天');
    expect(back?.album).toHaveLength(120);
  });
});

describe('small helpers', () => {
  it('quality / page / keyword', () => {
    expect(qualityFromParams('high')).toBe('high');
    expect(qualityFromParams('ultra')).toBe('standard');
    expect(qualityFromParams(null)).toBe('standard');
    expect(pageFromParams('3')).toBe(3);
    expect(pageFromParams('0')).toBe(1);
    expect(pageFromParams('999')).toBe(1);
    expect(pageFromParams('x')).toBe(1);
    expect(cleanKeyword('  晴天 \u0001 天 ')).toBe('晴天   天');
    expect(cleanKeyword(null)).toBe('');
  });

  it('isHttpUrl', () => {
    expect(isHttpUrl('https://a.com/x.mp3')).toBe(true);
    expect(isHttpUrl('http://a.com/x.mp3')).toBe(true);
    expect(isHttpUrl('https://user:pw@a.com/x')).toBe(false);
    expect(isHttpUrl('ftp://a.com/x')).toBe(false);
    expect(isHttpUrl('not a url')).toBe(false);
    expect(isHttpUrl('https://d.musicapp.migu.cn/x', ['migu.cn'])).toBe(true);
    expect(isHttpUrl('http://d.musicapp.migu.cn/x', ['migu.cn'])).toBe(false);
    expect(isHttpUrl('https://migu.cn.evil.com/x', ['migu.cn'])).toBe(false);
  });
});

describe('播放地址的两道保险', () => {
  it('http 的地址换成 https（这些平台的 CDN 都支持）', () => {
    expect(playableUrl('http://kw-er.kuwo.cn/a/b.mp3')).toBe('https://kw-er.kuwo.cn/a/b.mp3');
    expect(playableUrl('http://m801.music.126.net/2026/a.mp3')).toBe('https://m801.music.126.net/2026/a.mp3');
    expect(playableUrl('http://unknown.example.com/a.mp3')).toBe('http://unknown.example.com/a.mp3');
    expect(playableUrl('https://kw-er.kuwo.cn/a.mp3')).toBe('https://kw-er.kuwo.cn/a.mp3');
  });

  it('文件大小要和时长对得上：244 秒的歌只有 181KB，是提示音', () => {
    expect(sizeMatchesDuration(181_521, 244)).toBe(false);
    expect(sizeMatchesDuration(2_977_816, 244)).toBe(true);
    expect(sizeMatchesDuration(10_792_943, 269)).toBe(true);
    // 不知道时长：只排除明显太小的
    expect(sizeMatchesDuration(181_521)).toBe(true);
    expect(sizeMatchesDuration(20_000)).toBe(false);
    // 短歌也要按比例看：30 秒至少 120KB
    expect(sizeMatchesDuration(100_000, 30)).toBe(false);
  });
});
