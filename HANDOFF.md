# LYJY Portal · 完整交接日志

> 最后整理：2026-12-26。面向**同时并行运行的三个 Agent**：读完这份文档即可接手，不需要翻聊天记录。
> 本文件随仓库提交，所有 Agent 拉取后看到的是同一份事实来源。

---

## 0. 一句话定位

LYJY Portal 是一个 **Next.js 16 + React 19 + TypeScript + Tailwind 4** 的统一门户，把格式转换、搜索、作业管理、番茄钟、语音朗读、免费影视、免费音乐、GitHub Picks、500 天纪念日、圣诞祝福生成器等整合到单一域名下。首页以「银河圆环 / 列表」双布局为入口，所有子站共享全站登录、会员口径、提醒条和视觉体系。

项目从 `2025-08-04` 单个 `index.html` 起步，`2026-06-29` 合并为统一门户（V4.0），`2026-12-18` 满 500 天，`2026-12-25` 发布 V9.0 与圣诞树，`2026-12-26` 发布 V9.1 手机端整体改版。当前首页共 **24 个入口**（含免费音乐），500 天纪念日数据层固定记录那天的 **23 个入口**。

---

## 1. 环境与基础命令

| 项 | 值 |
|---|---|
| 真实源码 | `D:\lyjy-portal\main`（Git Bash `/d/lyjy-portal/main`） |
| WorkBuddy worktree 占位 | `C:\Users\13418\WorkBuddy\Worktrees\lyjy-portal\main-929e4efc`（空目录，不要在这里找代码） |
| 分支 | `test2` |
| dev server | `http://localhost:3100`，已监听 `0.0.0.0:3100` |
| 手机同 WiFi 测试 | `http://192.168.3.116:3100`（IP 换网络后可能变，以本机局域网 IP 为准） |
| 包管理器 | **只能用 pnpm**（`package.json` 有 `preinstall: npx only-allow pnpm`；`npm install` 在 `node_modules/.pnpm` 结构下会报 `Cannot read properties of null (reading 'matches')`） |

常用命令（在 `D:/lyjy-portal/main` 下）：

```bash
pnpm dev                 # 默认 3000；当前运行的是 3100
pnpm test                # vitest run
pnpm ts-check            # tsc -p tsconfig.json
pnpm lint                # eslint
pnpm build               # 生产构建
git status --short       # 每次动手前必看
```

基线：

- `pnpm test`：**354 个测试通过**（28 个测试文件，含工具箱、作业 Pro、音乐、纪念日数据层）。
- `pnpm ts-check`：**51 个既有 TS 错误**，只要求**零新增**；不要为了清基线去大改旧文件。
- `vitest.config.mts` 测试范围涵盖 `src/features/toolbox/core/**`、`src/features/homework-pro/core/**`、`src/data/**/*.test.ts`、`src/lib/music/**/*.test.ts`、`src/features/music/**/*.test.ts`。

---

## 2. 当前 Git 状态与未提交内容

动手前先跑 `git status -sb` 和 `git log -10 --oneline`。最近的重要提交（由新到旧）：

- `7d433dd feat: LYJY 音乐手机版全面适配（V2.0）`
- `6c6479d feat: 账号中心改版`
- `68446a3 feat: 免费音乐上线`
- `7d1f456 feat: 圣诞生成器支持选择视频封面`
- `ab571dc fix: 圣诞生成器导出画质与祝福即时刷新`
- `20e1225 fix: 恢复圣诞树悬浮入口并避开客服按钮`
- `549689a fix: 精简 V9.0 记录并移除挡住客服的圣诞树按钮`
- `49db236 docs: 添加 V9.0 更新记录`
- `40b40e0 fix: 首页默认弹圣诞树并清理旧版`
- `816d4ac fix: 圣诞树删最后两主题并加首页弹窗`
- `0efd923 feat: 圣诞树改用 Christmas-Greeting-Generator`
- `abff879 fix: 影视资源全面适配手机端`
- `76945a3 fix: 手机全屏强制横向显示`
- `fab7244 fix: 采集站测速更贴合真实网络`
- `82b461d feat: GitHub Picks 加入 Arke 并调整周榜`

**当前工作区有另一个 Agent 正在改的文件（不要覆盖、不要一起提交）：**

```
 M src/app/globals.css              # 从全局样式中拆出影视手机样式（约 -249 行）
 M src/app/movie/page.tsx           # 影视手机端 App 化（+1789 / -995 行级别）
 M src/app/page.tsx                 # 手机改用 PhoneHome，天气 toast 位置调整
 M src/components/SiteToaster.tsx   # 音乐/影视/手机首页 toast 移到底坞上方、深色主题
 M src/components/home/NextVersionDialog.tsx  # 拆出 NextVersionPreview 供手机底部面板复用
 M src/components/home/shared.tsx   # 补番茄钟/免费音乐/GitHub Picks 图标映射
?? src/app/home-phone.css
?? src/app/movie/movie-phone.css
?? src/components/home/PhoneHome.tsx
?? src/components/ui/BottomSheet.css
?? src/components/ui/BottomSheet.tsx
```

