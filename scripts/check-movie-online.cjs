// node scripts/check-movie-online.cjs --online | --local
// 线上仅加载门户页面、样式和脚本。片库及转发接口都用隔离数据，不验证线上代理。
// 不替换 Hls、媒体方法、时钟或事件。用相同的无声 HLS 对比两份构建。
const { chromium, devices } = require(process.env.PLAYWRIGHT_CORE_PATH || 'playwright-core');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const mode = process.argv[2];
assert.ok(['--online', '--local'].includes(mode), '请指定 --online 或 --local');
const online = mode === '--online';
const origin = online ? 'https://lyjy.netlify.app' : 'https://portal.test';
const root = path.resolve(__dirname, '..');
const media = 'https://example.test';
const title = '合成测试图';

async function makeHls() {
  const core = await require('../public/ffmpeg/ffmpeg-core.js')({
    wasmBinary: fs.readFileSync(path.join(root, 'public/ffmpeg/ffmpeg-core.wasm')),
  });
  core.setLogger(() => {});
  const rc = core.exec('-hide_banner', '-f', 'lavfi', '-i', 'testsrc2=size=256x144:rate=12',
    '-t', '84', '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'ultrafast',
    '-g', '24', '-sc_threshold', '0', '-f', 'hls', '-hls_time', '2', '-hls_list_size', '0', 'main.m3u8');
  assert.equal(rc, 0, '生成 HLS 测试片失败');
  return file => Buffer.from(core.FS.readFile(file));
}

function catalog(params) {
  if (params.get('ac') === 'list' && !params.has('wd')) {
    return { class: [{ type_id: 1, type_name: '测试分类' }] };
  }
  const second = new URL(params.get('collector')).hostname === '360zy.com';
  const id = second ? 22 : 11;
  const film = { vod_id: id, vod_name: title, vod_year: '2025' };
  if (params.has('ids')) {
    if (Number(params.get('ids')) !== id) return { list: [] };
    film.vod_play_from = 'testm3u8';
    film.vod_play_url = [1, 2].map(ep =>
      '第' + ep + '集$' + media + '/' + id + '/' + ep + '/master.m3u8').join('#');
  }
  return { list: [film], pagecount: 1 };
}

async function asset(route, pathname) {
  const page = pathname === '/movie' && route.request().isNavigationRequest();
  const hls = pathname === '/vendor/hls.min.js';
  if (!page && !hls && !/^\/_next\/static\/.+\.(js|css|woff2?)$/.test(pathname)) return route.abort();
  if (online) {
    const response = await route.fetch({ maxRedirects: 0, timeout: 25000 });
    if (!response.ok()) return route.abort();
    return route.fulfill({ response });
  }
  const file = page ? '.next/server/app/movie.html'
    : hls ? 'public/vendor/hls.min.js' : pathname.replace('/_next/', '.next/');
  return route.fulfill({ path: path.join(root, file) });
}

