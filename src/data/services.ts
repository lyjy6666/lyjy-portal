/** 「尝鲜版」入口：主按钮旁边多给一个入口，带两个标签 */
export type ProEntry = {
  /** 目标地址 */
  href: string;
  /** 按钮文案 */
  label: string;
  /** 标签（如「尝鲜体验」「重大更新」） */
  tags: string[];
  /** 悬停提示 */
  hint?: string;
  /** 主按钮下的一行小字；有它时首页只留主按钮和这句话，其它版本放进「查看详情」里选 */
  note?: string;
};

export type ServiceItem = {
  id: string;
  name: string;
  icon: string;
  color: string;
  url: string;
  /** 原版地址：有 Pro 版时 url 指向 Pro，原版入口用这个 */
  oldUrl?: string;
  desc: string;
  /** 「查看详情」抽屉里的介绍段落；缺省时回退到 desc */
  details?: string[];
  /** 主入口旁边额外展示的尝鲜版入口 */
  pro?: ProEntry;
  /** 「查看详情」里和主入口并排的其它版本（首页面板上只留主入口的服务才需要） */
  versions?: ProEntry[];
  /** 原版关停日期（YYYY-MM-DD）。到期后首页原版入口自动停用，仅保留 Pro 版 */
  sunset?: string;
  /** 两版并存（无 sunset）时，替代关停提示的次级说明文案 */
  oldNote?: string;
  badge?: string | string[];
  external?: boolean;
  type?: string;
  soon?: boolean;
  upgradeHref?: string;
  oldLabel?: string;
  shortName?: string;
  unavailable?: string;
  /** 节点告警：在图标右上角显示红色感叹号角标，内容作为悬停提示 */
  alert?: string;
  categoryId?: string;
  categoryName?: string;
  categoryColor?: string;
};

export type ServiceCategory = {
  id: string;
  name: string;
  icon: string;
  color: string;
  services: ServiceItem[];
};