这是手机端整体改版：导航首页改成桌面式 `PhoneHome` + 通用 `BottomSheet`，影视页 App 化，`SiteToaster` 避开底坞，`shared.tsx` 补图标映射。继续改这些文件前先读 diff；V9.1 更新记录已单独提交（见第 8.1 节）。

---

## 3. 三个 Agent 并行规则（必须遵守）

1. **只提交自己改过的文件**：显式 `git add <具体路径>`，**绝对禁止 `git add -A` / `git add .`**。
2. **只 commit，不 push**：推送由站主在 GitHub Desktop 完成。
3. **公共文件先对账**：改 `globals.css`、`package.json`、`VersionDialog.tsx`、`csAgents.ts`、`services.ts`、`layout.tsx`、`SiteToaster.tsx` 前先 `git diff`，确认别人没有未提交改动；样式追加到文件末尾不同区块，避免改同一行。
4. **建议文件域分片**：
   - Agent A：影视 `/movie` + 播放器 + `movie-phone.css` + `BottomSheet`
   - Agent B：音乐 `/music` + 账号 `/login` `/profile` + `/api/music` + `components/account`
   - Agent C：圣诞树静态页 + 更新记录 / 客服口径 + GitHub Picks + 纪念日文档
5. **共用 3100 dev server**：热更新会互相影响；不要随便 kill 或重启，要独立端口先确认没人占用。
6. **无头浏览器验证**：`--user-data-dir` 必须放仓库外（如系统临时目录），用完立即删除；不要放进项目目录，否则会被误提交。
7. **文案口径**：给用户看的文案克制、简短、说人话；更新记录 5–8 条以内；不要写「本地开发与线上出口不同」这类内部说明给终端用户；不要把每一项改动都塞进更新日志。
8. **提交前自检**：`git status --short` 确认只包含本轮文件；`pnpm test` 和 `pnpm ts-check` 无误后再提交。

---

## 4. 技术栈与目录结构

### 4.1 核心依赖

- 框架：`next 16.1.1`、`react 19.2.3`、`react-dom 19.2.3`、`typescript 5`
- 样式：`tailwindcss 4`、`@tailwindcss/postcss`、`tw-animate-css`、`framer-motion 11`
- UI 基础：Radix UI全家桶（dialog / select / tabs / popover / tooltip / scroll-area 等）、`cmdk`、`vaul`、`lucide-react`、`sonner`
- 数据与后端：`@neondatabase/serverless`（Neon Postgres）、`drizzle-orm`、`@supabase/supabase-js`、`zod`、`nodemailer`
- 文件与媒体：`@ffmpeg/ffmpeg`（浏览器本地转码，worker 本地化）、`pdfjs-dist`、`pdf-lib`、`jspdf`、`jszip`、`xlsx`、`papaparse`、`tesseract.js`、`@zxing/library`、`jsqr`、`jsbarcode`、`qrcode`、`mammoth`、`fast-xml-parser`、`smol-toml`、`js-yaml`
- AI：`coze-coding-dev-sdk`、`src/lib/aiChain.ts`（多模型链路）、`src/app/api/chat/route.ts`、`src/app/api/homework/ask/route.ts`

### 4.2 顶层目录

