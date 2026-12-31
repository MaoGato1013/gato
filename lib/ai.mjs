/**
 * Gato · AI 动作识别
 * 只依赖 Node 自带的 fetch，兼容 OpenAI Chat Completions 协议的视觉模型。
 */

export const CATEGORIES = ['古风', 'Cos', '日系', '居家', '户外', '街拍', '棚拍', '情侣', '儿童', '商业', '其它'];
export const POSE_TYPES = ['站姿', '坐姿', '蹲姿', '躺姿', '回眸', '手部', '双人', '全身', '半身', '特写', '动态', '其他'];

export class AIError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = 'AIError';
    this.status = status;
  }
}

const TAG_PROMPT = `你是摄影动作参考图库的整理助手。请仔细观察图片中人物的姿态、动作、取景、服装与角色特征，输出适合摄影师检索动作的中文标签、角色名，并写一份现场可直接照着摆的「动作口令」。

只输出一个 JSON 对象，不要输出任何解释或 Markdown 代码块。格式：
{"title":"不超过14个字的动作标题","category":"分类","pose_type":"姿态","roles":["角色名"],"tags":["标签1","标签2"],"cue":{"body":"体态口令","hand":"手部/道具口令","gaze":"视线/表情口令","camera":"机位/构图建议"}}

要求：
- title：具体描述动作或画面，例如「台阶屈膝坐」「暗调抬手撩发」「日落比心」，不要写「美丽写真」这类空词。
- category：只能从以下选一个：古风、Cos、日系、居家、户外、街拍、棚拍、情侣、儿童、商业、其它。
- pose_type：只能从以下选一个：站姿、坐姿、蹲姿、躺姿、回眸、手部、双人、全身、半身、特写、动态、其他。
- roles：画面中出镜的动漫 / 游戏 / 影视 / 国漫角色名或 CN（如「胡桃」「芙宁娜」「雷电将军」），可多个，最多 4 个；不确定或不是角色扮演时返回空数组 []。不要把真人的名字、服装品牌、道具当成角色。
- tags：4 到 8 个中文短标签（2~5 个字），覆盖身体姿态、手部动作、视线方向、景别、场景/光线/氛围等；不要重复，不要带 # 号。
- cue：动作引导口令，每项不超过 40 个汉字，必须是画面里真实可见或可以直接照做的内容，不要编造画面中没有的道具。
  - body 体态：站/坐/蹲/躺、重心在哪条腿、肩胯朝向、腿部摆放、身体线条；
  - hand 手部道具：双手放在哪、手里拿着什么、是否扶物/撩发/比划；
  - gaze 视线表情：看镜头/看远方/低头/闭眼，以及表情情绪；
  - camera 机位建议：景别、机位高低、横竖构图或光线建议，方便摄影师复现。
- 如果画面里没有人物，就按画面内容与适合参考的拍摄方式打标签，cue 的每一项可以留空字符串。`;

/** 统一动作口令对象：{body, hand, gaze, camera} */
export function normalizeCue(input) {
  let c = input;
  if (typeof c === 'string') {
    const text = c.trim();
    if (!text) c = {};
    else {
      try { c = JSON.parse(text); } catch { c = {}; }
    }
  }
  if (!c || typeof c !== 'object' || Array.isArray(c)) c = {};
  const pick = (v, max = 90) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  return {
    body: pick(c.body ?? c.pose ?? c.posture),
    hand: pick(c.hand ?? c.hands ?? c.prop ?? c.props),
    gaze: pick(c.gaze ?? c.eyes ?? c.expression ?? c.look),
    camera: pick(c.camera ?? c.shot ?? c.cameraHint ?? c.camera_hint),
  };
}

function trimSlash(url) {
  return String(url || '').trim().replace(/\/+$/, '');
}

function extractText(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part.text === 'string') return part.text;
        return '';
      })
      .join('');
  }
  return '';
}

function extractError(text) {
  try {
    const data = JSON.parse(text);
    const msg = data?.error?.message || data?.message || data?.msg || data?.error;
    if (typeof msg === 'string' && msg) return msg;
    if (msg && typeof msg === 'object') return JSON.stringify(msg);
  } catch { /* ignore */ }
  return (text || '').slice(0, 240);
}