export const serviceCategories: ServiceCategory[] = [
  { id: 'core', name: '核心入口', icon: 'fa-compass', color: 'blue', services: [
    {
      id: 'home', name: '主页', icon: 'fa-house-signal', color: 'blue', url: '/home',
      desc: '自我介绍、每日名言、天气提醒、MBTI测评与功能入口',
      details: [
        '这是本站最早的网站，一开始只是看到类似的界面，挺喜欢的，想让ai模仿地做一个界面，没想到意外地打开了新世界大门，建立了lyjy系统。',
        '主页是导航系统的日常起点：自我介绍，每日一句名言、天气提醒、MBTI测评，热搜内容，AI工具与常用功能入口都集中在同一页，以及两个菜单和20多次迭代',
        '页面上的功能按钮使用液态玻璃效果，会真实折射背后的画面；番茄钟、随机决策、留言板、今日热榜等小工具也能从这里进入。',
      ],
      badge: '近期更新',
    },
    {
      id: 'search',
      name: '搜索页',
      icon: 'fa-magnifying-glass-chart',
      color: 'purple',
      url: '/search/pro',
      oldUrl: '/search',
      desc: '聚合 23 个搜索引擎',
      details: [
        '搜索页 Pro 版聚合 23 个搜索引擎，顶部可随时切换，也可以直接输入网址跳转。',
        '相比原版重做了界面与搜索逻辑，修复了搜索失效的问题，并支持本地壁纸与图标自定义。',
      ],
      sunset: '2026-11-01',
      pro: {
        href: '/search/pro',
        label: 'Pro 版',
        tags: [],
        hint: '搜索页 Pro 版：全新界面、修复搜索失效、本地壁纸与图标',
      },
    },
  ] },
  { id: 'tools', name: '效率工具', icon: 'fa-screwdriver-wrench', color: 'cyan', services: [
    {
      id: 'toolbox',
      name: '格式转换工具箱',
      icon: 'fa-screwdriver-wrench',
      color: 'cyan',
      url: '/toolbox/pro',
      oldUrl: '/toolbox',
      desc: '多种格式高效转换',
      details: [
        '格式转换工具箱 Pro 版覆盖图片、文档、文本数据、代码、音视频、压缩包等格式互转，还带水印与开发小工具。',
        '全部处理都在浏览器本地完成，文件不会上传服务器；共 9 个工具，打开即用。',
      ],
      sunset: '2026-10-25',
      pro: {
        href: '/toolbox/pro',
        label: 'Pro 版',
        tags: [],
        hint: '完全重写的新版：9 个工具、修复全部已知问题',
      },
    },
    {
      id: 'homework', name: '作业管理系统', icon: 'fa-graduation-cap', color: 'green',
      // 圆环上点图标走的就是这个地址：主入口是 Pro glass版，和面板上的主按钮一致
      url: '/homework/pro/glass',
      oldUrl: '/homework',
      desc: '语音输入、智能排期、AI 批改',
      details: [
        '作业管理系统 Pro 版支持语音输入、拍照记作业、按年级与薄弱项估算用时，并提供 AI 批改与整页智能排期。',
        '新增看板与统计、多套换肤和离线使用能力；与原版并存、数据互通，可以放心迁移。',
        'Pro glass版是同一套功能换上澄澈玻璃外观，单独一页；三个版本用的是同一份作业和设置。',
      ],
      badge: ['Pro 上线'],
      pro: {
        href: '/homework/pro/glass',
        label: 'Pro glass版',
        tags: [],
        hint: '作业管理系统 Pro glass版：澄澈玻璃外观，作业和设置与 Pro 版互通',
        note: '若要选择其他版本，请点击查看详情。',
      },
      // 首页面板上只留 Pro glass版，另外两个版本在「查看详情」里选
      versions: [
        { href: '/homework/pro', label: 'Pro 版', tags: [], hint: '手账纸感 / 黑白科技 / 明快俏皮，三套皮肤随时切换' },
        { href: '/homework', label: '进入原版', tags: [], hint: '最早的版本，功能都在' },
      ],
      // 刻意不设 sunset：V7.0 预告承诺「新旧两版并存，请放心使用」
      oldNote: 'Glass 版、Pro 版、原版并存 · 数据互通',
    },
    { id: 'gd-english-speaking', name: '广东高考英语听说模拟平台', shortName: '英语听说模拟', icon: 'fa-graduation-cap', color: 'cyan', url: '#', desc: '在线模拟练习与口语打分，邀请码内测中', badge: '邀请码内测', soon: true, unavailable: '邀请码内测中，暂未全面开放',
      details: [
        '面向广东高考英语听说的模拟练习平台：直接在网页里练听说题，完成后会给出口语打分，方便对照改进。',
        '目前凭邀请码内测，尚未全面开放；先登录，再在「查看详情」里点「输入邀请码」核验，每个邀请码仅限使用一次。正式上线后仅 VIP 用户可用，具体时间以站内更新预告为准。',
      ] },
    { id: 'pomodoro', name: '番茄钟·自习室', icon: 'fa-book-open-reader', color: 'orange', url: '/pomodoro', desc: '全新重构：专注计时、今日计划、白噪音与记录', badge: 'V2.0',
      details: [
        '番茄钟·自习室把专注计时、今日计划、白噪音与专注记录放在同一个页面。',
        'V2.0 全新重构，适合自习、写作业或任何需要计时专注的场景。',
      ] },
    { id: 'tts', name: '语音朗读', icon: 'fa-microphone-lines', color: 'pink', url: '/tts', desc: 'TTS 语音合成',
      details: [
        '语音朗读（TTS）基于 Edge 神经语音，提供 14 种音色，按普通话、粤语与台湾口音分组。',
        '支持语速调节、背景音乐上传与独立音量控制，还能查看生成历史并用内置音频编辑器继续处理。',
      ] },
    { id: 'github-picks', name: 'GitHub Picks', icon: 'fa-star', color: 'blue', url: '/github-picks/index.html', desc: '站主亲手挑选的开源项目精选', badge: '新增',
      details: [
        'GitHub Picks 是站主亲手挑选的开源项目精选，按主题整理值得关注、值得 Star 的项目。',
        '页面是零依赖、零构建的单文件静态站点，打开速度快，适合随手翻翻找灵感。',
      ] },
  ] },
  { id: 'entertainment', name: '娱乐休闲', icon: 'fa-play', color: 'red', services: [
    { id: 'movie', name: '免费影视资源', icon: 'fa-clapperboard', color: 'red', url: '/movie', desc: '免费在线观影，多线路播放', badge: 'Beta',
      details: [
        '免费影视资源页聚合多条公开采集线路，可搜索电影与电视剧，并按评分、年份或名称排序。',
        '选中影片后可直接在页面内切换线路播放，片源与速度以各线路实际状态为准。',
      ] },
    { id: 'music', name: '免费音乐', icon: 'fa-music', color: 'pink', url: '/music', desc: '五个平台一起搜歌，自动换源播放', badge: 'Beta',
      details: [
        '免费音乐页把酷我、咪咕、网易、QQ、酷狗五个平台的搜索结果合在一起，同一首歌只显示一条。',
        '哪个平台能放就从哪个平台放，歌词跟着进度滚动；收藏和歌单先保存在当前浏览器里。',
      ] },
    { id: 'radio', name: '城市深夜电台 · 声音星系', shortName: '深夜电台', icon: 'fa-tower-cell', color: 'indigo', url: '#', desc: '城市深夜电台 · 声音星系，正在筹备中', badge: '施工中', soon: true,
      details: ['城市深夜电台 · 声音星系仍在筹备中，开放后会在这里提供可直接收听的入口。'] },
    { id: 'video', name: '视频播放器', icon: 'fa-photo-film', color: 'orange', url: '#', desc: '该项目已下架', badge: '已下架', soon: true, unavailable: '视频播放器已下架',
      details: ['视频播放器项目已下架，此入口仅作记录保留，不再提供访问。'] },
  ] },
  { id: 'fun', name: '趣味应用', icon: 'fa-gamepad', color: 'yellow', services: [
    { id: 'doudizhu', name: '斗地主', icon: 'fa-clone', color: 'red', url: 'https://doudizhu-play.netlify.app', desc: '在线斗地主游戏，经典扑克玩法', external: true,
      details: ['经典三人斗地主，打开网页即可开局，无需安装或注册。'] },
    { id: 'fruit', name: '水果游戏', icon: 'fa-apple-whole', color: 'orange', url: 'https://lyjyfruitgame.netlify.app', desc: '休闲益智类网页小游戏', external: true,
      details: ['水果主题的休闲益智小游戏，规则简单，适合碎片时间放松。'] },
    { id: 'monopoly', name: '大富翁计分器', icon: 'fa-dice', color: 'yellow', url: 'https://lyjymonopoly.netlify.app', desc: '桌游大富翁的多人计分工具', external: true,
      details: ['用于线下大富翁桌游的多人计分工具，随时查看每位玩家的资产变化。'] },
    { id: 'grandma', name: '老人训练题', icon: 'fa-brain', color: 'pink', url: 'https://grandma-lyjy.netlify.app', desc: '为老人设计的认知训练题库', external: true,
      details: ['为长辈设计的认知训练题库，提供日常动脑练习，题量随题库更新。'] },
    { id: 'vertical-control', name: '垂直管制（电梯调度模拟器）', shortName: '垂直管制', icon: 'fa-gamepad', color: 'yellow', url: '/games/vertical-control/index.html', desc: '手动派梯闯关 + 沙盒算法跑分，打开即玩', badge: '在线玩',
      details: [
        '垂直管制是一款电梯调度模拟器：既要手动派梯闯关，也能在沙盒模式里跑算法、比调度分数。',
        '打开网页即玩，无需安装。',
      ] },
  ] },
  { id: 'download', name: '产品下载', icon: 'fa-download', color: 'purple', services: [
    { id: 'qianglilock', name: '强力锁', icon: 'fa-shield-halved', color: 'blue', url: '/product/qianglilock', desc: '锁定电脑，更加专注，保护安全', badge: '新增',
      details: [
        '强力锁是一款轻量的 Windows 屏幕锁定工具：选好时长、确认风险提示并经过 60 秒倒计时后，桌面会被全屏接管。',
        '锁屏覆盖所有显示器，并拦截任务切换与系统热键，期间任务管理器也会被临时禁用；只保留 3 次、每次 20 秒的应急操作机会，时间到自动解锁并恢复亮度。',
      ] },
    { id: 'toolbox-desktop', name: '格式转换工具箱（桌面版）', shortName: '格式转换桌面版', icon: 'fa-box-open', color: 'cyan', url: '#', desc: '该项目已下线', badge: '已下线', soon: true, unavailable: '此项目已下线',
      details: ['格式转换工具箱桌面版项目已下线，新版本请使用网页版 Pro。'] },
    { id: 'windows-toolbox', name: 'Windows Toolbox（应用程序版）', shortName: 'Windows Toolbox', icon: 'fa-cubes-stacked', color: 'indigo', url: '/product/windows-toolbox', desc: '原生桌面工具合集，需安装 .NET 8 桌面运行时', badge: 'ZIP 包', alert: '旧版本存在严重安全漏洞，请更新至最新版本 v1.1.21',
      details: [
        '调校工具箱（Windows Toolbox）把散落在注册表、服务、组策略里的常见调整收进一个窗口，共 10 个板块。',
        '每次修改前自动记录系统原始状态，可单项还原或全局一键还原，并保留操作日志；需要 .NET 8 桌面运行时，部分功能需管理员权限。',
      ] },
    { id: 'windows-tool-web', name: 'Windows 工具（网页版）', shortName: 'Windows 工具网页版', icon: 'fa-window-restore', color: 'green', url: '/product/windows-tool-web', desc: '单文件绿色版，内置本地服务器', badge: '单文件',
      details: [
        'Windows 工具网页版与应用程序版是同一套调校能力的另一种封装：单文件 EXE 双击后在本机启动服务，浏览器自动打开界面。',
        '内置 12 个模块、144 项功能，每项都自带还原命令并标注风险等级，高危操作执行前会二次确认。',
      ] },
    { id: 'campus-assistant', name: '校园助手', shortName: '校园助手', icon: 'fa-graduation-cap', color: 'green', url: '/product/campus-assistant', desc: '一体机课堂叫人朗读工具', badge: '桌面应用',
      details: [
        '校园助手是给老师用的课堂叫号与朗读工具，专为触摸屏一体机设计。',
        '把花名册粘进去即可点名叫人，也能按职务叫人、念通知、做提醒；内置离线朗读，可选在线朗读，还能接入大模型从通知里自动识别姓名。',
      ] },
    { id: 'papermark', name: '试卷批注助手', shortName: '试卷批注', icon: 'fa-file-pen', color: 'orange', url: '/product/papermark', desc: '试卷手写批注，重开还原', badge: '桌面应用',
      details: [
        '试卷批注助手（PaperMark）面向老师：打开 .doc / .docx / .pdf 试卷后，可用鼠标、手指或触控笔直接在屏幕上批注。',
        '原试卷文件不会被改动，批注单独保存在旁边的 .annot.json 里，随文件一起走，下次打开原样还原。',
      ] },
    { id: 'auto-checkin', name: '自动签到助手', shortName: '自动签到', icon: 'fa-clock', color: 'cyan', url: '/product/auto-checkin', desc: '定时自动点签到，跑完可延迟关机', badge: '源码包',
      details: [
        '自动签到助手是一款 Windows 桌面小工具：到设定时间自动打开软件或网页，用截图模板匹配找到「签到」按钮并点击。',
        '任务、时间、模板与完成后的动作都在图形界面里配置，全部完成后可关机、睡眠或休眠，不需要写脚本。',
      ] },
    { id: 'aichat', name: 'AI 聊天', shortName: 'AI 聊天', icon: 'fa-comments', color: 'purple', url: '/product/aichat', desc: '多模型配置的跨平台 AI 聊天工具', badge: 'Win / Android',
      details: [
        'AI 聊天是基于 Flutter 的跨平台客户端，兼容任何 OpenAI 兼容接口，如 OpenAI、DeepSeek、Kimi、通义、Ollama 与各类中转站。',
        '可保存多套接口配置并随时切换模型，支持流式输出、Markdown、多会话与图片生成模式，历史记录保存在本机。',
      ] },
  ] },
];

export const flattenServices = () =>
  serviceCategories.flatMap((category) =>
    category.services.map((service) => ({
      ...service,
      categoryId: category.id,
      categoryName: category.name,
      categoryColor: category.color,
    })),
  );

/** 有 Android 安装包的产品：手机版不提示「无法安装 Windows 程序」 */
export const ANDROID_CAPABLE_IDS = new Set(['aichat']);

/**
 * V7.0 正式版服务清单：所有用户默认都看到完整清单，不再有 V6.5 / 尝鲜分支。
 * 分类信息必须同时写到 categories[].services 上：之前只写在 flat 里，
 * 导致列表布局（用 categories）拿到的 service.categoryId 为空，
 * 手机版灰显判定在子按钮里失效，灰按钮仍渲染成可绕过的 <a href>。
 */
export function servicesFor() {
  const categories: ServiceCategory[] = serviceCategories.map((category) => ({
    ...category,
    services: category.services.map((service) => ({
      ...service,
      categoryId: category.id,
      categoryName: category.name,
      categoryColor: category.color,
    })),
  }));

  const flat = categories.flatMap((category) => category.services);

  return { categories, flat };
}
