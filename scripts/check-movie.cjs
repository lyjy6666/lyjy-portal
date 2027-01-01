// 先运行 pnpm build。使用独立的 playwright-core，所有请求仅从本地文件或测试数据返回。
const { chromium, devices } = require(process.env.PLAYWRIGHT_CORE_PATH || 'playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const html = path.join(root, '.next/server/app/movie.html');
const origin = 'https://portal.test';
const collector = 'https://360zy.com/api.php/provide/vod/';
const title = '离线测试片';
const media = (id, episode) => `https://example.test/${id}/${episode}.m3u8`;

function catalog(params) {
  if (params.get('ac') === 'list' && !params.has('wd')) return { class: [] };
  if (params.has('wd')) {
    // 第一项是续集，换线路时应选第二项。
    return { list: [{ vod_id: 21, vod_name: title + '续集' }, { vod_id: 22, vod_name: title }] };
  }
  const id = Number(params.get('ids')) || 11;
  const film = { vod_id: id, vod_name: title, vod_year: '2025' };
  if (params.has('ids')) {
    film.vod_play_from = 'testm3u8';
    film.vod_play_url = [1, 2].map(i => '第' + i + '集$' + media(id, i)).join('#');
  }
  return { list: [film], pagecount: 1 };
}

function localAsset(route, pathname) {
  const file = pathname.startsWith('/_next/static/')
    ? path.join(root, pathname.replace('/_next/', '.next/'))
    : path.join(root, 'public', pathname);
  return fs.statSync(file, { throwIfNoEntry: false })?.isFile()
    ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
}

async function check(browser, mobile) {
  const mode = mobile ? 'mobile' : 'desktop';
  const context = await browser.newContext({
    ...(mobile ? devices['Pixel 5'] : {}), locale: 'zh-CN', serviceWorkers: 'block',
  });
  const requests = [];
  let failList = true;
  let failCategories = true;
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    const { pathname, searchParams } = url;
    if (pathname === '/movie') return route.fulfill({ path: html });
    if (pathname === '/api/movie/ping') return route.fulfill({ json: { ok: true, ms: 80 } });
    if (pathname === '/api/movie') {
      requests.push(searchParams);
      if (searchParams.get('ac') === 'list' && !searchParams.has('wd')) {
        return failCategories
          ? route.fulfill({ status: 504, json: { error: '分类超时' } })
          : route.fulfill({ json: { class: [{ type_id: 1, type_name: '测试分类' }] } });
      }
      if (failList && searchParams.has('pg') && !searchParams.has('wd')) {
        return route.fulfill({ status: 502, contentType: 'text/html', body: '<h1>Bad Gateway</h1>' });
      }
      return route.fulfill({ json: catalog(searchParams) });
    }
    return localAsset(route, pathname);
  });
  await context.addInitScript(source => {
    localStorage.setItem('movie_collector_url', source);
    localStorage.setItem('movie_disclaimer_agreed', '1');
    localStorage.setItem('movie_fs_later', String(Date.now()));
    // 第一次检索故意不响应取消，在第二次检索完成后才把旧结果交给页面。
    const nativeFetch = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = new URL(input instanceof Request ? input.url : input, location.href);
      if (url.pathname === '/api/movie' && url.searchParams.get('wd') === '旧检索') {
        return new Promise(resolve => {
          window.finishOldSearch = () => resolve(Response.json({ list: [{ vod_id: 90, vod_name: '过期结果' }] }));
        });
      }
      return nativeFetch(input, init);
    };
    // 模拟媒体时钟和 HLS 事件，不对外请求媒体。避免浏览器在没有真实媒体时拒绝跳转。
    Object.defineProperties(HTMLMediaElement.prototype, {
      duration: { get() { return 1800; } },
      readyState: { get() { return 4; } },
      currentTime: { get() { return this.mockTime || 0; }, set(value) { this.mockTime = value; } },
      play: { value: async function () {
        this.dispatchEvent(new Event('play'));
        this.dispatchEvent(new Event('playing'));
      } },
    });
    window.sources = [];
    window.Hls = class {
      static isSupported() { return true; }
      static Events = { MANIFEST_PARSED: 'manifest', ERROR: 'error' };
      static ErrorTypes = { NETWORK_ERROR: 'networkError' };
      constructor(config) {
        this.events = {};
        this.start = Math.max(0, config?.startPosition || 0);
      }
      loadSource(url) {
        this.url = new URL(url, location.href).href;
        window.sources.push(this.url);
      }
      attachMedia(video) {
        video.currentTime = this.start;
        queueMicrotask(() => {
          if (this.destroyed) return;
          this.events.manifest?.('manifest', { levels: [{}] });
          for (const event of ['loadedmetadata', 'canplay']) video.dispatchEvent(new Event(event));
          window.readySource = this.url;
        });
      }
      destroy() { this.destroyed = true; }
      on(event, callback) {
        this.events[event] = callback;
        if (event === 'error') window.failSource = () => callback(event, { fatal: true, type: 'networkError' });
      }
    };
  }, collector);
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const hit = locator => mobile ? locator.tap() : locator.click();
  const switchTo = async name => {
    if (mobile) await hit(page.locator('.mv-bar').filter({ hasText: '播放线路' }));
    await hit(page.locator('.movie-line-btn').filter({ hasText: name }));
  };
  const expectSource = async (url, seconds = 0) => {
    await page.waitForFunction(({ url, seconds }) =>
      window.sources.at(-1) === url && window.readySource === url &&
      document.querySelector('video')?.currentTime === seconds, { url, seconds });
  };
  const progress = async seconds => {
    await page.locator('video').evaluate((video, seconds) => {
      video.currentTime = seconds;
      video.dispatchEvent(new Event('timeupdate'));
    }, seconds);
    await page.waitForFunction(seconds => {
      const item = JSON.parse(localStorage.getItem('movie_watch_history') || '[]')[0];
      return item?.epIndex === 1 && item.seconds === seconds;
    }, seconds);
  };
  try {
    await page.goto(origin + '/movie');
    await page.locator('.movie-empty [role="alert"]').filter({ hasText: '502' }).waitFor();
    failCategories = false;
    await hit(page.getByRole('button', { name: /重新加载分类/ }));
    await page.locator('.movie-categories').getByText('测试分类').waitFor();
    failList = false;
    await hit(page.getByRole('button', { name: '重新加载' }));
    await hit(page.locator('.movie-card').filter({ hasText: title }));
    await expectSource(media(11, 1));
    assert.equal(requests.find(p => p.get('ids') === '11')?.get('collector'), collector);
    assert.equal(requests.some(p => p.has('wd')), false, '打开详情时不应跨站重搜');
    await page.evaluate(() => window.failSource());
    await expectSource(origin + '/api/movie/stream?url=' + encodeURIComponent(media(11, 1)));
    await page.evaluate(() => window.failSource());
    await hit(page.getByRole('button', { name: '重试播放' }));
    await expectSource(media(11, 1));
    await switchTo('非凡影视');
    await expectSource(media(22, 1));
    assert.deepEqual(requests.filter(p => p.has('wd')).map(p => p.get('wd')), [title]);
    const count = requests.length;
    await switchTo('360资源');
    await expectSource(media(11, 1));
    if (mobile) await hit(page.locator('.mv-bar').filter({ hasText: '选集' }));
    await hit(page.locator('.movie-episode-btn').filter({ hasText: '第2集' }));
    await expectSource(media(11, 2));
    assert.equal(requests.length, count, '切回已有线路或换集时不应重新请求片库');
    await progress(37);
    await switchTo('非凡影视');
    await expectSource(media(22, 2), 37);
    await progress(52);
    await progress(24); // 向后拖动后仍要保存进度。
    await progress(52);
    await page.locator('video').evaluate(video => {
      video.currentTime = 54;
      video.dispatchEvent(new Event('pause'));
    });
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('movie_watch_history'))[0].seconds === 54);

    // 刷新清空内存中的状态，从本机保存的历史恢复原片、线路、集数和时间。
    await page.reload();
    const historyTab = mobile ? page.locator('.mv-dock .mv-tab').filter({ hasText: '历史' })
      : page.getByRole('button', { name: '观看历史' });
    await hit(historyTab);
    await hit(page.locator('.his-row button').filter({ hasText: title }));
    await expectSource(media(22, 2), 54);
    assert.deepEqual(await page.evaluate(() => window.sources), [media(22, 2)], '恢复历史时不应先播放第一集');

    await page.reload();
    if (mobile) await hit(page.locator('.mv-dock .mv-tab').filter({ hasText: '搜索' }));
    const search = page.locator(mobile ? '.mv-searchinput' : '.movie-search-input');
    await search.fill('旧检索');
    await search.press('Enter');
    await page.waitForFunction(() => !!window.finishOldSearch);
    await search.fill('新检索');
    await search.press('Enter');
    const result = page.locator('.movie-card').filter({ hasText: title + '续集' });
    await result.waitFor();
    await page.evaluate(async () => {
      window.finishOldSearch();
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    assert.equal(await result.count(), 1, '旧检索的迟到响应不应覆盖新结果');
    assert.deepEqual(errors, []);
    console.log(mode, '通过列表重试、详情直连、代理回退、手动重试、同名换源、线路复用、选集、续播和检索竞态测试');
  } catch (error) {
    console.error(mode, errors, await page.evaluate(() => window.sources));
    throw error;
  } finally {
    await context.close();
  }
}