```
src/
├── app/                  # Next App Router：页面 + API 路由
│   ├── page.tsx          # 首页入口（RingLayout / ListLayout 切换）
│   ├── layout.tsx        # 根布局：字体、FontAwesome 本地样式、AnniversarySplash、SiteToaster
│   ├── globals.css       # 全站样式：圆环、玻璃、动效底座、影视、免责声明等
│   ├── api/              # 44 个 API 路由（见第 7 节）
│   └── <route>/page.tsx  # 各子站页面（见第 6 节）
├── components/           # 公共组件
│   ├── home/             # 首页布局、节点、弹窗、弹层、倒计时、圣诞树
│   ├── anniversary/      # 500 天星图 / 时光机 / 时间胶囊场景
│   ├── account/          # 账号中心视觉（AccountBar、clearAccount.css、glow/countup hooks）
│   ├── ui/               # shadcn/Radix 基础组件（含正在新增的 BottomSheet）
│   ├── fx/Fx.tsx         # 通用动效底座（Spotlight / Border Beam / Scroll Reveal / TiltCard / CountUp / Typewriter）
│   ├── converters/       # 工具箱转换器
│   ├── search-b/         # 搜索页 Pro 组件
│   ├── tts/              # 语音朗读组件
│   ├── product/          # 产品下载页组件
│   └── *.tsx             # 统计弹窗、热榜、 HolidayCalendar、GPUTierChart、Guestbook 等
├── data/                 # 事实来源
│   ├── services.ts       # 首页入口清单 + 分类 + 详情 + Pro/原版/关停口径
│   ├── products.ts       # 产品下载详情
│   ├── searchB.ts        # 23 个搜索引擎配置
│   ├── anniversary.ts    # 500 天数据层（36 存档 / 13 可玩 / 4 产品线 / 7 步 / 故事）
│   ├── anniversaryDates.ts  # 全站唯一日期定义（东八区）
│   ├── anniversarySplash.ts # 500 天邀请弹窗规则 + 存储键
│   └── csAgents.ts       # 智能客服知识库与口径
├── features/             # 大型业务模块
│   ├── toolbox/          # 工具箱 Pro 核心逻辑与测试
│   ├── homework-pro/     # 作业 Pro 核心逻辑与测试
│   ├── studyroom/        # LYJY 自习室
│   └── music/            # 免费音乐 UI 与状态（搜索/队列/歌词/收藏/歌单/皮肤）
├── lib/                  # 工具与底层
│   ├── db.ts             # Neon SQL 客户端 + 懒建表（pro_meta、music_libraries 等）
│   ├── unifiedAuth.ts    # 全站统一登录态
│   ├── aiChain.ts        # AI 多模型链路
│   ├── music/            # 五平台音源适配 + LRC + 匹配 + 参数校验（含测试）
│   └── *.ts              # weather / utils / sunset / serviceNav / portalAlert / pomodoro-utils 等
└── types/                # 如存在，跟随 tsconfig
public/
├── github-picks/index.html     # GitHub Picks 单页
├── christmas-generator.html    # 圣诞祝福生成器（唯一圣诞页面）
├── christmas.html              # 仅跳转到 christmas-generator.html
├── christmas-LICENSE.txt       # 圣诞生成器 MIT 许可
├── versions/<id>/              # 13 个可运行历史存档
├── anniversary/posters/        # 纪念日海报
├── portal-shots/               # 门户版本截图
├── vendor/                     # 本地化第三方资源（FontAwesome、hls.min.js、pdf worker）
├── pdf/                        # pdfjs worker：public/pdf/pdf.worker.min.mjs（不要改 CDN）
├── ffmpeg/                     # ffmpeg wasm core（本地，不依赖国外 CDN）
├── downloads/                  # 桌面安装包（>100MB 的 zip/exe 在 .gitignore 里）
├── games/vertical-control/     # 垂直管制电梯模拟器
└── music/                      # 音乐页静态资源
```

---

## 5. 首页架构

入口在 `src/app/page.tsx`，状态 `layoutMode: 'ring' | 'list'`，默认 `ring`，`localStorage['portalLayout']` 记忆。窄屏（`<768px`）或矮屏（`<560px`）默认退化成列表，除非用户手动点「圆环」得 `forceRing`。

### 5.1 两套布局

- `src/components/home/RingLayout.tsx` + `GalaxyRing.tsx` + `ringAngles.ts` + `ServiceNode.tsx`
  - 银河圆环布局：服务节点按分类弧线分布，最多约 22 个节点，矮屏容易压字，因此有 `isCompact` 退化逻辑。
  - 悬停节点时中心详情「瞬移」到视口左上角停靠，显示服务介绍、主按钮与所有版本入口（`ServiceDetailDrawer.tsx`）。
  - 右下角四个 FAB：统计、智能客服、更新记录、返回旧布局。
- `src/components/home/ListLayout.tsx`
  - 手机与矮屏默认布局；分类折叠、AuthEntry、服务卡片、同样的右下角四个 FAB。

### 5.2 首页公用弹窗与小组件

| 组件 | 作用 |
|---|---|
| `AnniversarySplash.tsx` | 500 天邀请弹窗，挂在根布局；窗口 `12/18 20:00` ～ `12/24`，12/25 起停；模拟模式也遵守截止 |
| `VersionDialog.tsx` | 更新记录；`SITE_RELEASES[0]` 为 V9.1，`CURRENT_VERSION` 自动取版本号；导出 `SiteUpdateLog` / `CURRENT_DATE` 供手机底部面板复用 |
| `NextVersionDialog.tsx` | 更新预告：顶部滑块切「V9.5 更新」「远期规划」两页；V9.5 确定上线广东高考英语听说模拟平台（VIP）、全站更多功能手机端适配，有望更新免费音乐 2.0；远期规划 AI 资讯；底部催更按钮 |
| `StatisticsModal.tsx` | 访问统计弹窗，圆环风格 |
| `MobileDesktopHint.tsx` / `MobileNoticeDialog.tsx` / `MobileBlockNotice.tsx` | 手机识别、圆环偏差提示、全站唯一「仅电脑版可访问」灰显拦截 |
| `ChristmasTree.tsx` | 圣诞树首页入口：开启后自动弹一次 + 右下角小树按钮（在四个 FAB 上方，不挡客服） |
| `SiteToaster.tsx` | 全站提醒条；音乐 / 影视手机版放到底坞上方并切深色，其它页面顶部居中 |

### 5.3 首页入口数据

`src/data/services.ts` 是首页唯一入口清单，分五类：