async function chat({ baseUrl, apiKey, model, messages, maxTokens = 700, temperature = 0.2, timeout = 90000 }) {
  const base = trimSlash(baseUrl);
  const modelName = String(model || '').trim();
  if (!base) throw new AIError('请先填写 AI 接口地址', 400);
  if (!modelName) throw new AIError('请先填写模型名称', 400);

  const headers = { 'Content-Type': 'application/json' };
  const key = String(apiKey || '').trim();
  if (key) headers.Authorization = `Bearer ${key}`;

  let res;
  try {
    res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: modelName,
        messages,
        temperature,
        max_tokens: maxTokens,
        stream: false,
      }),
      signal: AbortSignal.timeout(timeout),
    });
  } catch (err) {
    if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
      throw new AIError('AI 接口响应超时，请稍后重试或检查网络', 504);
    }
    throw new AIError(`无法连接 AI 接口：${err?.cause?.code || err?.message || '网络错误'}`, 502);
  }

  const raw = await res.text();
  if (!res.ok) {
    throw new AIError(`AI 接口返回错误（${res.status}）：${extractError(raw)}`, 502);
  }

  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new AIError('AI 接口返回的不是合法 JSON，请检查接口地址是否兼容 OpenAI 协议', 502);
  }

  if (data?.error) {
    const msg = typeof data.error === 'string' ? data.error : data.error.message || JSON.stringify(data.error);
    throw new AIError(`AI 接口报错：${msg}`, 502);
  }

  const message = data?.choices?.[0]?.message;
  const content = extractText(message?.content).replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  if (!content) {
    throw new AIError('AI 没有返回内容，请确认所选模型支持图片输入', 502);
  }
  return content;
}

/** 测试接口连通性（只发文本，不消耗图片额度） */
export async function testAIConnection({ baseUrl, apiKey, model }) {
  const content = await chat({
    baseUrl,
    apiKey,
    model,
    messages: [{ role: 'user', content: '请只回复四个字：连接正常' }],
    maxTokens: 24,
    temperature: 0,
    timeout: 45000,
  });
  return { ok: true, message: content.slice(0, 100) };
}

