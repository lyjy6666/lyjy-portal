/**
 * 音视频转换（FFmpeg.wasm）
 *
 * 修掉旧版的硬伤：
 *   - **选 WebM 必失败**：旧版用 `-c:v libx264 -c:a aac` 配 `.webm` 容器，
 *     容器与编码器不兼容，FFmpeg 直接报错。这里按容器正确映射编码器。
 *   - **音频选 MP3/AAC/OGG 实际只输出 WAV**：旧版 targetFormat 从未参与转换。
 *     这里每种格式都真的走对应编码器。
 *   - **失败不清理 MEMFS**：旧版 deleteFile 写在 try 末尾，一旦 exec 抛错就跳过，
 *     虚拟文件系统残留累积。这里用 finally 保证清理。
 *   - **实例不销毁 / 无进度**：补上 terminate() 与真实进度回调。
 */

import type { TaskContext } from './tasks';
import { CancelledError, yieldToUI } from './tasks';

/* ============================================================
   格式与编码器映射（这是修 WebM bug 的关键）
   ============================================================ */

export type VideoFormat = 'mp4' | 'webm' | 'mkv' | 'mov' | 'gif';
export type AudioFormat = 'mp3' | 'wav' | 'aac' | 'ogg' | 'flac';

export type CodecPlan = {
  /** 输出文件扩展名 */
  ext: string;
  /** 容器 mime */
  mime: string;
  /** FFmpeg 参数 */
  args: string[];
  note?: string;
};

/**
 * 按目标容器选择**兼容的**编码器组合。
 *
 * 这是旧版最容易翻车的地方：WebM 容器只接受 VP8/VP9/AV1 + Vorbis/Opus，
 * 塞 libx264 + aac 进去必然失败。
 */
export function planVideo(format: VideoFormat, crf: number, scale?: number): CodecPlan {
  const scaleArgs = scale ? ['-vf', `scale=${scale}:-2`] : [];

  switch (format) {
    case 'mp4':
      return {
        ext: 'mp4',
        mime: 'video/mp4',
        args: ['-c:v', 'libx264', '-preset', 'medium', '-crf', String(crf), '-c:a', 'aac', '-b:a', '128k', ...scaleArgs],
      };
    case 'webm':
      return {
        ext: 'webm',
        mime: 'video/webm',
        // WebM 必须用 VP9 + Opus（旧版塞 libx264+aac 必然失败）
        args: ['-c:v', 'libvpx-vp9', '-crf', String(crf), '-b:v', '0', '-c:a', 'libopus', '-b:a', '128k', ...scaleArgs],
      };
    case 'mkv':
      return {
        ext: 'mkv',
        mime: 'video/x-matroska',
        args: ['-c:v', 'libvpx-vp9', '-crf', String(crf), '-b:v', '0', '-c:a', 'libopus', ...scaleArgs],
      };
    case 'mov':
      return {
        ext: 'mov',
        mime: 'video/quicktime',
        args: ['-c:v', 'libx264', '-preset', 'medium', '-crf', String(crf), '-c:a', 'aac', ...scaleArgs],
      };
    case 'gif':
      return {
        ext: 'gif',
        mime: 'image/gif',
        // 调色板滤镜链，否则 GIF 颜色很差
        args: ['-vf', 'fps=12,scale=480:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse', '-loop', '0'],
      };
  }
}

export function planAudio(format: AudioFormat, bitrate = 192): CodecPlan {
  switch (format) {
    case 'mp3':
      return { ext: 'mp3', mime: 'audio/mpeg', args: ['-c:a', 'libmp3lame', '-b:a', `${bitrate}k`] };
    case 'wav':
      return { ext: 'wav', mime: 'audio/wav', args: ['-c:a', 'pcm_s16le'] };
    case 'aac':
      return { ext: 'm4a', mime: 'audio/mp4', args: ['-c:a', 'aac', '-b:a', `${bitrate}k`] };
    case 'ogg': {
      // Vorbis 用固定码率时，低采样率音频（如 8kHz）配 192k 会让编码器初始化失败；
      // 改为按码率换算 VBR 质量档，兼容性更好。
      const q = Math.max(0, Math.min(10, Math.round(((bitrate - 64) / 256) * 10)));
      return { ext: 'ogg', mime: 'audio/ogg', args: ['-c:a', 'libvorbis', '-q:a', String(q)] };
    }
    case 'flac':
      return { ext: 'flac', mime: 'audio/flac', args: ['-c:a', 'flac'] };
  }
}

