'use client';

import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bot, Code2, Clapperboard, Palette, Music,
  X, ExternalLink, Trophy, Search, type LucideIcon,
} from 'lucide-react';

type Region = '国内' | '海外';

interface RankedModel {
  name: string;
  vendor: string;
  region: Region;
  url: string;
  note: string;
}

interface ModelBoard {
  key: string;
  label: string;
  icon: LucideIcon;
  /** 同一类型内按实力从高到低排列（数组顺序即排名） */
  models: RankedModel[];
}

/**
 * 分类型模型榜单 —— 数据整理于 2026 年 11 月，
 * 参考 Artificial Analysis 智能指数（11-17）、SuperCLUE 11 月通用榜、LMArena（11-11）等公开评测。
 * 注意：只在**同一类型内**排名，不同类型（如视频 vs 对话）不可横向比较。
 */
const BOARDS: ModelBoard[] = [
  {
    key: 'chat', label: '对话 / 通用大模型', icon: Bot,
    models: [
      { name: 'Claude Fable 5.2', vendor: 'Anthropic', region: '海外', url: 'https://claude.ai', note: 'AA 智能指数登顶（65 分），Vals Index 71.3 第一，长文写作最强' },
      { name: 'Gemini 4 Carbon', vendor: 'Google', region: '海外', url: 'https://gemini.google.com', note: 'AA 60 分、LMArena 1526 双料前列，综合均衡、性价比高' },
      { name: 'Claude Opus 5.5', vendor: 'Anthropic', region: '海外', url: 'https://claude.ai', note: 'AA 59 分，编程/长程任务顶级，编程榜第一' },
      { name: 'GPT-6 Astra', vendor: 'OpenAI', region: '海外', url: 'https://chatgpt.com', note: 'AA 57 分，数理推理最强（SuperCLUE 76.32）' },
      { name: 'GPT-6.1 Sol', vendor: 'OpenAI', region: '海外', url: 'https://chatgpt.com', note: 'AA 55 分，SuperCLUE 71.76 全球第二，成本约头部 1/4' },
      { name: 'Claude Sonnet 5.5', vendor: 'Anthropic', region: '海外', url: 'https://claude.ai', note: 'AA 55 分、Vals 70.85，办公/知识工作效率高' },
      { name: 'Gemini 4 Argon', vendor: 'Google', region: '海外', url: 'https://gemini.google.com', note: 'SuperCLUE 73.62 全球第一（长上下文 95.63），百万 token' },
      { name: 'Gemini 4 Hydrogen', vendor: 'Google', region: '海外', url: 'https://gemini.google.com', note: 'AA 54 分， Gemini 4 系列高性价比档，LMArena 表现稳定' },
      { name: 'Qwen4-Max', vendor: '阿里', region: '国内', url: 'https://tongyi.aliyun.com', note: 'SuperCLUE 61.61 国内第一梯队，生态齐全' },
      { name: 'Kimi K3.1 Pro', vendor: '月之暗面', region: '国内', url: 'https://kimi.moonshot.cn', note: 'SuperCLUE 61.46 国内开源第一，超长上下文/低幻觉强' },
      { name: 'Hy4', vendor: '腾讯', region: '国内', url: 'https://chat.tencent.com', note: 'SuperCLUE 61.01，即将开源，中文综合表现亮眼' },
      { name: 'DeepSeek V4.1 Flash', vendor: '深度求索', region: '国内', url: 'https://chat.deepseek.com', note: 'OpenRouter 调用量第一，SuperCLUE 58.95，性价比极高' },
      { name: 'GLM-5.3', vendor: '智谱 AI', region: '国内', url: 'https://chatglm.cn', note: 'SuperCLUE 50.66，开源均衡、可私有化部署' },
      { name: 'Grok 4.7', vendor: 'xAI', region: '海外', url: 'https://grok.com', note: '实时联网强、风格直接，风格化对话有特色' },
      { name: 'Gemini 3.8 Flash', vendor: 'Google', region: '海外', url: 'https://gemini.google.com', note: 'LMArena 1497，轻量快速、价格低，适合高频简单任务' },
      { name: '豆包 Seed 2.1 Pro', vendor: '字节跳动', region: '国内', url: 'https://www.doubao.com', note: 'SuperCLUE 42.06，全场景本土化、免费好用' },
    ],
  },
  {
    key: 'code', label: '编程 / 代码', icon: Code2,
    models: [
      { name: 'Claude Opus 5.5', vendor: 'Anthropic', region: '海外', url: 'https://claude.ai', note: '编程唯一真神，Agent / 长程任务领跑，AA 59 分' },
      { name: 'Claude Fable 5.2', vendor: 'Anthropic', region: '海外', url: 'https://claude.ai', note: 'AA 智能指数第一（65 分），复杂工程与重构能力强' },
      { name: 'GPT-6 Astra', vendor: 'OpenAI', region: '海外', url: 'https://chatgpt.com', note: '硬核理科推理最强，工程 Agent 表现突出' },
      { name: 'Gemini 4 Carbon', vendor: 'Google', region: '海外', url: 'https://gemini.google.com', note: '百万上下文，代码库级分析优势，LMArena 1526 第一' },
      { name: 'Gemini 4 Argon', vendor: 'Google', region: '海外', url: 'https://gemini.google.com', note: 'SuperCLUE 智能体编程 65.38，长上下文 95.63，代码库分析强' },
      { name: 'GPT-6.1 Sol', vendor: 'OpenAI', region: '海外', url: 'https://chatgpt.com', note: '编程接近头部、成本约 1/4，性价比之选' },
      { name: 'Gemini 4 Hydrogen', vendor: 'Google', region: '海外', url: 'https://gemini.google.com', note: 'AA 54 分，编程均衡、响应快，适合日常开发' },
      { name: 'Kimi K3.1 Pro', vendor: '月之暗面', region: '国内', url: 'https://kimi.moonshot.cn', note: '最强开源底座，SuperCLUE 编程/长上下文强' },
      { name: 'Claude Sonnet 5.5', vendor: 'Anthropic', region: '海外', url: 'https://claude.ai', note: '日常编码高效，响应快、成本适中' },
      { name: 'DeepSeek V4.1 Flash', vendor: '深度求索', region: '国内', url: 'https://chat.deepseek.com', note: '极致性价比，国内开发者常用' },
      { name: 'GLM-5.3', vendor: '智谱 AI', region: '国内', url: 'https://chatglm.cn', note: '开源编程档，可私有化部署' },
      { name: 'Qwen3.8 Max', vendor: '阿里', region: '国内', url: 'https://tongyi.aliyun.com', note: '国产全能，生态齐全、部署方案丰富' },
    ],
  },
  {
    key: 'video', label: '视频生成', icon: Clapperboard,
    models: [
      { name: 'Gemini Omni 1.2 Flash', vendor: 'Google', region: '海外', url: 'https://gemini.google.com', note: '11-5 发布即登顶 Arena 文生/图生视频双榜，3-15 秒带原生音频' },
      { name: 'Wan 3.0', vendor: '阿里', region: '国内', url: 'https://tongyi.aliyun.com/wanxiang', note: 'AA 文生视频第一（1175）、Arena 视频编辑第一，有开源版可本地跑' },
      { name: 'MiniMax H3', vendor: 'MiniMax 海螺', region: '国内', url: 'https://hailuoai.com', note: '开源权重首选，2K 画质带立体声音频，商用级可控' },
      { name: 'Dreamina Seedance 2.5', vendor: '字节跳动', region: '国内', url: 'https://jimeng.jianying.com', note: 'AA 图生视频第一（1161），原生单段 30 秒连贯视频' },
      { name: 'Kling 4.0 Omni', vendor: '快手', region: '国内', url: 'https://klingai.kuaishou.com', note: '参考视频控制强，电影级质感、中文创作者首选' },
      { name: 'Veo 3.1', vendor: 'Google', region: '海外', url: 'https://deepmind.google/models/veo', note: '音画同出，1080p 输出，仍在 Gemini / Vertex AI 内可用' },
      { name: 'Vidu', vendor: '生数科技', region: '国内', url: 'https://www.vidu.cn', note: '角色一致性 / 参考生成强' },
      { name: '混元视频', vendor: '腾讯', region: '国内', url: 'https://video.hunyuan.tencent.com', note: '腾讯开源视频模型，可本地部署' },
      { name: 'PixVerse', vendor: '爱诗科技', region: '国内', url: 'https://pixverse.ai', note: '轻量快速出片，短视频批量素材' },
      { name: 'Runway Gen-4', vendor: 'Runway', region: '海外', url: 'https://runwayml.com', note: '生成 + 编辑一体化创意工作站' },
      { name: 'Luma Dream Machine', vendor: 'Luma AI', region: '海外', url: 'https://lumalabs.ai/dream-machine', note: '高质量、支持图生视频与运镜' },
      { name: '剪映 CapCut', vendor: '字节跳动', region: '国内', url: 'https://www.capcut.cn', note: '无限画布剪辑 + 内嵌 Seedance 生成' },
    ],
  },
  {
    key: 'image', label: '图像生成', icon: Palette,
    models: [
      { name: 'GPT Image 2.6 Sunburst', vendor: 'OpenAI', region: '海外', url: 'https://chatgpt.com', note: '11-4 发布即登顶 AA 文生图/编辑双榜，支持 GIF 输出' },
      { name: 'GPT Image 2.5', vendor: 'OpenAI', region: '海外', url: 'https://chatgpt.com', note: 'Arena 双榜第一，表情/透视/构图自然，文字渲染强' },
      { name: 'Nano Banana 2.1', vendor: 'Google', region: '海外', url: 'https://gemini.google.com', note: '角色一致性与控制力顶级，AA 双榜稳压 MAI-Image' },
      { name: 'Midjourney V8.2', vendor: 'Midjourney', region: '海外', url: 'https://www.midjourney.com', note: '顶级审美出图，视觉方向最强，编辑能力已补齐' },
      { name: 'Qwen Image 2.1', vendor: '阿里', region: '国内', url: 'https://tongyi.aliyun.com', note: '开源生图/修图强，中文文字渲染好，可本地部署' },
      { name: 'Seedream 5.0', vendor: '字节跳动', region: '国内', url: 'https://jimeng.jianying.com', note: '中文海报与局部修改强，适合作为视频起始帧' },
      { name: 'Grok Imagine 2.0', vendor: 'xAI', region: '海外', url: 'https://grok.com', note: 'Arena 文生图前列，生成速度快' },
      { name: 'MAI-Image 2.6', vendor: 'Microsoft', region: '海外', url: 'https://www.bing.com/images/create', note: '微软图像模型，Arena 文生图前列' },
      { name: 'FLUX 2', vendor: 'Black Forest Labs', region: '海外', url: 'https://blackforestlabs.ai', note: '开源可控，社区生态庞大' },
      { name: 'Ideogram 4.0', vendor: 'Ideogram', region: '海外', url: 'https://ideogram.ai', note: '画面内文字排版准，海报场景强' },
      { name: 'Recraft', vendor: 'Recraft', region: '海外', url: 'https://www.recraft.ai', note: '矢量 / 品牌设计强，可出 SVG' },
      { name: 'Adobe Firefly', vendor: 'Adobe', region: '海外', url: 'https://firefly.adobe.com', note: '商用版权合规，正式工作流首选' },
      { name: 'Stable Diffusion 3.5', vendor: 'Stability AI', region: '海外', url: 'https://stability.ai', note: '本地部署自由度最高，隐私可控' },
    ],
  },
  {
    key: 'audio', label: '音频 / 音乐', icon: Music,
    models: [
      { name: 'Eleven v4', vendor: 'ElevenLabs', region: '海外', url: 'https://elevenlabs.io', note: '真人级 TTS 天花板，语音克隆 / 合成顶流' },
      { name: 'Suno V6', vendor: 'Suno', region: '海外', url: 'https://suno.com', note: 'AI 音乐生成顶流，整曲质量与风格最全' },
      { name: 'Qwen-Audio-3.1-TTS-Plus', vendor: '阿里', region: '国内', url: 'https://tongyi.aliyun.com', note: '中文配音天花板，音色自然、情感丰富' },
      { name: 'Udio', vendor: 'Udio', region: '海外', url: 'https://www.udio.com', note: '音乐细节还原高，风格丰富' },
      { name: 'MiniMax Audio', vendor: 'MiniMax 海螺', region: '国内', url: 'https://hailuoai.com/audio', note: '中文语音合成 / 克隆强，音色自然' },
      { name: 'Fish Audio Drama 3', vendor: 'Fish Audio', region: '海外', url: 'https://fish.audio', note: '开源配音强，TTS 情感表现好' },
      { name: '海绵音乐', vendor: '字节跳动', region: '国内', url: 'https://www.haimian.com', note: '中文歌生成体验好、免费' },
      { name: '网易天音', vendor: '网易', region: '国内', url: 'https://tianyin.163.com', note: '本土化音乐创作，操作简单' },
      { name: 'Fun-Realtime-ASR', vendor: '字节跳动', region: '国内', url: 'https://www.volcengine.com/product/voice-tech', note: '实时语音识别，企业级稳定' },
    ],
  },
];