async function check(browser, read, mobile) {
  const context = await browser.newContext({
    ...(mobile ? devices['Pixel 5'] : {}), locale: 'zh-CN', serviceWorkers: 'block',
  });
  const device = mobile ? 'Pixel 5 触屏模拟' : '桌面';
  const manifests = [];
  let failList = true;
  let errors = 0;
  let failed = false;
  let stage = '页面加载';
  const report = (label, ok, detail) => {
    console.log(device, label, ok ? 'PASS' : 'FAIL', detail);
    if (!ok) failed = true;
  };
  await context.route('**/*', async route => {
    const request = route.request();
    if (request.method() !== 'GET') return route.abort();
    const url = new URL(request.url());
    const { pathname, searchParams } = url;
    const proxy = url.origin === origin && pathname === '/api/movie/stream';
    const target = proxy ? new URL(searchParams.get('url')) : url;
    if (target.origin === media) {
      const match = /^\/(11|22)\/([12])\/(master\.m3u8|main(?:\.m3u8|\d+\.ts))$/.exec(target.pathname);
      if (!match) return route.abort();
      const [, line, ep, file] = match;
      const headers = { 'Access-Control-Allow-Origin': '*' };
      if (file.endsWith('.ts')) {
        const current = manifests.at(-1);
        if (current?.line === line && current.ep === ep) current.fragments++;
        return route.fulfill({ headers, contentType: 'video/mp2t', body: read(file) });
      }
      const master = file === 'master.m3u8';
      if (master) manifests.push({ line, ep, proxy, fragments: 0 });
      let body = master
        ? '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=600000,RESOLUTION=256x144\nmain.m3u8\n'
        : read(file).toString();
      if (proxy) body = body.replace(/^main\S+$/gm, name =>
        origin + '/api/movie/stream?url=' + encodeURIComponent(new URL(name, target).href));
      return route.fulfill({ headers, contentType: 'application/vnd.apple.mpegurl', body });
    }
    if (url.origin !== origin) return route.abort();
    if (pathname === '/api/movie/ping') return route.fulfill({ json: { ok: true, ms: 10 } });
    if (pathname === '/api/movie') {
      if (failList && searchParams.has('pg') && !searchParams.has('wd')) {
        return route.fulfill({ status: 502, body: 'Bad Gateway' });
      }
      return route.fulfill({ json: catalog(searchParams) });
    }
    return asset(route, pathname).catch(() => route.abort());
  });
  await context.addInitScript(() => {
    localStorage.setItem('movie_disclaimer_agreed', '1');
    localStorage.setItem('movie_fs_later', String(Date.now()));
  });
  const page = await context.newPage();
  page.on('pageerror', () => errors++);
  page.setDefaultTimeout(15000);
  page.setDefaultNavigationTimeout(45000);
  const hit = locator => mobile ? locator.tap() : locator.click();
  const video = page.locator('video');
  const selectSecond = async () => {
    if (mobile) await hit(page.locator('.mv-bar').filter({ hasText: '选集' }));
    await hit(page.locator('.movie-episode-btn').filter({ hasText: '第2集' }));
  };
  // 只在新媒体已解码且时钟开始前进后读数，避免把上个片源残留的画面计入。
  const play = async (label, action, expectedLine, expectedEp, seconds) => {
    stage = label;
    const before = manifests.length;
    const old = await page.evaluate(() => document.querySelector('video')?.currentSrc);
    await action();
    await page.waitForFunction(old => {
      const v = document.querySelector('video');
      return v?.currentSrc && v.currentSrc !== old && v.readyState >= 2 &&
        v.videoWidth === 256 && v.videoHeight === 144 && v.duration >= 80 &&
        !v.paused && !v.seeking && v.currentTime > 0.2 && v.getVideoPlaybackQuality().totalVideoFrames > 0;
    }, old);
    const start = await video.evaluate(v => v.currentTime);
    await page.waitForFunction(start => document.querySelector('video')?.currentTime >= start + 0.15, start);
    const current = manifests.at(-1);
    const ok = manifests.length > before && current.fragments > 0 &&
      current.line === expectedLine && current.ep === expectedEp && Math.abs(start - seconds) < 1.5;
    report(label, ok, { ...current, seconds: +start.toFixed(2) });
    return current;
  };
  const seek = async seconds => {
    stage = '定位 ' + seconds + ' 秒';
    await video.evaluate((v, time) => { v.pause(); v.currentTime = time; }, seconds);
    await page.waitForFunction(seconds => {
      const v = document.querySelector('video');
      return v?.paused && !v.seeking && v.readyState >= 2 && Math.abs(v.currentTime - seconds) < 0.1;
    }, seconds);
  };
  try {
    await page.goto(origin + '/movie');
    await page.locator('.movie-empty').waitFor();
    failList = false;
    const retry = page.getByRole('button', { name: '重新加载', exact: true });
    const canRetry = await retry.isVisible();
    if (canRetry) await hit(retry);
    else await page.reload();
    const card = page.locator('.movie-card').filter({ hasText: title });
    await card.waitFor();
    report('列表 502 重试', canRetry, canRetry ? '按钮恢复' : '未找到重试按钮，整页刷新后继续');
    await play('首帧及连续解码', () => hit(card), '11', '1', 0);
    await play('选第二集', selectSecond, '11', '2', 0);
    await seek(37);
    const switched = await play('第二集 37 秒换线', async () => {
      if (mobile) await hit(page.locator('.mv-bar').filter({ hasText: '播放线路' }));
      await hit(page.locator('.movie-line-btn').filter({ hasText: '360资源' }));
    }, '22', '2', 37);
    if (switched.ep !== '2') await play('手动重选第二集', selectSecond, '22', '2', 0);
    await seek(54);
    const item = await page.evaluate(() => {
      const first = JSON.parse(localStorage.getItem('movie_watch_history') || '[]')[0];
      return { episode: first?.epIndex + 1, seconds: first?.seconds, hasLine: Boolean(first?.lineId) };
    });
    report('保存第二集 54 秒', item.episode === 2 && Math.abs(item.seconds - 54) < 1, item);
    stage = '刷新后打开历史';
    await page.reload();
    await hit(mobile ? page.locator('.mv-dock .mv-tab').filter({ hasText: '历史' })
      : page.getByRole('button', { name: '观看历史' }));
    const history = page.locator('.his-row button').filter({ hasText: title });
    await play('刷新后从原线路第二集 54 秒续播', () => hit(history), '22', '2', 54);
    report('页面异常', !errors, errors);
  } catch (error) {
    report(stage, false, { error: error.name, latest: manifests.at(-1), errors });
  } finally {
    await context.close();
  }
  return !failed;
}

(async () => {
  console.log(mode, '片库与媒体均为测试数据，线路 11 为默认源，22 为 360 资源');
  const read = await makeHls();
  const browser = await chromium.launch({
    headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  });
  try {
    for (const mobile of [false, true]) if (!await check(browser, read, mobile)) process.exitCode = 1;
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error.name, error.message.split('\n')[0].replace(/https?:\/\/\S+/g, '[URL]'));
  process.exitCode = 1;
});
