import type { ProTask } from './types';
import { formatDateTime, localDayKey } from './date';
import { subjectOf } from './grouping';

export type ExportFormat = 'txt' | 'md' | 'doc' | 'print';

export const EXPORT_LABELS: Record<ExportFormat, { name: string; hint: string; ext: string }> = {
  txt: { name: '纯文本 TXT', hint: '最轻，任何设备都能打开', ext: 'txt' },
  md: { name: 'Markdown', hint: '适合笔记软件 / 导入其它工具', ext: 'md' },
  doc: { name: 'Word 文档', hint: '可用 WPS / Word 打开编辑', ext: 'doc' },
  print: { name: '打印 / 存为 PDF', hint: '打开打印窗口，可另存为 PDF', ext: 'html' },
};

/** 导入解析出来的一条作业：文本 + 从原文里认出来的结构化字段 */
export type ImportItem = {
  text: string;
  /** YYYY-MM-DD（本地日期），识别不出则为 null */
  dueDate: string | null;
  priority?: 'urgent' | 'high' | 'normal' | 'low';
  estimateMin?: number;
};

/** 把各种常见日期写法归一成 YYYY-MM-DD；认不出返回 null */
function parseDueDate(raw: string, now: Date): string | null {
  const text = raw.trim();
  if (!text) return null;
  const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const shift = (n: number) => { const d = new Date(now); d.setDate(d.getDate() + n); return day(d); };

  // 相对说法
  const rel: Record<string, number> = { 今天: 0, 今日: 0, 明天: 1, 明日: 1, 后天: 2, 大后天: 3, 昨天: -1 };
  for (const [k, n] of Object.entries(rel)) if (text.includes(k)) return shift(n);
  const wd = text.match(/(?:下?周|星期)([一二三四五六日天])/);
  if (wd) {
    const map: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 0, 天: 0 };
    const target = map[wd[1]];
    const cur = now.getDay();
    let diff = (target - cur + 7) % 7 || 7;
    if (text.includes('下周')) diff += 7;
    return shift(diff);
  }
  // 绝对日期：2026-12-18 / 2026.12.18 / 12-18 / 12月18日 / 12.18
  let m = text.match(/(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = text.match(/(?:^|[^\d])(\d{1,2})[-/.月](\d{1,2})(?:日|号)?(?![\d])/);
  if (m) {
    const month = Number(m[1]), d = Number(m[2]);
    if (month >= 1 && month <= 12 && d >= 1 && d <= 31) {
      let year = now.getFullYear();
      // 已经过去的月日算明年
      if (month * 100 + d < (now.getMonth() + 1) * 100 + now.getDate()) year += 1;
      return `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }
  return null;
}

const PRIORITY_WORDS: [RegExp, 'urgent' | 'high' | 'normal' | 'low'][] = [
  // 否定词必须排在前面：「不急」里也有「急」，否则会被判成紧急
  [/(不急|有空|可选|低优先)/i, 'low'],
  [/(紧急|立刻|asap)/i, 'urgent'],
  [/(重要|优先|重点)/i, 'high'],
];

/**
 * 文档导入：按行切分，5000 字上限。
 * 除纯文本行外，还会从每行里识别常见日期（今天/明天/12-18/周五…）、
 * 优先级词（紧急/重要/不急）与「预计 N 分钟」，识别出的字段随 items 返回。
 * lines 保留原样，兼容只想要纯文本的调用方。
 */
export function parseImportText(
  text: string,
  limit = 5000,
  now: Date = new Date(),
): { lines: string[]; items: ImportItem[]; error?: string } {
  const clean = (text ?? '').replace(/\r\n/g, '\n').trim();
  if (!clean) return { lines: [], items: [], error: '文件内容为空' };
  if (clean.length > limit) return { lines: [], items: [], error: `内容超过 ${limit} 字，请精简后再导入` };
  const rawLines = clean.split('\n').map((s) => s.trim()).filter(Boolean);
  if (!rawLines.length) return { lines: [], items: [], error: '没有可导入的作业' };
  const lines = rawLines.slice(0, 200);

  const items: ImportItem[] = lines.map((line) => {
    let body = line;
    // 去掉行首的列表符号 / 勾选框：[ ] / [x] / ○ / ✓ / - / • / 1.
    body = body.replace(/^(?:[-•*]|\d+[.)、]|○|✓|☐|☑|\[[ xX]\])\s*/, '').trim();

    const dueDate = parseDueDate(body, now);
    // 把用在识别里的日期词从正文里去掉，避免作业名里挂着「明天」
    let text = body
      .replace(/(\d{4})[-/.年]\d{1,2}[-/.月]\d{1,2}日?(?:号)?/g, '')
      .replace(/(?:^|[^\d])\d{1,2}[-/.月]\d{1,2}(?:日|号)?(?![\d])/g, ' ')
      .replace(/(?:下?周|星期)[一二三四五六日天]/g, '')
      .replace(/(今天|今日|明天|明日|后天|大后天)/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    let priority: ImportItem['priority'];
    for (const [re, p] of PRIORITY_WORDS) if (re.test(text)) { priority = p; break; }
    text = text.replace(/(紧急|重要|优先|重点|不急|有空|可选|低优先|立刻|asap)/gi, ' ').replace(/\s+/g, ' ').trim();

    let estimateMin: number | undefined;
    const est = text.match(/(?:预计|大约|约)?\s*(\d+)\s*(?:分钟|min|分)/i);
    if (est) {
      const n = Number(est[1]);
      if (n > 0 && n < 1440) { estimateMin = n; text = text.replace(est[0], ' ').replace(/\s+/g, ' ').trim(); }
    }
    // 清理标记移走后留下的空括号、空方括号与尾部分隔符
    text = text
      .replace(/[（(]\s*[)）]/g, '')
      .replace(/\[\s*\]/g, '')
      // 去掉优先级词后可能留下句首的「的」，如「不急的阅读作业」
      .replace(/^的\s*/, '')
      .replace(/^[\s·:：-]+|[\s·:：-]+$/g, '') || body;
    return { text, dueDate, priority, estimateMin };
  });

  return { lines, items };
}

function statusMark(task: ProTask): string {
  return task.completed ? '✓' : '○';
}

function metaLine(task: ProTask): string {
  const bits: string[] = [];
  if (task.dueDate) bits.push(`截止 ${formatDateTime(task.dueDate)}`);
  if (task.meta.priority && task.meta.priority !== 'normal') bits.push(`优先级 ${task.meta.priority}`);
  if (task.meta.estimateMin) bits.push(`预计 ${task.meta.estimateMin} 分钟`);
  if (task.meta.tags?.length) bits.push(`标签 ${task.meta.tags.join('、')}`);
  return bits.length ? `  （${bits.join(' · ')}）` : '';
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c] ?? c));
}

function buildWordHtml(tasks: ProTask[], now: Date): string {
  const groups = new Map<string, ProTask[]>();
  for (const t of tasks) {
    const k = subjectOf(t);
    const list = groups.get(k) ?? [];
    list.push(t);
    groups.set(k, list);
  }
  const sections = [...groups.entries()].map(([subject, list]) => `
    <h2>${escapeHtml(subject)}</h2>
    <ul>${list.map((t) => `<li>${statusMark(t)} ${escapeHtml(t.text)}${escapeHtml(metaLine(t))}</li>`).join('')}</ul>
  `).join('');

  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
<head><meta charset="utf-8"><title>作业清单</title>
<style>body{font-family:"Microsoft YaHei",sans-serif;font-size:11pt;line-height:1.7;color:#222}
h1{font-size:18pt;border-bottom:1px solid #999;padding-bottom:6px}h2{font-size:13pt;margin-top:18px;color:#333}
li{margin-bottom:4px}.foot{margin-top:24px;color:#888;font-size:9pt}</style></head>
<body><h1>作业清单</h1><p>导出时间：${escapeHtml(formatDateTime(now.toISOString()))} ｜ 共 ${tasks.length} 项</p>
${sections}<p class="foot">由 LYJY 作业管理系统 Pro 版导出</p></body></html>`;
}

export function buildExport(
  format: ExportFormat,
  tasks: ProTask[],
  now: Date = new Date(),
): { content: string; mime: string; filename: string; print: boolean } {
  const day = localDayKey(now);
  const filename = `作业清单_${day}`;
  const head = `作业清单（${day} · 共 ${tasks.length} 项）\n`;

  if (format === 'txt') {
    const content = head + tasks.map((t) => `${statusMark(t)} ${t.text}${metaLine(t)}`).join('\n');
    return { content, mime: 'text/plain;charset=utf-8', filename: `${filename}.txt`, print: false };
  }

  if (format === 'md') {
    const content =
      `# 作业清单\n\n> ${day} · 共 ${tasks.length} 项\n\n` +
      tasks.map((t) => `- [${t.completed ? 'x' : ' '}] ${t.text}${metaLine(t)}`).join('\n') +
      '\n';
    return { content, mime: 'text/markdown;charset=utf-8', filename: `${filename}.md`, print: false };
  }

  const html = buildWordHtml(tasks, now);
  return {
    content: html,
    mime: format === 'doc' ? 'application/msword;charset=utf-8' : 'text/html;charset=utf-8',
    filename: format === 'doc' ? `${filename}.doc` : `${filename}.html`,
    print: format === 'print',
  };
}