/* ============================================================
   FFmpeg 加载
   ============================================================ */

/**
 * core 随项目一起部署在 public/ffmpeg/，不依赖 CDN。
 *
 * 官方 @ffmpeg/core@0.12.6 的构建参数里已经带了
 *   --enable-gpl --enable-libx264 --enable-libx265 --enable-libvpx
 *   --enable-libmp3lame --enable-libtheora --enable-libvorbis
 * 所以 H.264 / MP3 也用它，不需要（也不存在）另一个「GPL 核心」。
 * 之前代码里的 @ffmpeg/core-gpl 包在 npm 上并不存在，导致 MP4 / MOV / MP3
 * 全部在加载阶段 404；现在改为本地文件，顺带解决国内访问 unpkg 不稳定的问题。
 */
const CORE_BASE = '/ffmpeg';
const CORE_JS = `${CORE_BASE}/ffmpeg-core.js`;
const CORE_WASM = `${CORE_BASE}/ffmpeg-core.wasm`;

type FFmpegLike = {
  load: (opts: unknown) => Promise<void>;
  exec: (args: string[]) => Promise<number>;
  writeFile: (name: string, data: Uint8Array) => Promise<boolean>;
  readFile: (name: string) => Promise<Uint8Array | string>;
  deleteFile: (name: string) => Promise<boolean>;
  // message 用于 log 事件（探测时长）；progress 用于进度事件
  on: (event: string, cb: (data: { progress: number; message?: string }) => void) => void;
  off: (event: string, cb: (data: { progress: number; message?: string }) => void) => void;
  terminate: () => void;
  loaded: boolean;
};

let cached: FFmpegLike | null = null;
let loading: Promise<FFmpegLike> | null = null;

/** 带取消的 fetch → Blob URL（@ffmpeg/util 的 toBlobURL 不接受 signal） */
async function fetchBlobURL(url: string, mime: string, signal?: AbortSignal): Promise<string> {
  const res = await fetch(url, { signal, mode: 'cors' });
  if (!res.ok) throw new Error(`核心文件下载失败（HTTP ${res.status}）：${url}`);
  const buf = await res.arrayBuffer();
  return URL.createObjectURL(new Blob([buf], { type: mime }));
}

/**
 * 加载 FFmpeg（所有格式共用一个官方 core）。
 * 并发调用会共享同一次加载，避免同时下载两份 30MB 的 wasm。
 */
export async function loadFFmpeg(signal?: AbortSignal): Promise<FFmpegLike> {
  if (cached) return cached;
  if (loading) return loading;

  loading = (async () => {
    if (signal?.aborted) throw new CancelledError();

    const ffmpegMod = await import('@ffmpeg/ffmpeg');
    const FFmpeg = (ffmpegMod as unknown as { FFmpeg: new () => FFmpegLike }).FFmpeg;

    const ffmpeg = new FFmpeg();
    const blobUrls: string[] = [];

    try {
      if (signal?.aborted) throw new CancelledError();
      const coreURL = await fetchBlobURL(CORE_JS, 'text/javascript', signal);
      blobUrls.push(coreURL);
      const wasmURL = await fetchBlobURL(CORE_WASM, 'application/wasm', signal);
      blobUrls.push(wasmURL);

      if (signal?.aborted) throw new CancelledError();
      await ffmpeg.load({ coreURL, wasmURL });
      if (signal?.aborted) throw new CancelledError();

      cached = ffmpeg;
      return ffmpeg;
    } catch (e) {
      try {
        ffmpeg.terminate();
      } catch {
        /* 忽略 */
      }
      if (signal?.aborted || e instanceof CancelledError) throw new CancelledError();
      throw new Error(
        `FFmpeg 核心加载失败。核心文件随站点部署在 /ffmpeg/（约 31MB），` +
          `加载成功后浏览器会缓存。原始错误：${e instanceof Error ? e.message : '未知'}`
      );
    } finally {
      // 核心已经 import / 实例化完成，Blob URL 可以立即释放
      for (const u of blobUrls) URL.revokeObjectURL(u);
      loading = null;
    }
  })();

  return loading;
}

