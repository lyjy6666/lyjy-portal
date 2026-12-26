import { describe, it } from 'vitest';
import { parseXml } from './dataConvert';
import { formatCss } from './codeFormat';
import { minifyCss } from './minify';
import { hashText } from './hash';

describe('probe', () => {
  it('xml repeated', () => {
    const out = parseXml('<root><item>a</item><item>b</item></root>');
    console.log('XML', JSON.stringify(out));
  });
  it('css', () => {
    for (const src of [
      '.card:hover{ opacity:.8 }',
      '.a{background:url(http://x.com/a.png)}',
      '.a{content:"a:b"}',
      '.a{color:red;width:10px}',
    ]) {
      const out = formatCss(src);
      console.log('CSS', JSON.stringify(src), '=>', JSON.stringify(out), out.length);
    }
  });
  it('md5', async () => {
    const { createHash } = await import('node:crypto');
    const text = '你好';
    console.log('MD5 ours', await hashText(text, 'MD5'));
    console.log('MD5 node', createHash('md5').update(text, 'utf8').digest('hex'));
  });
});