- `core` 核心入口（2）：主页 `/home`、搜索页 `/search/pro`（原版 `/search` 已于 2026-11-01 关停）
- `tools` 效率工具（5）：格式转换工具箱 Pro `/toolbox/pro`（原版 `/toolbox` 已于 2026-10-25 关停）、作业管理系统 `/homework/pro/glass`（新旧版并存，`/homework` 不关停）、番茄钟·自习室 `/pomodoro`（原版番茄钟必须原样保留，`/studyroom` 是重构版入口）、语音朗读 `/tts`、GitHub Picks `/github-picks/index.html`
- `entertainment` 娱乐休闲（4）：免费影视资源 `/movie`、免费音乐 `/music`、城市深夜电台（施工中）、视频播放器（已下架）
- `fun` 趣味应用（5）：斗地主、水果游戏、大富翁计分器、老人训练题（外链 Netlify），垂直管制 `/games/vertical-control/index.html`
- `download` 产品下载（8）：强力锁、格式转换桌面版（已下线）、Windows Toolbox 应用版、Windows 工具网页版、校园助手、试卷批注助手、自动签到助手、AI 聊天

`ServiceItem` 字段支持 `pro` / `versions` / `oldUrl` / `sunset` / `oldNote` / `badge` / `soon` / `unavailable` / `alert` / `details`，用于「查看详情」抽屉里的版本切换与关停提示。

**口径提醒**：首页现在共 24 个入口（含 `music`）；`src/data/anniversary.ts` 用 `AFTER_ANNIVERSARY = new Set(['music'])` 把音乐排除，保证纪念日页面与故事里的数字仍是 23。以后再加入口，记得同步这个集合，否则 `anniversary.test.ts` 会提醒。

---

## 6. 全站页面路由表

| 路由 | 文件 | 职责 / 注意 |
|---|---|---|
| `/` | `src/app/page.tsx` | 门户首页，圆环/列表双布局 |
| `/home` | `src/app/home/page.tsx` | 首页首页/每日名言/音乐播放器/功能入口（与 `/` 不同，是核心入口之一） |
| `/search`、`/search/pro` | `src/app/search/page.tsx`、`pro/page.tsx` | 搜索页与 Pro 版；`src/data/searchB.ts` 23 个引擎；搜索专员口径「纯前端、不经过本站服务器、不需要登录」不可误改 |
| `/toolbox`、`/toolbox/pro` | `src/app/toolbox/page.tsx`、`pro/page.tsx` | 工具箱与 Pro 版（V3.1.0 共 10 个标签）；pdfjs worker 本地 `public/pdf/pdf.worker.min.mjs` 不要改 CDN |
| `/homework`、`/homework/pro` | `src/app/homework/page.tsx`、`pro/page.tsx` | 旧版作业与新 Pro 版并存，共用账号与云端数据；Pro 子页：`/ai`、`/planner`、`/glass`、`/glass/ai`、`/glass/planner`、`/updates` |
| `/pomodoro`、`/studyroom` | `src/app/pomodoro/page.tsx`、`studyroom/page.tsx` | 原版番茄钟必须原样保留；LYJY 自习室是全新重构推荐入口；两版共用 `pomodoro-tasks` / `pomodoro-statistics` localStorage |
| `/tts` | `src/app/tts/page.tsx` | 语音朗读，TTS 与作业 AI 已做 VIP 门控 |
| `/movie` | `src/app/movie/page.tsx` | 免费影视资源，深度适配手机端；**当前有并行 Agent 大改，见第 2 节** |
| `/music`、`/music/profile` | `src/app/music/page.tsx`、`profile/page.tsx` | 免费音乐（LYJY 音乐），天光/曜石皮肤，`SKIN_BOOT` 在 hydration 前写 `<html data-music-skin>`；layout 已加 `suppressHydrationWarning` |
| `/cs` | `src/app/cs/page.tsx` | 智能客服，知识库在 `src/data/csAgents.ts` |
| `/login`、`/profile` | `src/app/login/page.tsx`、`profile/page.tsx` | 全站统一登录（邮箱登录、找回密码）与个人主页（VIP 权益对比） |
| `/weather` | `src/app/weather/page.tsx` | 天气详情页，进首页弹 5 秒天气关怀 toast |
| `/video`、`/video/[id]`、`/video/admin` | `src/app/video/*` | 视频播放/管理页，与首页入口里「视频播放器已下架」不同，是独立模块 |
| `/product/[slug]` | `src/app/product/[slug]/page.tsx` | 产品下载详情，数据来自 `src/data/products.ts` |
| `/anniversary` | `src/app/anniversary/page.tsx` | 500 天星图（默认）；开关 `NEXT_PUBLIC_ANNIVERSARY_OPEN=1` |
| `/anniversary/machine` | `src/app/anniversary/machine/page.tsx` | 500 天时光机（13 个可运行旧存档） |
| `/anniversary/capsule` | `src/app/anniversary/capsule/page.tsx` | 730 天时间胶囊，解锁日 `2027-08-04`；数据库表 `anniversary_capsules` |
| `/github-picks/index.html` | `public/github-picks/index.html` | 单页静态站，加入 Arke，精选区 `featuredRank` 周榜顺序 |
| `/christmas-generator.html` | `public/christmas-generator.html` | 圣诞祝福生成器（唯一圣诞页面） |
| `/christmas.html` | `public/christmas.html` | 仅跳转到 `/christmas-generator.html` |

