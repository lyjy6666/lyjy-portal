/**
 * 上游返回的 JSON 是 unknown，这里是把它一层层收窄的小工具。
 */
export function rec(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export function arr(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** 上游的数字有时是字符串，有时是数字；空串和 NaN 都算没有 */
export function num(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

/** 第一个非空的字符串 */
export function firstStr(...values: unknown[]): string {
  for (const value of values) {
    const text = str(value);
    if (text) return text;
  }
  return '';
}

/** id 这种「平台有时给数字、有时给字符串」的东西，统一成字符串 */
export function idStr(value: unknown): string {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  return str(value);
}
