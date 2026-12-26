import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ARCHIVE,
  LINES,
  MUSIC,
  PLAYABLE,
  PORTAL_VERSIONS,
  RELEASES,
  SNAPSHOTS,
  STEPS,
  STORY,
  STORY_FACTS,
  posterOf,
  portalShot,
  tracesFor,
} from './anniversary';
import {
  ANNIVERSARY_DAY,
  ANNIVERSARY_OPEN_AT,
  CAPSULE_UNLOCK_DAY,
  MERGE_DAY,
  SITE_START,
  dayOffset,
  hasAnniversaryStarted,
  shanghaiDate,
} from './anniversaryDates';

const publicDir = join(process.cwd(), 'public');

describe('500 天纪念日 · 数据层', () => {
  it('36 份存档：id 唯一、按时间正序、产品线合法', () => {
    expect(SNAPSHOTS).toHaveLength(36);
    expect(new Set(SNAPSHOTS.map((s) => s.id)).size).toBe(36);
    const lines = new Set(LINES.map((l) => l.id));
    for (const [i, s] of SNAPSHOTS.entries()) {
      expect(lines.has(s.line), s.id).toBe(true);
      if (i > 0) expect(s.date >= SNAPSHOTS[i - 1].date, `${SNAPSHOTS[i - 1].id} → ${s.id}`).toBe(true);
    }
  });

  it('13 份还能打开：每一份的可运行页面和海报图都在', () => {
    expect(PLAYABLE).toHaveLength(13);
    for (const v of PLAYABLE) {
      expect(v.dist, v.id).toBe(`/versions/${v.id === 'v1.29-home-new' ? 'v1.29-home' : v.id}/index.html`);
      expect(existsSync(join(publicDir, v.dist)), v.dist).toBe(true);
      expect(existsSync(join(publicDir, posterOf(v.id))), posterOf(v.id)).toBe(true);
      expect(existsSync(join(publicDir, posterOf(v.id, 'thumb'))), posterOf(v.id, 'thumb')).toBe(true);
    }
  });

  it('每一份存档的条目数都和《时间线.md》附录逐一吻合', () => {
    // 抄自档案附录表（文件 + 目录计数，含依赖包）；改数据前先对一遍这张表
    const archive: Record<string, number> = {
      'v8.4': 12206, 'v8.6-home': 12205, 'v8.11-home': 12206, 'v8.27-home': 12211,
      'v1.29-home': 37, 'v1.29-home-new': 12153, 'v3.14-home': 52, 'v3.14-home2': 52,
      'v3.21-home': 69, 'v3.28-home': 71, 'v4.1-home': 75, 'v5.30-home': 41263,
      'v8.10-nav': 9884, 'v8.23-nav': 9883, 'v8.23plus-nav': 9884, 'v8.27-nav': 9885,
      'v1.29-nav': 27, 'v1.30-nav': 28, 'v2.5-nav': 28, 'v2.28-nav': 29, 'v3.1-nav': 30,
      'v6.5-nav': 31282,
      'v8.6-search': 9883, 'v8.10-search': 9883, 'v8.27-search': 9883, 'v1.29-search': 25,
      'v3.11-search': 34, 'v6.5-search': 31912,
      'v1.30-homework': 107, 'v1.30-homework-new': 109, 'v1.30-convert': 100, 'v3.21-tool': 102,
      'v6.5-homework': 386231, 'v6.5-convert': 332421, 'v6.5-pomodoro': 316627, 'v6.5-tts': 314728,
    };
    expect(Object.keys(archive)).toHaveLength(36);
    for (const s of SNAPSHOTS) expect(s.files, s.id).toBe(archive[s.id]);
  });

  it('由存档推导出来的数字', () => {
    expect(ARCHIVE.snapshots).toBe(36);
    expect(ARCHIVE.playable).toBe(13);
    expect(ARCHIVE.lines).toBe(4);
    expect(ARCHIVE.files).toBe(1_585_605);
    expect(SNAPSHOTS.reduce((n, s) => n + s.files, 0)).toBe(ARCHIVE.files);
    // 入口数与首页圆环同源，改 services.ts 时这里会提醒同步文案
    expect(ARCHIVE.services).toBe(23);
  });

  it('故事里引用的数字都和存档对得上', () => {
    expect(STORY_FACTS.august).toBe(11);
    expect(STORY_FACTS.gapDays).toBe(155);
    expect(STORY_FACTS.spring).toBe(11);
    expect(STORY_FACTS.burst.map((s) => s.id)).toEqual([
      'v6.5-nav',
      'v6.5-search',
      'v6.5-homework',
      'v6.5-convert',
      'v6.5-pomodoro',
      'v6.5-tts',
    ]);
    expect(STORY.hero.stats.map((s) => s.value)).toEqual([36, 13, 23]);
  });

  it('结尾的「站主有话说」和视频口径一致', () => {
    expect(STORY.author.kicker).toBe('站主有话说');
    expect(STORY.author.lines).toEqual([
      'AI 刚火起来那年，我抢到了扣子编程的体验名额。',
      '正巧刷到一条个人主页的视频，灵感就这么来了。',
      '这一做就是 500 天。工具换了一轮又一轮，模型一直在变，',
      '但最开始想做的那件事，没变过。',
      '后面还会继续探索 AI 和科技。',
      '我们两周年再见。',
    ]);
  });

  it('七步首尾相接：从建站第一天走到纪念日', () => {
    expect(STEPS.map((s) => s.kicker)).toEqual(['起点', '三条线', '空窗', '回归', '爆发', '合并', '现在']);
    expect(STEPS[0].date).toBe(SITE_START);
    for (const [i, step] of STEPS.entries()) {
      if (i > 0) expect(step.date, step.kicker).toBe(STEPS[i - 1].to);
      expect(dayOffset(step.date) < dayOffset(step.to), step.kicker).toBe(true);
    }
    expect(STEPS[STEPS.length - 1].to).toBe(ANNIVERSARY_DAY);
  });

  it('日期：建站、合并、胶囊开启', () => {
    expect(dayOffset('2025-08-05')).toBe(1);
    expect(dayOffset(MERGE_DAY)).toBe(329);
    // 胶囊在建站两周年那天打开
    expect(dayOffset(CAPSULE_UNLOCK_DAY)).toBe(730);
  });

  it('开放时刻：12-18 20:00（北京时间）才到，零点不算', () => {
    // 2026-12-18 20:00:00（东八区）= 2026-12-18 12:00:00 UTC
    const openAt = new Date(ANNIVERSARY_OPEN_AT).getTime();
    expect(openAt).toBe(Date.UTC(2026, 11, 18, 12, 0, 0));
    const midnight = Date.UTC(2026, 11, 17, 16, 0, 0); // 12-18 00:00
    expect(shanghaiDate(midnight)).toBe(ANNIVERSARY_DAY);
    expect(hasAnniversaryStarted(openAt - 1000)).toBe(false);
    expect(hasAnniversaryStarted(openAt)).toBe(true);
    expect(hasAnniversaryStarted(openAt + 86_400_000)).toBe(true);
  });

  it('线上版本的截图都在，更新记录都落在纪念日之前', () => {
    expect(PORTAL_VERSIONS).toHaveLength(7);
    for (const v of PORTAL_VERSIONS) {
      expect(existsSync(join(publicDir, portalShot(v.id))), v.id).toBe(true);
      expect(existsSync(join(publicDir, portalShot(v.id, 'thumb'))), v.id).toBe(true);
    }
    expect(RELEASES).toHaveLength(6);
    for (const r of RELEASES) expect(r.date <= ANNIVERSARY_DAY, r.title).toBe(true);
    expect(STORY.recent.lead).toContain('6 次更新');
  });

  it('每一份能打开的存档都至少有一条「岁月的痕迹」', () => {
    for (const v of PLAYABLE) {
      for (const trace of tracesFor(v)) expect(trace.title.length, v.id).toBeGreaterThan(0);
      expect(tracesFor(v).length, v.id).toBeGreaterThan(0);
    }
  });

  it('背景音乐：文件在，曲名和演唱者都有', () => {
    expect(MUSIC.src).toMatch(/^\/anniversary\/music\/.+\.mp3$/);
    expect(existsSync(join(publicDir, MUSIC.src)), MUSIC.src).toBe(true);
    expect(MUSIC.title.length).toBeGreaterThan(0);
    expect(MUSIC.artist.length).toBeGreaterThan(0);
  });
});