**保留路径**：Next 把 `/500` 当状态码保留路径，会返回 500，不要再建这个路由。

---

## 7. API 路由总览

按业务域分组（全部在 `src/app/api/`）：

- **账号与用户**：`user/bind-email`、`user/reset-password`、`email-code`、`reward500`、`nudge`
- **作业**：`homework/auth/login`、`homework/auth/register`、`homework/tasks`、`homework/tasks/[id]`、`[id]/toggle`、`[id]/pin`、`homework/parse`、`homework/import`、`homework/estimate`、`homework/grade`、`homework/ocr`、`homework/ask`、`homework/pro/meta`
- **TTS**：`tts/auth/login`、`tts/auth/register`、`tts/generate`、`tts/ocr`、`tts/vip/status`、`tts/vip/trial`
- **音乐**：`music/search`、`music/url`、`music/health`、`music/lyric`、`music/browse`、`music/detail`、`music/library`、`music/pick`
- **影视**：`movie`（列表/详情代理，`ac=list` / `ac=detail`）、`movie/stream`（m3u8 代理）、`movie/ping`（节点测速，并发 3、超时 10s）
- **纪念日与对时**：`anniversary-time`、`beijing-time`、`geo`、`capsule`、`feedback`、`guestbook`
- **AI / 其它**：`chat`、`video`、`video/[id]`

`src/lib/db.ts` 使用 `@neondatabase/serverless`，懒建表模式：`pro_meta`（作业 Pro 元数据）、`music_libraries`（音乐收藏/歌单，按 `user_id` 一行 JSONB + `version` 乐观锁 CAS）、`anniversary_capsules`。

---

## 8. 数据层与内容口径

### 8.1 版本与客服口径（必须同步）

- `src/components/home/VersionDialog.tsx`
  - `SITE_RELEASES[0]` 为 **V9.1**（6 条重点，围绕手机端），`latest: true` 只加在第一条；V9.0 为上一版。
  - `CURRENT_VERSION = SITE_RELEASES[0].version`，页脚 / HUD / 500 天弹窗都跟随它。
- `src/data/csAgents.ts`
  - 客服知识库，包含专员设定、版本历史、VIP 权益、500 天暗号「500天纪念奖励」等。
  - 当前最新条目已同步 V9.1，页脚版本号 V9.1。
  - 搜索专员段「纯前端、不经过本站服务器、不需要登录」是产品定位，别误改。
- 改版本号或更新记录时，两处一起改，条目控制在 5–8 条。

### 8.2 500 天纪念日

- 日期常量全在 `src/data/anniversaryDates.ts`（东八区，`sv-SE` 输出日期避免漂移）：
  - `SITE_START = 2025-08-04`
  - `ANNIVERSARY_DAY = 2026-12-18`
  - `ANNIVERSARY_OPEN_AT = 2026-12-18T20:00:00+08:00`
  - `SPLASH_END_DAY = 2026-12-24`（12/25 起停，让位给圣诞树）
  - `MERGE_DAY = 2026-06-29`
  - `CAPSULE_UNLOCK_DAY = 2027-08-04`
- 数据层 `src/data/anniversary.ts`（旧文档 `500天纪念日-完整交接文档.md` 里说的 `anniversaryPlans.ts` 已迁移到此文件，旧文档仅作历史参考）：
  - `SNAPSHOTS` 36 条存档、`PLAYABLE` 13 条可运行（对应 `public/versions/<id>/index.html`）
  - `LINES` 4 条产品线：`home` / `nav` / `search` / `tool`
  - `STEPS` 7 步、`RING_STAGES`、`STORY`、`RELEASES`、`PORTAL_VERSIONS`
  - `ARCHIVE` 统计全部由存档推导：`snapshots: 36`、`playable: 13`、`services: 23`、`files`、`lines`
  - `src/data/anniversary.test.ts` 守着所有数字，改 `services.ts` 或故事数字时会提醒同步
- 邀请弹窗规则 `src/data/anniversarySplash.ts`：
  - `shouldShowSplash`、`isSplashWindow`、`memoryAfterLeave`、localStorage `SPLASH_NEVER_KEY`、sessionStorage `SPLASH_LATER_KEY`
  - 12/25 起 `isSplashWindow` 为 false；`AnniversarySplash.tsx` 的模拟模式也检查 `isSplashWindow(Date.now())`，不再绕过截止。

---

## 9. 各子站详细说明

### 9.1 圣诞树（2026-12-25）

