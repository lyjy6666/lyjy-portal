# LYJY Portal 交接日志（2026-12-26）

> 给并行运行的三个 Agent 用。读这份就能接手，不用翻聊天记录。

## 1. 环境

- 真实源码：`D:\lyjy-portal\main`（Git Bash `/d/lyjy-portal/main`）。WorkBuddy 的 `C:\Users\13418\WorkBuddy\Worktrees\lyjy-portal\main-929e4efc` 是空占位，不要在那里找代码。
- 分支：`test2`，当前 HEAD `7d433dd feat: LYJY 音乐手机版全面适配（V2.0）`，相对 `origin/test2` ahead 1。
- dev server：`http://localhost:3100`，已监听 `0.0.0.0:3100`；手机同 WiFi 可访问 `http://192.168.3.116:3100`。
- 装包只能用 `pnpm`；`npm install` 在 pnpm 的 `node_modules/.pnpm` 结构下会报 `Cannot read properties of null (reading 'matches')`。
- 验证：`pnpm -C D:/lyjy-portal/main test`（当前 354 通过）；`pnpm -C D:/lyjy-portal/main ts-check`（基线 **51 个既有错误**，只要求零新增）。

## 2. 当前未提交内容（别覆盖）

以下文件是另一个 Agent 正在改的，提交前务必先 `git status --short` 对账，**不要 `git add -A`**：

```
 M src/app/globals.css
 M src/app/movie/page.tsx
 M src/components/SiteToaster.tsx
?? src/app/movie/movie-phone.css
?? src/components/ui/BottomSheet.css
?? src/components/ui/BottomSheet.tsx
```

大致是影视手机端二次适配和通用底部弹层。谁继续改这块，先读这些 diff。

## 3. 三个 Agent 并行规则

1. **只提交自己改过的文件**，显式 `git add <具体路径>`；绝对不要 `git add -A`。
2. **只 commit，不 push**。推送由站主在 GitHub Desktop 里做。
3. 改公共文件（`globals.css`、`package.json`、`VersionDialog.tsx`、`csAgents.ts`、`services.ts`、`layout.tsx`）前先 `git diff` 看有没有别人未提交内容；样式追加到文件末尾不同区块，别改同一行。
4. 建议文件域分片，减少冲突：
   - Agent A：影视 `/movie` + 播放器 + `movie-phone.css`
   - Agent B：音乐 `/music` + 账号 `/login` `/profile` + `/api/music`
   - Agent C：圣诞树静态页 + 更新记录 + GitHub Picks
5. 共用 3100 dev server，热更新会互相影响。不要随便 kill 或重启；需要独立端口先确认没人占用。
6. 无头浏览器验证时 `--user-data-dir` 必须放仓库外（如系统临时目录），用完删除。
7. 文案克制简短；更新记录 5–8 条以内，不写宣传腔和 AI 腔；不要给终端用户写“本地开发与线上出口不同”这类内部说明。

## 4. 已上线功能与关键文件

### 版本口径
- `src/components/home/VersionDialog.tsx`：`SITE_RELEASES[0]` 为 **V9.0**（5 条重点），`CURRENT_VERSION` 自动取第一条。
- `src/data/csAgents.ts`：客服版本口径同步 V9.0，页脚版本号 V9.0。
- 更新日志和客服口径改动时两处一起同步。

### 圣诞树（12/25）
- 唯一页面：`public/christmas-generator.html`（来自 `yiming-0992/Christmas-Greeting-Generator`，MIT，许可放 `public/christmas-LICENSE.txt`）。`/christmas.html` 只做跳转。
- 首页入口：`src/components/home/ChristmasTree.tsx` —— 开启后自动弹一次（sessionStorage 记一次），右下角小树按钮可重开；小树位于四个 FAB 上方（桌面 `bottom:232px`，手机 `bottom:96px`），不挡智能客服。
- 开关：`NEXT_PUBLIC_CHRISTMAS_OPEN=1`（`.env.production` 已设，`.env.local` 也已设）；本地开发可直接 `?christmas=preview`。
- 生成器定制：9 款主题（删了胡桃夹子、仙境茶会）、异步切主题带加载遮罩、80Mbps 恒定码率导出 + 56Mbps 回退、祝福即时刷新、相机按钮「设为封面」+「下载封面」1080p PNG。
- 500 天邀请弹窗：`SPLASH_END_DAY='2026-12-24'`，12/25 起停；`AnniversarySplash.tsx` 模拟模式也遵守截止。

### 免费音乐（V9.0）
- 页面 `/music`，API `/api/music/*`，核心 `src/features/music/`、`src/lib/music/`。
- 五平台搜歌、自动换源、歌词、收藏/歌单、天光/曜石皮肤；`music_libraries` 表懒建。
- 首页入口在 `src/data/services.ts`（id `music`），纪念日口径保持 23 个入口（`AFTER_ANNIVERSARY`）。

### 账号中心
- 统一登录页 `/login`、个人主页 `/profile`、`src/components/account/`、`src/lib/unifiedAuth.ts`。
- 支持邮箱登录、找回密码、VIP 权益对比；新旧作业版共用登录态。

### 影视资源
- 手机端适配与主布局在 `src/app/movie/page.tsx` + `src/app/globals.css` 的 `.movie-*` 区块；**当前有并行 Agent 改这块，见第 2 节**。
- 手机全屏：Android 请求全屏后锁横屏，iOS/失败进可控横屏层（旋转 90°、`100vmax × 100vmin`）。
- 采集站测速：并发限制 3、超时 10s，失败文案「当前网络不可达」；线上与本地出口网络不同，结果不同属正常。

### GitHub Picks
- `public/github-picks/index.html`：加入 `Koimsurai/Arke`，精选区用 `featuredRank` 指定周榜顺序（REA 1、Arke 2、Argus 3）。

## 5. 推送前注意

- `src/app/api/chat/route.ts` 和 `src/lib/aiChain.ts` 有**历史明文 API Key**（不是本轮引入）。公开推送前建议改成只读环境变量。
- `.env.local` 含真实密钥，已 gitignore，不要提交。
- 不要自行 push；commit 后告诉站主即可。