/** 主动释放（组件卸载时调用） */
export function disposeFFmpeg(): void {
  if (cached) {
    try {
      cached.terminate();
    } catch {
      /* 忽略 */
    }
    cached = null;
  }
}

/** 把 exec 包一层取消：中止时终止 worker，避免「取消」只是 UI 上的假动作 */
function abortable<T>(promise: Promise<T>, signal: AbortSignal, onAbort: () => void): Promise<T> {
  if (signal.aborted) {
    onAbort();
    return Promise.reject(new CancelledError());
  }
  return new Promise<T>((resolve, reject) => {
    const handleAbort = () => {
      onAbort();
      reject(new CancelledError());
    };
    signal.addEventListener('abort', handleAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', handleAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener('abort', handleAbort);
        reject(error);
      }
    );
  });
}

/* ============================================================
   转换
   ============================================================ */

export type MediaConvertResult = { blob: Blob; filename: string; ext: string };

/** 通用转换：按 args 跑一次 ffmpeg */
export async function convertMedia(
  file: File,
  plan: CodecPlan,
  ctx: TaskContext,
  /** 额外的输入侧参数（如 -ss / -t 裁剪） */
  extraArgs: string[] = []
): Promise<MediaConvertResult> {
  const ffmpeg = await loadFFmpeg(ctx.signal);

  const inExt = file.name.split('.').pop()?.toLowerCase() || 'bin';
  const inputName = `input.${inExt}`;
  const outputName = `output.${plan.ext}`;

  const onProgress = (e: { progress: number }) => {
    // FFmpeg 的 progress 是 0~1，偶尔会给负值或超过 1
    const p = Math.max(0, Math.min(1, e.progress));
    ctx.progress(0.2 + p * 0.7, `转码中… ${Math.round(p * 100)}%`);
  };

  // 取消时直接终止 worker：否则 UI 显示「已取消」，转码其实还在后台跑
  const stop = () => disposeFFmpeg();
  ctx.signal.addEventListener('abort', stop, { once: true });

  ctx.progress(0.1, '写入文件…');

  try {
    await ffmpeg.writeFile(inputName, new Uint8Array(await file.arrayBuffer()));
    ctx.throwIfCancelled();

    ffmpeg.on('progress', onProgress);
    ctx.progress(0.2, '开始转码…');

    const code = await abortable(
      ffmpeg.exec([...extraArgs, '-i', inputName, ...plan.args, outputName]),
      ctx.signal,
      stop
    );
    if (code !== 0) {
      throw new Error(`转码失败（FFmpeg 退出码 ${code}）。可能是源文件格式不支持或参数与容器不匹配。`);
    }

    ctx.throwIfCancelled();
    ctx.progress(0.92, '读取结果…');

    const data = await ffmpeg.readFile(outputName);
    if (typeof data === 'string') throw new Error('转码输出异常');
    // 必须复制一份：MEMFS 的 buffer 在清理后就失效了
    const blob = new Blob([new Uint8Array(data)], { type: plan.mime });

    if (blob.size === 0) throw new Error('转码输出为空，请检查源文件是否完整');

    const base = file.name.replace(/\.[^.]+$/, '') || 'output';
    ctx.progress(1, '完成');

    return { blob, filename: `${base}.${plan.ext}`, ext: plan.ext };
  } finally {
    ctx.signal.removeEventListener('abort', stop);
    ffmpeg.off('progress', onProgress);
    // 关键：不管成功失败都清理，旧版写在 try 末尾导致异常时残留
    await ffmpeg.deleteFile(inputName).catch(() => {});
    await ffmpeg.deleteFile(outputName).catch(() => {});
  }
}

/** 从视频提取音频 */
export async function extractAudio(
  file: File,
  format: AudioFormat,
  bitrate: number,
  ctx: TaskContext
): Promise<MediaConvertResult> {
  const plan = planAudio(format, bitrate);
  return convertMedia(file, plan, ctx, ['-vn']);
}