- 来源：`yiming-0992/Christmas-Greeting-Generator`（MIT），单文件离线版原样接入 `public/christmas-generator.html`（约 1.6MB），许可 `public/christmas-LICENSE.txt`。
- 原理：WebGL2 实时 3D 粒子（约几十万 `gl.POINTS`）+ GLSL 着色器 + FBO 离屏缓冲 + Bloom 泛光 + 横向炫光 + 运动模糊；配乐 Web Audio / OfflineAudioContext；导出用 WebCodecs `VideoEncoder` H.264 + `AudioEncoder` AAC 现场封装 MP4，不是播放现成视频。
- 项目定制：
  - 9 款主题（删掉最后两个角色故事「胡桃夹子」「仙境茶会」，`names.slice(0,9)` + aria-label 同步）
  - 主题切换改为异步：先亮选中态和「正在切换场景…」遮罩，下一帧再编译，期间禁用按钮防连点
  - 导出码率优先 80Mbps 恒定，回退 56Mbps 可变，开启高质量缩放
  - 改名字/祝福时只暂停并刷新文字层，中文输入法选词后补刷，不再需要点导出/预览才变
  - 新增「设为封面」相机按钮 + 封面缩略图/时间行 + 「下载封面」1920×1080 PNG；重新打开默认停在所选封面帧
  - 初始静止帧默认 13.35 秒（作者原设计，方便检查片尾排版），点播放从 0 秒开始
- 首页入口：`src/components/home/ChristmasTree.tsx` + `.module.css`
  - 开关 `NEXT_PUBLIC_CHRISTMAS_OPEN=1`（`.env.production` 与 `.env.local` 已设）；开发环境 `?christmas=preview` 可预演
  - 自动弹一次（sessionStorage `lyjy_christmas_popup_seen`），弹窗一个按钮「进入圣诞树」直达 `/christmas-generator.html`
  - 右下角小树按钮可重开，位置在四个 FAB 上方（桌面 `bottom:232px`，手机 `bottom:96px`），不挡智能客服
  - `/christmas.html` 只是跳转页，不要再往里塞内容

### 9.2 免费音乐（V9.0）

- 页面 `/music`（`src/app/music/page.tsx`）+ `/music/profile`；核心 UI `src/features/music/`（`MusicApp`、`PlayerBar`、`Controls`、`LyricsPanel`、`ImmersivePlayer`、`PlaylistViews`、`KindPicker`、`EntityGrid`、`BottomSheet` 等）。
- 五平台音源：`src/lib/music/sources/` 下 `kuwo.ts`、`migu.ts`、`netease.ts`、`qq.ts`、`kugou.ts`；合并去重、自动换源、LRC 歌词解析。
- API：`/api/music/{search,url,health,lyric,browse,detail,library,pick}`。
- 云端收藏/歌单：`music_libraries` 表懒建，按 `user_id` 一行 JSONB + `version` 乐观锁；本地也有兜底。
- 两套皮肤：天光 / 曜石，由 `src/features/music/skin.ts` 的 `SKIN_BOOT` 在 hydration 前写 `<html data-music-skin>`，根布局已加 `suppressHydrationWarning`。
- 手机版已全面适配（提交 `7d433dd`）；toast 位置由 `SiteToaster.tsx` 根据 `--lyjy-toast-bottom` 放到底坞上方。

### 9.3 影视资源

- 页面 `src/app/movie/page.tsx`，API `/api/movie`、`/api/movie/stream`、`/api/movie/ping`。
- 苹果 CMS V10 标准接口聚合 8 个采集站：`COLLECTOR_PRESETS` 与 `PLAY_LINES` 一一对应（①非凡影视 ②360资源 ③无尽资源 ④最大资源 ⑤极速资源 ⑥魔都资源 ⑦火狐资源 ⑧光速资源）。
- 自定义 HLS 播放器（本地 `public/vendor/hls.min.js`）：倍速、画质、音量、进度、上一集/下一集、本地观看历史、极简模式、横屏兜底。
- 手机全屏：Android 先 `requestFullscreen()` 再 `screen.orientation.lock('landscape')`；iOS 或锁方向失败进可控横屏层（播放器旋转 90°、`100vmax × 100vmin`），带「退出横屏」按钮。
- 测速：并发限制 3、超时 10s，失败文案「当前网络不可达」；服务端发起，本地与线上出口网络不同结果不同属正常，不要给用户写内部解释。
- **当前有并行 Agent 正在重构手机端并拆出 `movie-phone.css` / `BottomSheet.*`，先读第 2 节 diff 再动。**

### 9.4 账号中心

- 统一登录页 `/login`（`src/app/login/page.tsx`），个人主页 `/profile`（`src/app/profile/page.tsx`），视觉组件 `src/components/account/`（`AccountBar.tsx`、`clearAccount.css`、`useClearGlow.ts`、`useCountUp.ts`）。
- 邮箱登录、绑定邮箱、验证码、找回密码（`api/user/reset-password`）；全站登录态 `src/lib/unifiedAuth.ts`；旧版作业登录/注册 API 已接入统一口径。
- VIP 权益对比、云端会员同步 `syncVipFromCloud`；TTS 与作业 AI 已做 VIP 门控（提交 `59a457f`）。
- 旧 `login.module.css` 和 `profile.module.css` 已删除，样式集中在 `components/account/clearAccount.css`。