function cleanTagList(input) {
  let arr = input;
  if (typeof arr === 'string') arr = arr.split(/[，,、;；\n#]+/);
  if (!Array.isArray(arr)) return [];
  const out = [];
  const seen = new Set();
  for (const raw of arr) {
    let tag = String(raw ?? '').replace(/^#+/, '').replace(/^["'「」【】\s]+|["'「」【】\s]+$/g, '').trim();
    tag = tag.replace(/\s+/g, '');
    if (!tag) continue;
    if (tag.length > 8) tag = tag.slice(0, 8);
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
    if (out.length >= 10) break;
  }
  return out;
}

function parseJsonObject(text) {
  let t = String(text || '').replace(/```(?:json)?/gi, '').trim();
  try { return JSON.parse(t); } catch { /* try substring */ }
  const start = t.indexOf('{');
  const end = t.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try { return JSON.parse(t.slice(start, end + 1)); } catch { /* fall through */ }
  }
  return null;
}

/** 识别一张动作图，返回结构化标签 */
export async function generatePoseTags({ baseUrl, apiKey, model, imageBase64, mime }) {
  const dataUrl = `data:${mime || 'image/jpeg'};base64,${imageBase64}`;
  const content = await chat({
    baseUrl,
    apiKey,
    model,
    messages: [
      { role: 'system', content: '你只输出严格的 JSON 对象，不输出任何额外文字。' },
      {
        role: 'user',
        content: [
          { type: 'text', text: TAG_PROMPT },
          { type: 'image_url', image_url: { url: dataUrl } },
        ],
      },
    ],
    maxTokens: 1000,
    temperature: 0.2,
    timeout: 90000,
  });

  const obj = parseJsonObject(content);
  if (!obj || typeof obj !== 'object') {
    throw new AIError(`AI 返回的内容无法解析为标签：${String(content).slice(0, 120)}`, 502);
  }

  const category = CATEGORIES.includes(obj.category) ? obj.category : '其它';
  const poseType = POSE_TYPES.includes(obj.pose_type) ? obj.pose_type : '其他';
  let title = String(obj.title || '').replace(/[「」【】"]/g, '').trim();
  if (title.length > 24) title = title.slice(0, 24);
  if (!title) title = `${category} · ${poseType}`;
  const tags = cleanTagList(obj.tags ?? obj.labels);
  const rolesSource = obj.roles ?? obj.role ?? obj.characters ?? [];
  const rolesArr = Array.isArray(rolesSource) ? rolesSource : typeof rolesSource === 'string' ? rolesSource.split(/[，,、/|;；]+/) : [];
  const roles = [];
  for (const raw of rolesArr) {
    let role = String(raw ?? '').replace(/^#+/, '').trim();
    if (!role) continue;
    if (role.length > 20) role = role.slice(0, 20);
    if (!roles.includes(role)) roles.push(role);
    if (roles.length >= 4) break;
  }
  const cueSource = obj.cue ?? obj.cues ?? { body: obj.body, hand: obj.hand, gaze: obj.gaze, camera: obj.camera };

  return { title, category, poseType, roles, tags, cue: normalizeCue(cueSource), raw: content };
}

const ORDER_PROMPT = `你是摄影师的排单助理。下面是一段客户微信约拍聊天、排班表或多场约拍文案。请把其中每一场拍摄拆成独立的排单草稿。

只输出一个 JSON 对象，不要输出任何解释或 Markdown 代码块。格式：
{"orders":[{"clientName":"客户称呼","date":"YYYY-MM-DD","startTime":"HH:MM","endTime":"HH:MM","roles":["角色1","角色2"],"activity":"漫展/活动名，没有则空字符串","location":"地点，没有则空","total":699,"deposit":200,"notes":"其他信息"}]}

要求：
- 每一场拍摄输出一项；同一客户同一天不同角色/时段也分开（除非明显是同一场）。
- date 以用户给出的“今天”为基准解析“今天/明天/后天/周六”等相对日期；没有年份时按今天所在年份推断，跨年要正确。日期必须为 YYYY-MM-DD。
- startTime / endTime 为 24 小时制 HH:MM；没有结束时间可合理按 90 分钟估算并在 notes 注明；没有时间可留空字符串，不要编造。
- clientName：客户/Coser 称呼。没有明确客户名时，可以优先用角色名，或写“待确认”。
- roles：出镜的角色、CN、角色名（如 胡桃、芙宁娜），可多个；不要放摄影师/场地/套餐。
- activity：漫展、活动、外景主题名（如 CP31、某某漫展），没有则空字符串。
- location：拍摄地点；没有则空字符串。
- total / deposit：人民币元，数字（如 699、200）；没有就填 0。定金是“已付/已收/订金/定金”，不要与全款混在一起。
- notes：服装、妆造、道具、集合时间、改口等备注；不要重复 clientName/roles/地点/金额。
- 只整理原文中的信息，不要编造不存在的客户、角色或金额；无法确定的字段留空。如果没有任何排单，返回 {"orders":[]}。`;

/** 把微信/排班文字拆成排单草稿（由调用方再做字段规范化） */
export async function parseOrderText({ baseUrl, apiKey, model, text, today }) {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(String(today || '')) ? today : new Date().toISOString().slice(0, 10);
  const content = await chat({
    baseUrl,
    apiKey,
    model,
    messages: [
      { role: 'system', content: '你只输出严格的 JSON 对象，不输出任何额外文字。' },
      { role: 'user', content: `${ORDER_PROMPT}\n\n今天是 ${day}。\n\n需要拆单的文案：\n${String(text || '').slice(0, 12000)}` },
    ],
    maxTokens: 2200,
    temperature: 0.1,
    timeout: 90000,
  });
  const obj = parseJsonObject(content);
  if (!obj || typeof obj !== 'object') {
    throw new AIError(`AI 返回的内容无法解析为排单：${String(content).slice(0, 120)}`, 502);
  }
  const arr = Array.isArray(obj.orders) ? obj.orders : Array.isArray(obj) ? obj : [];
  return arr.filter((x) => x && typeof x === 'object');
}
