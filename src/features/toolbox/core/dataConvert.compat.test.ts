import { describe, expect, it } from 'vitest';
import {
  parseData,
  stringifyData,
  stringifyDataNote,
  type DataFormat,
} from './dataConvert';

const formats: DataFormat[] = ['json', 'yaml', 'toml', 'xml', 'csv', 'tsv'];
const samples: Record<string, unknown> = {
  simple: { name: 'LYJY', version: 6, ok: true },
  nested: { name: 'LYJY', server: { host: 'localhost', port: 8080 }, tags: ['a', 'b'] },
  array: [{ id: 1, name: 'A' }, { id: 2, name: 'B' }],
  withNull: { name: 'X', missing: null },
};

/**
 * 回归：常见数据结构转成任意目标格式都不该「格式转换失败」。
 * XML 单根 / TOML 顶层对象的规范限制由 stringifyData 自动包装兜底。
 */
describe('stringifyData 对各格式的兼容性', () => {
  for (const [label, sample] of Object.entries(samples)) {
    for (const to of formats) {
      it(`${label} -> ${to} 不抛错且输出非空`, () => {
        const out = stringifyData(sample, to);
        expect(typeof out).toBe('string');
        if (to !== 'csv' && to !== 'tsv') expect(out.length).toBeGreaterThan(0);
      });
    }
  }
});

describe('XML / TOML 自动包装与提示', () => {
  it('多顶层键转 XML 自动包 root，可解析回来', () => {
    const data = { a: 1, b: 2 };
    const out = stringifyData(data, 'xml');
    expect(out).toContain('<root>');
    expect(stringifyDataNote(data, 'xml')).toMatch(/root/);
    expect(parseData(out, 'xml')).toBeTruthy();
  });

  it('数组转 XML 包 root/item', () => {
    const data = [{ id: 1 }, { id: 2 }];
    const out = stringifyData(data, 'xml');
    expect(out).toContain('<item>');
    expect(stringifyDataNote(data, 'xml')).toMatch(/item/);
  });

  it('数组转 TOML 包成 items 表', () => {
    const data = [{ id: 1 }, { id: 2 }];
    const out = stringifyData(data, 'toml');
    expect(out).toContain('[[items]]');
    expect(stringifyDataNote(data, 'toml')).toMatch(/items/);
  });

  it('TOML 递归剔除 null 并给出提示', () => {
    const data = { name: 'X', nested: { gone: null, keep: 1 } };
    const out = stringifyData(data, 'toml');
    expect(out).not.toMatch(/gone/);
    expect(out).toContain('keep');
    expect(stringifyDataNote(data, 'toml')).toMatch(/null/);
  });

  it('JSON/YAML 不做包装、无提示', () => {
    const data = { a: 1, b: 2 };
    expect(stringifyDataNote(data, 'json')).toBe('');
    expect(stringifyDataNote(data, 'yaml')).toBe('');
  });
});