### 9.5 作业管理系统

- 旧版 `/homework` 不关停，与 Pro 版 `/homework/pro` 并存、共用账号与云端作业数据（`src/lib/db.ts` 的 `pro_meta`）。
- Pro 版子页：`/ai`（多会话 AI 问答、双模型、平台审核、Markdown）、`/planner`（智能排期）、`/glass`（澄澈玻璃版，与 Pro 数据互通、外观独立）、`/glass/ai`、`/glass/planner`、`/updates`。
- 核心逻辑在 `src/features/homework-pro/core/`（日期、批处理、统计、导入导出、分组、合并、捕获、成就等），测试齐全。

### 9.6 工具箱 Pro / 搜索 Pro / 语音朗读

- 工具箱 Pro `/toolbox/pro`：V3.1.0 共 10 个标签；`src/features/toolbox/core/` 含数据转换、压缩、哈希、文本批处理、PDF 操作、图片布局、代码格式化等；FFmpeg worker 与 pdfjs worker 均本地化，不要改 CDN。
- 搜索 Pro `/search/pro`：`src/data/searchB.ts` 23 个引擎；搜索专员定位不可改。
- 语音朗读 `/tts`：`src/components/tts/`，支持在线合成、下载 MP3、历史缓存、混音导出、OCR；VIP 门控已在 `api/tts/vip/*`。

### 9.7 GitHub Picks

- `public/github-picks/index.html` 单页静态站，不依赖 Next 路由。
- 已加入 `Koimsurai/Arke`（Rust + GPUI Windows 文件管理器，23,465 stars，AGPL-3.0），并新增 `featuredRank` 字段控制周榜顺序：REA 1、Arke 2、Argus 3；卡片标签显示「周榜1/2/3」。
- 数据格式注释在文件头部，`featured` 表示进精选候选池，`featuredRank` 数字越小越靠前。

### 9.8 手机端整体改版（V9.1，其他 Agent 进行中）

- 通用底部面板 `src/components/ui/BottomSheet.tsx` + `.css`：portal 到 `<body>`，深色玻璃，支持点外/Esc/下拉关闭，锁滚动与焦点还原；`head` / `foot` 可自定义。
- 手机导航首页 `src/components/home/PhoneHome.tsx` + `src/app/home-phone.css`：顶部标题和搜索条直达搜索页 Pro；可用服务做 App 图标网格，点开先在 `BottomSheet` 看介绍与所有版本入口；最后一个「更多服务」文件夹收纳受限/筹备/已下线服务；底坞为统计、客服、更新、我的；更新记录与更新预告从底部面板打开（复用 `SiteUpdateLog` / `NextVersionPreview`）。
- `src/app/page.tsx` 用 `useIsPhone()` + `PHONE_RULE` 在浏览器端判断手机，手机直接渲染 `PhoneHome`，不再弹「建议使用电脑版」；天气 toast 在手机上也放到底坞上方。
- 影视页 `/movie` 手机版 App 化：底坞五页签（首页/分类/搜索/历史/设置）、底部筛选面板、最近搜索与正在热更、迷你播放条（关掉播放页仍继续播）、进页面全屏引导（「暂不用」静默一周）、横屏兜底与提醒条自动避让。
- `SiteToaster.tsx` 在音乐 / 影视 / 手机首页都把提醒条放到底坞上方并切深色主题；`shared.tsx` 补齐 `fa-book-open-reader` / `fa-music` / `fa-star` 图标映射。

---

## 10. 公共样式与视觉体系

- `src/app/globals.css` 是全站样式总表，按区块组织：
  - 全局过渡 / 焦点 / 选中 / 动画（约 140–215 行）
  - 银河圆环布局、星点轨道、分类弧线、节点能量连线、中心核心停靠（约 217–800 行）
  - 统计弹窗、教程聚光灯、Pro 入口按钮与版本说明（约 887–1330 行）
  - 下一代预告弹窗动画、通用动效底座（Spotlight / Border Beam / Scroll Reveal / TiltCard / CountUp / Typewriter，约 1334–1490 行）
  - 影视资源深色玻璃风格（免责声明 `.ds-*`、设置 `.set-*`、筛选 `.movie-*`、手机端 `.movie-fs-*`、横屏层 `.movie-player.is-landscape` 等）
  - **注意**：当前并行 Agent 正在把影视手机样式拆到 `src/app/movie/movie-phone.css`、手机首页样式放到 `src/app/home-phone.css`，`globals.css` 已减少约 249 行，务必先读 diff。