// 用工程自带的 FFmpeg 生成无声测试图，不访问外部媒体。实际运行 hls.js 和浏览器解码器。
async function checkMedia(browser) {
  const core = await require('../public/ffmpeg/ffmpeg-core.js')({
    wasmBinary: fs.readFileSync(path.join(root, 'public/ffmpeg/ffmpeg-core.wasm')),
  });
  core.setLogger(() => {});
  const rc = core.exec('-hide_banner', '-f', 'lavfi', '-i', 'testsrc2=size=256x144:rate=12',
    '-t', '16', '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'ultrafast',
    '-g', '24', '-sc_threshold', '0', '-f', 'hls', '-hls_time', '2', '-hls_list_size', '0', 'main.m3u8');
  assert.equal(rc, 0);
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const errors = [];
  let fragments = 0;
  const source = 'https://example.test/sample/';
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    const { pathname, searchParams } = url;
    if (url.href.startsWith(source)) {
      const file = pathname.split('/').pop();
      const headers = { 'Access-Control-Allow-Origin': '*' };
      if (file === 'master.m3u8') {
        return route.fulfill({ headers, contentType: 'application/vnd.apple.mpegurl',
          body: '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=600000,RESOLUTION=256x144\nmain.m3u8\n' });
      }
      if (!/^main(?:\.m3u8|\d+\.ts)$/.test(file)) return route.abort();
      const ts = file.endsWith('.ts');
      if (ts) fragments++;
      return route.fulfill({ headers, body: Buffer.from(core.FS.readFile(file)),
        contentType: ts ? 'video/mp2t' : 'application/vnd.apple.mpegurl' });
    }
    if (url.origin !== origin) return route.abort();
    if (pathname === '/movie') return route.fulfill({ path: html });
    if (pathname === '/api/movie/ping') return route.fulfill({ json: { ok: true, ms: 5 } });
    if (pathname === '/api/movie') {
      const data = catalog(searchParams);
      if (searchParams.has('ids')) {
        data.list[0].vod_play_from = 'share$$$m3u8';
        data.list[0].vod_play_url = '正片$' + source + 'share/1$$$正片$' + source + 'master.m3u8';
      }
      return route.fulfill({ json: data });
    }
    return localAsset(route, pathname);
  });
  await context.addInitScript(() => {
    localStorage.setItem('movie_disclaimer_agreed', '1');
    localStorage.setItem('movie_collector_url', 'https://custom.test/api/');
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', e => errors.push(e.message));
  const playing = min => page.waitForFunction(min => {
    const v = document.querySelector('video');
    return v?.videoWidth === 256 && v.currentTime > min && !v.paused && v.readyState >= 2;
  }, min);
  try {
    await page.goto(origin + '/movie');
    await page.locator('.movie-card').filter({ hasText: title }).click();
    await playing(0.4);
    assert.ok(fragments > 0);
    await page.locator('video').evaluate(video => { video.currentTime = 8; });
    await playing(8.2);
    await page.locator('video').evaluate(video => video.pause());
    await page.waitForFunction(() => {
      const item = JSON.parse(localStorage.getItem('movie_watch_history') || '[]')[0];
      return item?.seconds >= 8 && item.lineId === 'custom';
    });
    await page.reload();
    await page.getByRole('button', { name: '观看历史' }).click();
    await page.locator('.his-row button').filter({ hasText: title }).click();
    await playing(8.2);
    assert.deepEqual(errors, []);
    console.log('真实 HLS 通过自定义采集站、双组片源、主清单、子清单、分片解码、拖动及刷新续播测试');
  } catch (error) {
    console.error('HLS', errors, fragments, await page.locator('video').evaluate(v =>
      [v.readyState, v.currentTime, v.duration, v.paused, v.videoWidth, v.error?.message]).catch(() => '未挂载'));
    throw error;
  } finally {
    await context.close();
  }
}

(async () => {
  assert.ok(fs.existsSync(html), '请先构建 /movie');
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH });
  try {
    for (const mobile of [false, true]) await check(browser, mobile);
    await checkMedia(browser);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