/** 抽帧（截取某一时刻的静图） */
export async function extractFrame(
  file: File,
  timeSec: number,
  ctx: TaskContext
): Promise<MediaConvertResult> {
  const plan: CodecPlan = {
    ext: 'png',
    mime: 'image/png',
    args: ['-frames:v', '1'],
  };
  return convertMedia(file, plan, ctx, ['-ss', String(Math.max(0, timeSec))]);
}

/* ============================================================
   音频剪辑 / 拼接
   ============================================================ */

function baseName(name: string): string {
  return name.replace(/\.[^.]+$/, '') || 'audio';
}

/** 跑一次 ffmpeg 并读回结果；所有 MEMFS 文件的清理由调用方在 finally 里负责 */
async function executeToBlob(
  ffmpeg: FFmpegLike,
  args: string[],
  outputName: string,
  mime: string,
  ctx: TaskContext
): Promise<Blob> {
  const onProgress = (e: { progress: number }) => {
    const p = Math.max(0, Math.min(1, e.progress || 0));
    ctx.progress(0.35 + p * 0.55, `处理中… ${Math.round(p * 100)}%`);
  };

  ffmpeg.on('progress', onProgress);
  ctx.progress(0.3, '开始处理…');
  const stop = () => disposeFFmpeg();
  ctx.signal.addEventListener('abort', stop, { once: true });

  // 失败时把 FFmpeg 的最后几行日志带出来，用户才知道是编码器、容器还是源文件的问题
  const logs: string[] = [];
  const onLog = (e: { progress: number; message?: string }) => {
    if (!e.message) return;
    logs.push(e.message);
    if (logs.length > 12) logs.shift();
  };
  ffmpeg.on('log', onLog);

  try {
    const code = await abortable(ffmpeg.exec(args), ctx.signal, stop);
    if (code !== 0) {
      const detail = logs.length ? `\n${logs.slice(-6).join('\n')}` : '';
      throw new Error(`FFmpeg 处理失败（退出码 ${code}）。可能是源文件格式不支持或参数不匹配。${detail}`);
    }
    ctx.throwIfCancelled();
    ctx.progress(0.92, '读取结果…');

    const data = await ffmpeg.readFile(outputName);
    if (typeof data === 'string') throw new Error('处理输出异常');
    // 必须复制，MEMFS 的 buffer 在 deleteFile 后失效
    const blob = new Blob([new Uint8Array(data)], { type: mime });
    if (blob.size === 0) throw new Error('处理输出为空，请检查源文件是否完整');
    ctx.progress(1, '完成');
    return blob;
  } finally {
    ctx.signal.removeEventListener('abort', stop);
    ffmpeg.off('progress', onProgress);
    ffmpeg.off('log', onLog);
  }
}

/**
 * 探测源音频总时长（秒）。
 * ffmpeg 只带 -i 时会打印 Duration 并以非零码退出，这里只取日志、不关心退出码。
 */