const RANK_STYLE: string[] = [];

interface AIToolsProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function AITools({ isOpen, onClose }: AIToolsProps) {
  const [activeKey, setActiveKey] = useState(BOARDS[0].key);
  const [query, setQuery] = useState('');

  const board = BOARDS.find((b) => b.key === activeKey) ?? BOARDS[0];

  const models = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return board.models;
    return board.models.filter(
      (m) => m.name.toLowerCase().includes(q) || m.vendor.toLowerCase().includes(q) || m.note.toLowerCase().includes(q)
    );
  }, [board, query]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />

      <div className="relative flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-white/10 bg-slate-900/85 shadow-[0_0_80px_-20px_rgba(56,189,248,0.5)] backdrop-blur-2xl">
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/60 to-transparent" />
        {/* 标题栏 */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 p-5">
          <div>
            <h3 className="flex items-center gap-2.5 text-xl font-bold">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-lg shadow-amber-500/30">
                <Trophy size={18} />
              </span>
              <span className="bg-gradient-to-r from-white to-white/60 bg-clip-text text-transparent">AI 模型榜单</span>
            </h3>
            <p className="mt-1 text-xs text-white/50">
              分类型排名，不同类型不互相比较 · 数据整理于 2026 年 11 月
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-white/60 transition hover:bg-white/10 hover:text-white"
            aria-label="关闭"
          >
            <X size={20} />
          </button>
        </div>

        {/* 类型切换 + 搜索 */}
        <div className="flex flex-wrap items-center gap-2 border-b border-white/10 p-4">
          {BOARDS.map((b) => (
            <button
              key={b.key}
              onClick={() => setActiveKey(b.key)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-all ${
                activeKey === b.key
                  ? 'bg-white/10 text-white ring-1 ring-inset ring-white/15'
                  : 'text-white/50 hover:bg-white/[0.06] hover:text-white/80'
              }`}
            >
              <b.icon size={14} /> {b.label}
            </button>
          ))}
          <div className="relative ml-auto min-w-[150px] flex-1 sm:max-w-[220px]">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="在本榜内搜索…"
              className="w-full rounded-full border border-white/10 bg-white/[0.04] py-1.5 pl-8 pr-3 text-xs text-white placeholder-white/40 outline-none focus:border-sky-400/50"
            />
          </div>
        </div>

        {/* 榜单列表 */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6">
          <p className="py-3 text-xs text-white/40">
            {board.label} · 共 {board.models.length} 款 · 按综合实力排名（仅本类型内比较）
          </p>
          {models.map((m) => {
            const rank = board.models.indexOf(m) + 1;
            const tier = rank <= 2 ? 'T0' : rank <= 5 ? 'T1' : 'T2';
            const rankColor =
              rank === 1
                ? 'text-amber-300 [text-shadow:0_0_18px_rgba(251,191,36,0.55)]'
                : rank === 2
                ? 'text-slate-200 [text-shadow:0_0_14px_rgba(226,232,240,0.4)]'
                : rank === 3
                ? 'text-orange-400 [text-shadow:0_0_14px_rgba(251,146,60,0.4)]'
                : 'text-white/15';
            const tierStyle =
              tier === 'T0'
                ? 'text-amber-300 bg-amber-400/10'
                : tier === 'T1'
                ? 'text-sky-300 bg-sky-400/10'
                : 'text-white/40 bg-white/[0.06]';
            const pct = Math.round(100 - ((rank - 1) / Math.max(board.models.length - 1, 1)) * 66);
            const barGrad = tier === 'T0' ? 'bg-gradient-to-r from-amber-500 to-orange-400' : tier === 'T1' ? 'bg-gradient-to-r from-sky-500 to-indigo-400' : 'bg-gradient-to-r from-slate-500 to-slate-400';
            return (
              <div
                key={m.name}
                className="group grid grid-cols-[2.9rem_1fr_auto] items-center gap-3 border-t border-white/[0.06] py-3.5 transition-colors hover:bg-white/[0.03]"
              >
                <span className={`font-mono text-2xl font-black leading-none tabular-nums ${rankColor}`}>
                  {String(rank).padStart(2, '0')}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <h4 className="text-[0.95rem] font-semibold text-white">{m.name}</h4>
                    <span className="text-[10px] text-white/40">
                      {m.region} · {m.vendor}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                    <motion.div
                      key={`${activeKey}-${m.name}`}
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1], delay: rank * 0.035 }}
                      className={`relative h-full rounded-full ${barGrad}`}
                    >
                      <span className="absolute right-0 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_8px_2px_rgba(255,255,255,0.6)]" />
                    </motion.div>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-white/55">{m.note}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2.5">
                  <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${tierStyle}`}>{tier}</span>
                  <a
                    href={m.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 text-white/45 transition-colors group-hover:border-sky-400/40 group-hover:text-sky-300"
                    aria-label={`访问 ${m.name}`}
                  >
                    <ExternalLink size={14} />
                  </a>
                </div>
              </div>
            );
          })}
          {models.length === 0 && (
            <p className="py-12 text-center text-sm text-white/40">本榜内没有匹配的模型</p>
          )}
        </div>

        {/* 数据说明 */}
        <div className="border-t border-white/10 px-5 py-3">
          <p className="text-[11px] leading-relaxed text-white/40">
            数据整理于 2026 年 11 月，参考 Artificial Analysis 智能指数（11-17）、SuperCLUE 11 月通用榜、LMArena（11-11）等公开评测；仅在同类型内排名、不同类型不可比。注：OpenAI Sora 已于 2026 年关停，未列入视频榜。
          </p>
        </div>
      </div>
    </div>
  );
}
