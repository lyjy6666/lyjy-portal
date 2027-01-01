import { describe, expect, it } from 'vitest';
import { alternatesFor, parsePickAnswer, PICK_CANDIDATES, pickPrompt, scoreCandidate, shortlist } from './pick';
import type { MergedItem } from './track';
import type { SourceId } from './types';

const item = (title: string, artist: string, sources: SourceId[], extra: Partial<MergedItem> = {}): MergedItem => {
  const list: MergedItem['sources'] = {};
  for (const source of sources) list[source] = { source, id: `${source}-${title}`, title, artist };
  return { key: `${title}|${artist}`, title, artist, sources: list, rank: sources.length * 8, ...extra };
};

describe('scoreCandidate', () => {
  it('歌名一字不差的最像；带后缀的版本次之，翻唱又只有一个平台的更靠后', () => {
    const exact = scoreCandidate(item('晴天', '周杰伦', ['kuwo', 'migu']), '晴天');
    const live = scoreCandidate(item('晴天 (Live)', '周杰伦', ['kuwo', 'migu']), '晴天');
    const cover = scoreCandidate(item('晴天（DJ 版）', '某人', ['qq']), '晴天');
    expect(exact).toBeGreaterThan(live);
    expect(live).toBeGreaterThan(cover);
  });

  it('关键词里带歌手名：歌手对得上的加分', () => {
    const right = scoreCandidate(item('晴天', '周杰伦', ['kuwo']), '晴天 周杰伦');
    const wrong = scoreCandidate(item('晴天', '别人', ['kuwo']), '晴天 周杰伦');
    expect(right).toBeGreaterThan(wrong);
  });

  it('翻唱、现场、DJ、伴奏这些版本往后排，除非关键词里自己写了', () => {
    const original = scoreCandidate(item('起风了', '买辣椒也用券', ['kuwo']), '起风了');
    const live = scoreCandidate(item('起风了 (Live)', '买辣椒也用券', ['kuwo']), '起风了');
    expect(original).toBeGreaterThan(live);
    // 用户要找的就是现场版：带「Live」的不再被压到原版后面
    const liveWanted = scoreCandidate(item('起风了 (Live)', '买辣椒也用券', ['kuwo']), '起风了 live');
    const plainWanted = scoreCandidate(item('起风了', '买辣椒也用券', ['kuwo']), '起风了 live');
    expect(liveWanted).toBeGreaterThan(plainWanted);
  });

  it('只有一个平台有的（还未必放得出来）比不上好几个平台都有的', () => {
    const many = scoreCandidate(item('晴天', '周杰伦', ['kuwo', 'migu', 'netease']), '晴天');
    const one = scoreCandidate(item('晴天', '周杰伦', ['qq']), '晴天');
    expect(many).toBeGreaterThan(one);
  });

  it('各平台把它排得越靠前越像：平台数一样的翻唱，排名靠后的排在后面', () => {
    const original = scoreCandidate(item('起风了', '买辣椒也用券', ['kuwo', 'migu', 'netease', 'qq'], { rank: 54 }), '起风了');
    const cover = scoreCandidate(item('起风了', '无名氏', ['kuwo', 'migu', 'netease', 'qq'], { rank: 8 }), '起风了');
    expect(original).toBeGreaterThan(cover);
  });
});

describe('shortlist', () => {
  it('按像不像从高到低给原列表里的下标；原唱排在翻唱和伴奏前面', () => {
    const items = [
      item('晴天', '翻唱的人', ['qq']),
      item('晴天', '周杰伦', ['kuwo', 'migu', 'netease', 'kugou']),
      item('晴天 (伴奏)', '周杰伦', ['kuwo']),
    ];
    expect(shortlist(items, '晴天')[0]).toBe(1);
    expect(shortlist(items, '晴天')).toHaveLength(3);
  });

  it('歌名干净的排在候选表最上面；差得太多的不留给模型看；再少也留 6 条；最多 PICK_CANDIDATES 条', () => {
    const near = Array.from({ length: 10 }, (_, i) => item(`歌 ${i}`, '某人', ['kuwo', 'migu']));
    const far = Array.from({ length: 30 }, (_, i) => item(`江南 ${i}`, '路人', ['qq']));
    // 「歌 0」歌名正好是关键词、又没带后缀：排在最上面
    const list = shortlist([...far, ...near], '歌');
    expect(list[0]).toBe(far.length);
    // 完全不沾边的（歌名和关键词一个字都不对）不进来；沾边的 10 条都在
    const unrelated = Array.from({ length: 30 }, (_, i) => item(`完全不同的名字 ${i}`, '路人', ['qq']));
    const only = shortlist([...unrelated, ...near], '歌');
    expect(only).toHaveLength(near.length);
    expect(only.every((index) => index >= unrelated.length)).toBe(true);
    // 哪怕只有一条沾边，也凑够 6 条给模型看
    expect(shortlist([...far, near[0]], '歌')).toHaveLength(6);
    expect(shortlist([...far, near[0]], '歌')[0]).toBe(far.length);
    const many = Array.from({ length: 60 }, (_, i) => item(`歌 ${i}`, '某人', ['kuwo']));
    expect(shortlist(many, '歌')).toHaveLength(PICK_CANDIDATES);
    expect(shortlist([], '歌')).toEqual([]);
  });

  it('一样像的保持平台给的先后', () => {
    const items = [item('稻香', '周杰伦', ['kuwo']), item('稻香', '周杰伦', ['migu'])];
    expect(shortlist(items, '稻香')).toEqual([0, 1]);
  });
});

