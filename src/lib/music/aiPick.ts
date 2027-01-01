/**
 * AI 从搜索结果里挑出用户真正想找的歌（走 Agnes，模型链见 aiChain.ts）。
 * 页面上只说「AI」，不提用的是哪个模型。
 *
 * 做了三层省钱的保护：
 * - 搜索结果本身有 10 分钟缓存，这里不重复去问五个平台；
 * - 同一个关键词 30 分钟内只问模型一次，同时在搜同一个词的人共用一次请求；
 * - 候选只给规则挑出来的二三十条，回话限制在 120 个 token。
 * 模型没答上来（没配 Key、超时、回的不是 JSON）、或者它挑的那条和规则差得太远，就按规则排第一的那条。
 */
import { chatText, TEXT_CHAIN } from '@/lib/aiChain';
import { searchAll } from './index';
import { memoGet, memoSet } from './http';
import { alternatesFor, isOffVersion, parsePickAnswer, pickPrompt, scoreCandidate, shortlist } from './pick';
import { artistKey, type MergedItem } from './track';

export interface AiPick {
  /** 第一条是最匹配的；后面是「也可能是」的几个版本 */
  best: MergedItem[];
  why: string;
  /** 哪个模型答的；按规则顶上时是 local */
  model: string;
  ms: number;
}

const PICK_TTL = 30 * 60 * 1000;
/** 模型挑的那条比规则第一名差这么多分以上：多半是看串了行，不信它 */
const TRUST_SLACK = 60;
/** 模型挑的那条热度还不到规则第一名的这个比例：模型多半是凭歌手名气挑的，不信它 */
const TRUST_HEAT = 0.5;

/**
 * 模型的意见要不要采信。实测它有两个毛病：偏爱名气大的歌手（搜「海底」挑鹿晗，不挑一支榴莲），
 * 以及偶尔看串行。规则第一名的歌名是干净的、热度也明显更高时，以规则为准。
 */
export function trustModel(items: MergedItem[], keyword: string, first: number, choice: number): boolean {
  if (choice === first) return true;
  const rule = items[first];
  const pick = items[choice];
  // 模型挑了个带后缀的版本，而规则第一名是干净的：多半是看串了行
  if (isOffVersion(pick.title) && !isOffVersion(rule.title)) return false;
  if (scoreCandidate(pick, keyword) < scoreCandidate(rule, keyword) - TRUST_SLACK) return false;
  // 规则第一名和模型挑的都是干净的原版：谁热度高听谁的 —— 各平台的排名比模型的印象更说明大家搜的是谁
  return pick.rank >= rule.rank * TRUST_HEAT;
}
const inflight = new Map<string, Promise<AiPick>>();

async function compute(keyword: string): Promise<AiPick> {
  const started = Date.now();
  const search = await searchAll(keyword, 1);
  const ms = () => Date.now() - started;
  if (!search.items.length) return { best: [], why: '', model: 'none', ms: ms() };

  const indices = shortlist(search.items, keyword);
  const first = indices[0];
  // 关键词里写了这位歌手：别人唱的同名版本就不是「可能也要找的」了
  const namedArtist = artistKey(keyword).includes(artistKey(search.items[first].artist));
  const of = (best: number, why: string, model: string): AiPick => ({
    best: [search.items[best], ...(namedArtist ? [] : alternatesFor(search.items, best).map((index) => search.items[index]))],
    why,
    model,
    ms: ms(),
  });
  const local = () => of(first, '', 'local');

  if (!TEXT_CHAIN.some((model) => Boolean(model.apiKey))) return local();
  const prompt = pickPrompt(keyword, search.items, indices);
  const answer = await chatText(
    [
      { role: 'system', content: prompt.system },
      { role: 'user', content: prompt.user },
    ],
    { timeoutMs: 12_000, maxTokens: 120, temperature: 0.1 },
  );
  const parsed = answer.ok ? parsePickAnswer(answer.text, prompt) : null;
  const choice = parsed?.best[0];
  if (choice === undefined) {
    if (answer.ok) console.error('[music/pick] 模型回的不是能用的 JSON:', answer.text.slice(0, 200));
    return local();
  }
  if (!trustModel(search.items, keyword, first, choice)) return local();
  return of(choice, parsed?.why ?? '', answer.model ?? 'ai');
}

export async function pickBest(keyword: string): Promise<AiPick> {
  const key = keyword.trim().toLowerCase();
  const cached = memoGet<AiPick>(`pick:${key}`);
  if (cached) return cached;
  let task = inflight.get(key);
  if (!task) {
    task = compute(keyword)
      .then((result) => {
        memoSet(`pick:${key}`, result, PICK_TTL);
        return result;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, task);
  }
  return task;
}