- `src/components/fx/Fx.tsx` + `globals.css` 末尾「通用视觉动效」区提供通用动效能力。
- 图标：FontAwesome 已本地化到 `public/vendor/fontawesome/css/all.min.css`（曾在部分网络下 CDN 连接失败导致纯图标按钮消失，不要改回 CDN）。
- CSS Module 坑：**不要写裸元素选择器**（如 `kbd`），否则该路由直接 500；要写成 `.某类 kbd`。

---

## 11. 环境变量

`.env.example` 已列出常用项；`.env.local` 含真实密钥且已 gitignore，**绝对不要提交**。

关键开关：

| 变量 | 作用 |
|---|---|
| `DATABASE_URL` | Neon Postgres 连接串 |
| `NEXT_PUBLIC_ANNIVERSARY_OPEN=1` | 纪念日三页显示完整内容（`.env.production` 已设） |
| `NEXT_PUBLIC_ANNIVERSARY_SIMULATE` | 500 天预览模拟；`.env.local` 现为 `0`，12/25 起模拟模式也遵守截止 |
| `NEXT_PUBLIC_CHRISTMAS_OPEN=1` | 首页圣诞树弹窗与小树入口（`.env.production` 与 `.env.local` 已设） |
| `AGNES_CN_API_KEY` / `AGNES_API_KEY` / `AGNES_VISION_API_KEY` / `ZHIPU_API_KEY` | AI 链路密钥 |
| `MAIL_HOST/PORT/SECURE/USER/PASS/TO` | 邮箱验证码与找回密码 |
| `K780_APPKEY` / `K780_SIGN` | 北京时间对时 |
| `COZE_API_KEY` / `COZE_MODEL_BASE_URL` | 作业智能分点（可选，回退本地拆分） |

---

## 12. 验证与踩坑清单

1. **无头验证 framer-motion 动画**：入场动画在 headless 下停首帧，要注入 `[style*="opacity"]{opacity:1!important;transform:none!important}` 才能看到最终布局。
2. **探针 iframe 宽度**：375px 窗口测试要写死 `width:375px`，用 `100vw` 会假性横向裁切。
3. **动态导入组件截图**：Edge headless 加 `--virtual-time-budget=6000`，否则截到空白主面板。
4. **浏览器 user-data-dir**：必须放仓库外，用完删除。
5. **本地与线上测速差异**：影视采集站测速由服务器发起；本地电脑与 Netlify 出口网络不同，结果不同属正常，不给终端用户写内部解释。
6. **Next public 目录 index**：`public/foo/index.html` 在 Next 下访问 `/foo/` 会重定向 404，静态页要用显式 `.html` 文件名（如 `/christmas-generator.html`、`/github-picks/index.html`）。
7. **CSS Module 裸元素选择器**：见第 10 节。
8. **测试基线**：`pnpm test` 354 通过；`pnpm ts-check` 51 既有错误，零新增即可。

---

## 13. 已知待办与推送前注意

1. **历史明文 API Key**：`src/app/api/chat/route.ts` 和 `src/lib/aiChain.ts` 有之前就写进代码的明文 Key（不是本轮引入）。公开推送前建议改成只读环境变量。
2. **`NextVersionDialog.tsx` 文案**：仍把「免费音乐」写成下一代预告方向，但免费音乐已 Beta 上线；后续可改成只留 AI 资讯，或调整措辞。
3. **当前未提交影视大改**：见第 2 节，另一个 Agent 正在改 `/movie` 手机端与 `BottomSheet`，别覆盖，也别 `git add -A` 顺手带走。
4. **推送由站主完成**：三个 Agent 只 commit，不 push；commit 后汇报改动文件与验证结果。
5. **交接日志维护**：本文件是并行开发事实来源。谁改了全局口径、路由、环境变量或新增大模块，顺手更新对应章节并单独提交。

---

## 14. 三个 Agent 的推荐分工与交接检查表

| Agent | 建议文件域 | 不要碰 |
|---|---|---|
| A | `src/app/movie/*`、`src/app/api/movie/*`、`src/components/ui/BottomSheet.*`、影视样式 | 其它 Agent 的未提交改动；首页公共弹窗 |
| B | `src/app/music/*`、`src/app/api/music/*`、`src/features/music/*`、`src/lib/music/*`、`src/app/login/*`、`src/app/profile/*`、`src/components/account/*`、`src/lib/unifiedAuth.ts` | 影视目录；圣诞静态页 |
| C | `public/christmas*`、`src/components/home/ChristmasTree.*`、`src/components/home/VersionDialog.tsx`、`src/data/csAgents.ts`、`public/github-picks/index.html`、`src/data/anniversary*` | 影视与音乐业务目录 |

每次交接至少说清：

1. 本轮改了哪些文件（相对 `git status --short` 基线）
2. 是否改了公共文件（`globals.css` / `services.ts` / `VersionDialog.tsx` / `csAgents.ts`）
3. `pnpm test` 与 `pnpm ts-check` 结果
4. 是否还有未提交内容、是否 push（应当没有）