describe('pickPrompt / parsePickAnswer', () => {
  const items = [item('晴天', '翻唱的人', ['qq']), item('晴天', '周杰伦', ['kuwo', 'qq'], { album: '叶惠美', duration: 269 })];
  const prompt = pickPrompt('晴天\n歌词', items, [1, 0]);

  it('候选从 1 开始编号（模型对从 0 数容易错一位），每行带着歌名、歌手、专辑、时长和能播的平台', () => {
    expect(prompt.indices).toEqual([1, 0]);
    expect(prompt.user).toContain('用户搜索：晴天 歌词');
    expect(prompt.user).toContain('1. 晴天 | 周杰伦 | 叶惠美 | 4:29 | 酷我、QQ');
    expect(prompt.user).toContain('2. 晴天 | 翻唱的人 | — | — | QQ');
  });

  it('歌名里的换行和竖线不会把候选表搅乱', () => {
    const messy = pickPrompt('x', [item('歌\n名 | 下一行', '某人', ['kuwo'])], [0]);
    expect(messy.user).toContain('1. 歌 名 下一行 | 某人');
  });

  it('模型回的序号换回原列表里的下标', () => {
    expect(parsePickAnswer('{"best":2,"why":"歌手对得上"}', prompt)).toEqual({ best: [0], why: '歌手对得上' });
    expect(parsePickAnswer('{"best":1,"why":"原唱"}', prompt)).toEqual({ best: [1], why: '原唱' });
  });

  it('模型把 JSON 包在代码块里、前后带了解释，也能读出来；给了个数组只认第一个', () => {
    expect(parsePickAnswer('好的，这是结果：\n```json\n{"best":"2","why":"原唱"}\n```\n希望有帮助', prompt)).toEqual({ best: [0], why: '原唱' });
    expect(parsePickAnswer('{"best":[2,1],"why":"x"}', prompt)).toEqual({ best: [0], why: 'x' });
  });

  it('理由最多留 30 个字', () => {
    expect(parsePickAnswer('{"best":1,"why":"' + '很'.repeat(60) + '"}', prompt)?.why).toHaveLength(30);
  });

  it('不是 JSON、没给序号、序号越界：都算没读懂', () => {
    expect(parsePickAnswer('我觉得是第一首', prompt)).toBeNull();
    expect(parsePickAnswer('{"why":"不确定"}', prompt)).toBeNull();
    expect(parsePickAnswer('{"best":0,"why":"0 号"}', prompt)).toBeNull();
    expect(parsePickAnswer('{"best":99}', prompt)).toBeNull();
    expect(parsePickAnswer('{"best":"一二三"}', prompt)).toBeNull();
  });
});

describe('alternatesFor', () => {
  const items = [
    item('起风了', '买辣椒也用券', ['kuwo', 'migu', 'netease', 'qq'], { rank: 54 }),
    item('起风了', '周深', ['kuwo', 'migu', 'netease', 'qq'], { rank: 44 }),
    item('起风了', '吴青峰', ['kuwo', 'migu', 'netease', 'qq'], { rank: 42 }),
    item('起风了', '无名翻唱', ['kuwo', 'migu'], { rank: 10 }),
    item('起风了 (Live)', '林俊杰', ['kuwo', 'migu'], { rank: 18 }),
    item('起风了 (旧版)', '买辣椒也用券', ['kuwo'], { rank: 24 }),
    item('稻香', '周杰伦', ['kuwo'], { rank: 48 }),
  ];

  it('同名、换了一位歌手、在各平台同样热门的版本，最多两条', () => {
    expect(alternatesFor(items, 0)).toEqual([1, 2]);
  });

  it('排在后面的翻唱、带后缀的版本、同一个歌手的别的版本、别的歌：都不进来', () => {
    const picked = alternatesFor(items, 0).map((index) => items[index].title + '/' + items[index].artist);
    expect(picked).not.toContain('起风了/无名翻唱');
    expect(picked).not.toContain('起风了 (Live)/林俊杰');
    expect(picked).not.toContain('起风了 (旧版)/买辣椒也用券');
    expect(picked).not.toContain('稻香/周杰伦');
  });

  it('没有最匹配的那条就给空的', () => {
    expect(alternatesFor(items, 99)).toEqual([]);
  });
});