async function probeDuration(
  ffmpeg: FFmpegLike,
  inputName: string,
  ctx: TaskContext
): Promise<number | null> {
  const logs: string[] = [];
  const onLog = (e: { progress: number; message?: string }) => {
    if (e.message) logs.push(e.message);
  };
  ffmpeg.on('log', onLog);
  try {
    await ffmpeg.exec(['-i', inputName]);
  } catch {
    /* 没有输出文件时 ffmpeg 通常返回非零，忽略 */
  } finally {
    ffmpeg.off('log', onLog);
  }
  ctx.throwIfCancelled();

  const m = logs.join('\n').match(/Duration:\s*(\d{1,2}):(\d{2}):(\d{2}(?:\.\d+)?)/);
  if (!m) return null;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

export type EditAudioOptions = {
  /** 开始秒数 */
  startSec: number;
  /** 不填 / 0 表示处理到结尾 */
  durationSec?: number;
  fadeInSec: number;
  fadeOutSec: number;
  format: AudioFormat;
  bitrate: number;
};

/** 裁剪 + 淡入淡出。所有 MEMFS 文件都在 finally 里清理。 */
export async function editAudio(
  file: File,
  opts: EditAudioOptions,
  ctx: TaskContext
): Promise<MediaConvertResult> {
  const plan = planAudio(opts.format, opts.bitrate);
  const ffmpeg = await loadFFmpeg(ctx.signal);

  const inExt = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || 'bin';
  const inputName = `edit_in.${inExt}`;
  const outputName = `edit_out.${plan.ext}`;

  ctx.progress(0.08, '写入文件…');
  try {
    await ffmpeg.writeFile(inputName, new Uint8Array(await file.arrayBuffer()));
    ctx.throwIfCancelled();

    const start = Math.max(0, opts.startSec || 0);
    const fadeIn = Math.max(0, opts.fadeInSec || 0);
    const fadeOut = Math.max(0, opts.fadeOutSec || 0);

    let duration = Math.max(0, opts.durationSec || 0);
    // 淡出必须知道结束时间；「到结尾」时先探测源时长
    if (fadeOut > 0 && duration === 0) {
      const sourceDuration = await probeDuration(ffmpeg, inputName, ctx);
      if (sourceDuration === null) {
        throw new Error('无法确定音频时长，请填写时长后再使用淡出');
      }
      duration = Math.max(0, sourceDuration - start);
    }

    const filters: string[] = [];
    if (fadeIn > 0) filters.push(`afade=t=in:st=0:d=${fadeIn}`);
    if (fadeOut > 0 && duration > 0) {
      filters.push(`afade=t=out:st=${Math.max(0, duration - fadeOut)}:d=${fadeOut}`);
    }

    const args: string[] = ['-ss', String(start), '-i', inputName, '-vn'];
    if (duration > 0) args.push('-t', String(duration));
    if (filters.length) args.push('-af', filters.join(','));
    args.push(...plan.args, outputName);

    const blob = await executeToBlob(ffmpeg, args, outputName, plan.mime, ctx);
    return { blob, filename: `${baseName(file.name)}_edit.${plan.ext}`, ext: plan.ext };
  } finally {
    await ffmpeg.deleteFile(inputName).catch(() => {});
    await ffmpeg.deleteFile(outputName).catch(() => {});
  }
}

export type ConcatAudioOptions = { format: AudioFormat; bitrate: number };

/**
 * 多段音频按顺序拼接（concat 滤镜，支持混合输入格式/采样率）。
 *
 * 之前用的是 concat demuxer（-f concat），它要求所有输入流参数完全一致；
 * WAV 与 MP3 混在一起、或采样率不同时会直接失败，和 UI 上
 * 「混合格式会统一重编码」的承诺不符。这里改用 concat 滤镜。
 */
export async function concatAudio(
  files: File[],
  opts: ConcatAudioOptions,
  ctx: TaskContext
): Promise<MediaConvertResult> {
  if (files.length < 2) throw new Error('拼接至少需要 2 个音频文件');
  const plan = planAudio(opts.format, opts.bitrate);
  const ffmpeg = await loadFFmpeg(ctx.signal);

  const outputName = `concat_out.${plan.ext}`;
  const written: string[] = [];

  ctx.progress(0.08, '写入音频…');
  try {
    const args: string[] = [];
    for (let i = 0; i < files.length; i++) {
      ctx.throwIfCancelled();
      ctx.progress(0.08 + (i / files.length) * 0.22, `写入第 ${i + 1}/${files.length} 个音频…`);
      const ext =
        files[i].name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || 'bin';
      const name = `part${i}.${ext}`; // 纯 ASCII，避免 MEMFS 文件名问题
      await ffmpeg.writeFile(name, new Uint8Array(await files[i].arrayBuffer()));
      written.push(name);
      args.push('-i', name);
      await yieldToUI();
    }

    ctx.throwIfCancelled();
    // 每段先只取音频流，再按顺序拼接
    const labels = files.map((_, i) => `[${i}:a]`).join('');
    const filter = `${labels}concat=n=${files.length}:v=0:a=1[outa]`;

    const blob = await executeToBlob(
      ffmpeg,
      [...args, '-filter_complex', filter, '-map', '[outa]', ...plan.args, outputName],
      outputName,
      plan.mime,
      ctx
    );
    return { blob, filename: `${baseName(files[0].name)}_joined.${plan.ext}`, ext: plan.ext };
  } finally {
    for (const name of [...written, outputName]) {
      await ffmpeg.deleteFile(name).catch(() => {});
    }
  }
}
