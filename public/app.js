import { PHOTO_STAGES, previousPhotoStatus, photoTransition, incomeByMonth, normalizeSchedule, orderSlots } from './photo-orders.mjs';
import { WORKSPACE_KEY, MAKEUP_STYLES, MAKEUP_COLORS, storedWorkspace } from './workspaces.mjs';
import { MAKEUP_PAGES, createMakeupViews } from './makeup.mjs';

const workspace = storedWorkspace();
const isMakeup = workspace === 'makeup';
document.documentElement.dataset.workspace = workspace;

/* ==========================================================================
   Gato · 摄影工作台 —— 前端单页应用（无构建依赖）
   排单 / 收款 / 日历 / 动作库 / 动作集 / 套餐 / AI 打标 / 手机访问 / 备份
   ========================================================================== */

/* ------------------------------ 基础工具 ------------------------------ */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const icon = (name, cls = '') =>
  `<svg class="ico${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;

const ICONS = {
  aperture:
    '<circle cx="12" cy="12" r="10"/><path d="m14.31 8 5.74 9.94"/><path d="M9.69 8h11.48"/><path d="m7.38 12 5.74-9.94"/><path d="M9.69 16 3.95 6.06"/><path d="M14.31 16H2.83"/><path d="m16.62 12-5.74 9.94"/>',
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>',
  book: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
  tag: '<path d="M20.59 13.41 13.42 20.58a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><circle cx="7" cy="7" r="1.2"/>',
  settings:
    '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  more: '<circle cx="5" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.3" fill="currentColor" stroke="none"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  'chevron-left': '<path d="m15 18-6-6 6-6"/>',
  'chevron-right': '<path d="m9 18 6-6-6-6"/>',
  'chevron-down': '<path d="m6 9 6 6 6-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
  phone:
    '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
  chat: '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  trash:
    '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6M14 11v6"/>',
  heart:
    '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  sparkles:
    '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/><path d="M5 3v4M3 5h4M19 17v4M17 19h4"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  'arrow-right': '<path d="M5 12h14M13 6l6 6-6 6"/>',
  users:
    '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  wallet: '<path d="M20 12V8H6a2 2 0 0 1 0-4h12v4"/><path d="M4 6v12a2 2 0 0 0 2 2h14v-4"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/>',
  folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
  smartphone: '<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/><path d="M8 21h8"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>',
  moon: '<path d="M21 12.8A8.5 8.5 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  works:
    '<rect x="7" y="7" width="14" height="14" rx="2"/><path d="M3 17V5a2 2 0 0 1 2-2h12"/><path d="m21 18-4-4-6 6"/>',
  sliders:
    '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
};

/* ------------------------------ 状态与常量 ------------------------------ */

const STATUS_ORDER = ['pending', 'confirmed', 'shot', 'editing', 'delivered'];
const STATUS = {
  pending: { label: '待确认', cls: 'pending' },
  confirmed: { label: isMakeup ? '已预约' : '已定档', cls: 'confirmed' },
  shot: { label: isMakeup ? '化妆中' : '已拍摄', cls: 'shot' },
  editing: { label: isMakeup ? '已完妆' : '修图中', cls: 'editing' },
  delivered: { label: isMakeup ? '已完成' : '已交付', cls: 'delivered' },
  cancelled: { label: '已取消', cls: 'cancelled' },
};
const STATUS_FILTERS = ['all', ...STATUS_ORDER, 'cancelled'];
const PAY_LABEL = { deposit: '定金', balance: '尾款', other: '其他' };
const PAGE_TITLES = isMakeup ? MAKEUP_PAGES : { dashboard: '工作台', orders: '排单', calendar: '日历', poses: '动作库', works: '个人作品', online: '随机动作', studio: '样片工坊', recap: '交付复盘', roles: '角色库', packages: '套餐价目', clients: '客户档案', settings: '设置', more: '更多' };
const ROUTES = isMakeup ? Object.keys(MAKEUP_PAGES) : ['dashboard', 'orders', 'calendar', 'poses', 'works', 'online', 'studio', 'recap', 'roles', 'packages', 'clients', 'settings', 'more'];
const ONLINE_TAGS = ['回眸', '逆光', '氛围感', '台阶', '手部道具', '双人互动', '古风', '日系', '夜景', '海边', '咖啡店', '花束'];

/* 在线图源：三类搜索 + 分组标签（标签为通用搜索词，不复制参考 App 的角色库） */
const ONLINE_MODES = [
  { key: 'pose', label: '拍照姿势', groups: ['role', 'work', 'pose', 'action', 'prop', 'mood', 'compose', 'interact'] },
  { key: 'con', label: '漫展场照', groups: ['role', 'work', 'interact', 'prop', 'compose', 'mood', 'action'] },
  { key: 'illust', label: '角色立绘', groups: ['role', 'work', 'pose', 'mood', 'compose', 'action'] },
];
const ONLINE_GROUP_LABELS = { role: '角色', work: '作品', pose: '姿态', action: '动作', prop: '道具', mood: '气质', compose: '构图', interact: '互动' };
const ONLINE_GROUP_ITEMS = {
  pose: ['站姿', '坐姿', '单膝跪地', '蹲姿', '回眸', '侧身', '背影', '趴姿'],
  action: ['回眸', '提裙', '转身', '扶帽', '抬手', '比耶', '托腮', '持花'],
  prop: ['持剑', '拔刀', '撑伞', '持扇', '团扇', '花束', '书本', '相机'],
  mood: ['冷酷', '元气', '优雅', '可爱', '温柔', '清冷', '复古', '神秘'],
  compose: ['全身', '半身', '特写', '低机位', '高机位', '对称', '留白', '前景遮挡'],
  interact: ['单人', '双人', '群像', '牵手', '对视', '拥抱', '背靠背', '递物'],
};
const ONLINE_CHARACTER_POOL = [
  '秋山澪', '塞尔达', '温迪', '芙宁娜', '胡桃', '初音未来', '雷姆', '芙莉莲', '甘雨', '刻晴',
  '明日香', '绫波丽', '2B', '蒂法', '爱丽丝', '亚丝娜', '祢豆子', '蝴蝶忍', '薇尔莉特', '御坂美琴',
];
const ONLINE_WORK_POOL = [
  '小马宝莉', '最终幻想', '碧蓝航线', '原神', '崩坏：星穹铁道', '塞尔达传说', '明日方舟', 'Fate',
  '鬼灭之刃', 'JOJO的奇妙冒险', '初音未来', 'Re:从零开始', '葬送的芙莉莲', '尼尔：机械纪元',
  '刀剑神域', '紫罗兰永恒花园', '某科学的超电磁炮', '美少女战士', '魔卡少女樱', '原神·枫丹',
];
const DEFAULT_CATEGORIES = ['古风', 'Cos', '日系', '居家', '户外', '街拍', '棚拍', '情侣', '儿童', '商业', '其它'];
const DEFAULT_POSE_TYPES = ['站姿', '坐姿', '蹲姿', '躺姿', '回眸', '手部', '双人', '全身', '半身', '特写', '动态', '其他'];
const AI_PRESETS = {
  zhipu: { label: '智谱 GLM', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4v-flash' },
  qwen: { label: '通义千问', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-vl-max-latest' },
  gemini: { label: 'Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash' },
  siliconflow: { label: '硅基流动', baseUrl: 'https://api.siliconflow.cn/v1', model: 'Qwen/Qwen2.5-VL-32B-Instruct' },
  modelscope: { label: '魔搭 ModelScope', baseUrl: 'https://api-inference.modelscope.cn/v1', model: 'Qwen/Qwen2.5-VL-72B-Instruct' },
  groq: { label: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', model: 'meta-llama/llama-4-scout-17b-16e-instruct' },
  openrouter: { label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'google/gemini-2.5-flash' },
  doubao: { label: '豆包方舟', baseUrl: 'https://ark.cn-beijing.volces.com/api/v3', model: 'ep-在此填写推理接入点ID' },
  ollama: { label: 'Ollama 本地', baseUrl: 'http://127.0.0.1:11434/v1', model: 'qwen2.5vl:7b' },
  custom: { label: '自定义', baseUrl: '', model: '' },
};
const CUE_FIELDS = [
  { key: 'body', label: '体态', placeholder: '站/坐/蹲、重心、肩胯朝向、腿脚摆放…' },
  { key: 'hand', label: '手部道具', placeholder: '双手放在哪、是否持物/扶物/撩发…' },
  { key: 'gaze', label: '视线表情', placeholder: '看镜头、看远方、低头、情绪…' },
  { key: 'camera', label: '机位建议', placeholder: '景别、机位高低、横竖构图、光线…' },
];
const EMPTY_CUE = { body: '', hand: '', gaze: '', camera: '' };

function poseCue(p) {
  const src = (p && p.cue) || {};
  return {
    body: String(src.body || ''),
    hand: String(src.hand || ''),
    gaze: String(src.gaze || ''),
    camera: String(src.camera || ''),
  };
}

/* 手机离线 App：由 mobile/src/offline.js 在加载前注入 window.SG_MOBILE */
const IS_MOBILE_APP = !!(window.SG_MOBILE && window.SG_MOBILE.enabled);

const state = {
  data: null,
  route: parseHash(),
  lastRoute: null,
  modal: null,
  theme: (() => {
    try {
      return localStorage.getItem('gato-theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  })(),
  privacy: (() => {
    try {
      return localStorage.getItem('gato-privacy') !== '0';
    } catch {
      return true;
    }
  })(),
  pendingScroll: '',
  orderUI: { status: isMakeup ? 'all' : 'before', q: '', activity: 'all', type: isMakeup ? 'all' : savedPhotoType() },
  clientUI: { q: '' },
  workUI: { q: '', favorite: false, selecting: false, selected: [] },
  onlineUI: { q: '', mode: 'pose', charPage: 0 },
  roleUI: { q: '' },
  studio: { inited: false, template: 'row', selected: [], title: '', subtitle: '', price: '', contact: '', qr: '', packageId: '' },
  poseUI: { q: '', category: '全部', poseType: '', tag: '', favorite: false, collection: null },
  calendar: { mode: 'month', cursor: startOfMonth(new Date()), weekStart: startOfWeek(new Date()), selectedDate: todayStr() },
  upload: { files: [], kind: 'pose', category: '其它', poseType: '其他', tags: '', autoAI: false, busy: false, progress: null },
  confirmOpen: false,
  viewerBusy: false,
  sync: null,
  webInfo: null,
  update: { checking: false, error: '', web: null, apk: null, checkedAt: 0, manifest: null },
};
const makeup = createMakeupViews({
  state, esc, icon, pageHead, modalWrap, todayStr, fmtDateCN, money, centsToInput,
  maskName, maskNote, maskLocation, orderRowHTML, statuses: STATUS, getOrderById, getPose,
});

function boardSwitch() {
  return `<div class="board-switch" role="group" aria-label="接单板块">${[['photo','摄影'],['makeup','妆娘']].map(([id, label]) =>
    `<button type="button" data-action="switch-workspace" data-workspace="${id}" aria-pressed="${workspace === id}" aria-label="${label}接单">${label}<span>接单</span></button>`).join('')}</div>`;
}

async function switchWorkspace(next) {
  if (!['photo', 'makeup'].includes(next) || next === workspace || state.modal || state.confirmOpen) return;
  if (IS_MOBILE_APP) await window.SG_MOBILE.whenIdle();
  localStorage.setItem(WORKSPACE_KEY, next);
  location.reload();
}

let lastRefreshAt = 0;
let autoRefreshTimer = null;

/* ------------------------------ 数据脱敏保护 ------------------------------ */

function maskName(val) {
  const s = String(val ?? '').trim();
  if (!state.privacy || !s) return s;
  const chars = [...s];
  if (chars.length <= 1) return '*';
  if (chars.length === 2) return `${chars[0]}*`;
  return `${chars[0]}**`;
}
function maskContact(val) {
  const s = String(val ?? '').trim();
  if (!state.privacy || !s) return s;
  if (/^\d{7,15}$/.test(s)) return `${s.slice(0, 3)}****${s.slice(-4)}`;
  if (s.length <= 4) return '****';
  return `${s.slice(0, 2)}****${s.slice(-2)}`;
}
function maskLocation(val) {
  const s = String(val ?? '').trim();
  if (!state.privacy || !s) return s;
  return isMakeup ? '化妆地点（已脱敏）' : '拍摄地点（已脱敏）';
}
function maskNote(val) {
  const s = String(val ?? '').trim();
  if (!state.privacy || !s) return s;
  return '（备注内容已脱敏隐藏）';
}
function maskUrl(val) {
  const s = String(val ?? '').trim();
  if (!state.privacy || !s) return s;
  return s.replace(/(\d{1,3}\.\d{1,3})\.\d{1,3}\.\d{1,3}/g, '$1.***.***').replace(/:(\d{2,5})/g, ':****');
}
function maskPath(val) {
  const s = String(val ?? '').trim();
  if (!state.privacy || !s) return s;
  return '[本机数据目录 · 已脱敏]';
}
function togglePrivacy() {
  state.privacy = !state.privacy;
  try {
    localStorage.setItem('gato-privacy', state.privacy ? '1' : '0');
  } catch {
    /* ignore */
  }
  render();
  if (state.modal) renderModal();
  toast(state.privacy ? '已开启全局数据脱敏保护' : '已临时显示明文数据');
}

/* ------------------------------ 主题 / 导览 ------------------------------ */

function applyTheme() {
  const t = state.theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = t;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t === 'dark' ? '#1c1c1e' : '#f5f5f7');
}

function setTheme(mode) {
  const next = mode === 'dark' ? 'dark' : 'light';
  if (state.theme === next) return;
  state.theme = next;
  try {
    localStorage.setItem('gato-theme', state.theme);
  } catch {
    /* ignore */
  }
  applyTheme();
  render();
  if (state.modal) renderModal();
  toast(state.theme === 'dark' ? '已切换到 macOS 深色外观' : '已切换到 macOS 浅色外观');
}

function toggleTheme() {
  setTheme(state.theme === 'dark' ? 'light' : 'dark');
}

function onboardingDone() {
  try {
    localStorage.setItem('gato-onboarding-v1', '1');
  } catch {
    /* ignore */
  }
}

function themeGuideCardHTML() {
  const dark = state.theme === 'dark';
  const priv = state.privacy;
  return `<section class="set-card" id="appearance-section">
    <div class="set-head">
      <span class="set-icon">${icon(dark ? 'moon' : 'sun')}</span>
      <div><h2>外观、脱敏与导览</h2><p>支持 macOS 明暗外观切换与全局数据脱敏（自动隐藏客户姓名、联系方式、金额、地点及本机路径）。</p></div>
      <span class="set-state${priv ? ' on' : ''}">${priv ? '全局已脱敏' : dark ? '深色外观' : '浅色外观'}</span>
    </div>
    <div class="set-actions">
      <button type="button" class="btn ghost sm" data-action="toggle-privacy">${icon('eye')}${priv ? '脱敏保护：已开启' : '脱敏保护：已关闭'}</button>
      <button type="button" class="btn ghost sm" data-action="toggle-theme">${icon(dark ? 'sun' : 'moon')}${dark ? '切换浅色外观' : '切换深色外观'}</button>
      <button type="button" class="btn ghost sm" data-action="open-onboarding">${icon('info')}重看使用导览</button>
      <button type="button" class="btn ghost sm" data-action="open-changelog">${icon('book')}更新日志</button>
    </div>
  </section>`;
}

/* ------------------------------ 日期与金额 ------------------------------ */

function pad2(n) {
  return String(n).padStart(2, '0');
}
function ymd(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function todayStr() {
  return ymd(new Date());
}
function parseDate(s) {
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y, m - 1, d);
}
function addDays(d, n) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() + n);
  return x;
}
function startOfMonth(d) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}
function startOfWeek(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const offset = (x.getDay() + 6) % 7;
  return addDays(x, -offset);
}
function weekdayShort(dateStr) {
  return '周' + '日一二三四五六'[parseDate(dateStr).getDay()];
}
function fmtDateCN(dateStr, withWeek = true) {
  const d = parseDate(dateStr);
  return `${d.getMonth() + 1}月${d.getDate()}日${withWeek ? ' ' + weekdayShort(dateStr) : ''}`;
}
function fmtDateFull(dateStr) {
  const d = parseDate(dateStr);
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${weekdayShort(dateStr)}`;
}
function fmtMoney(cents) {
  if (state.privacy) return '****';
  const n = (Number(cents) || 0) / 100;
  if (Number.isInteger(n)) return n.toLocaleString('zh-CN');
  return n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function money(cents) {
  if (state.privacy) return '¥****';
  const val = Number(cents) || 0;
  return `${val < 0 ? '-¥' : '¥'}${fmtMoney(Math.abs(val))}`;
}
function toCents(value) {
  return Math.round((Number(value) || 0) * 100);
}
function centsToInput(cents) {
  const n = (Number(cents) || 0) / 100;
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}
function fmtDuration(min) {
  const m = Number(min) || 0;
  if (m < 60) return `${m} 分钟`;
  const h = m / 60;
  return `${Number.isInteger(h) ? h : h.toFixed(1)} 小时`;
}
function addMinutes(time, minutes) {
  const [h, m] = String(time || '').split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return time;
  let total = h * 60 + m + (Number(minutes) || 0);
  total = Math.min(total, 23 * 60 + 59);
  return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
}

/* ------------------------------ 数据辅助 ------------------------------ */

function categories() {
  return state.data?.categories?.length ? state.data.categories : DEFAULT_CATEGORIES;
}
function poseTypes() {
  return state.data?.poseTypes?.length ? state.data.poseTypes : DEFAULT_POSE_TYPES;
}
function settings() {
  return state.data?.settings || {};
}
function isLocalAIBase(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (['localhost', '127.0.0.1', '::1', '0.0.0.0'].includes(host)) return true;
    return /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host);
  } catch {
    return false;
  }
}
function aiConfigured() {
  const s = settings();
  if (!s.ai_base_url || !s.ai_model) return false;
  // 本地 / 局域网接口（如 Ollama）可以不填 API Key；公网接口需要填写 Key
  return !!s.ai_key_set || isLocalAIBase(s.ai_base_url);
}
function isWork(p) {
  return !!p && p.kind === 'work';
}
function poseLib() {
  return (state.data?.poses || []).filter((p) => !isWork(p));
}
function workLib() {
  return (state.data?.poses || []).filter((p) => isWork(p));
}
function activeWorks() {
  return workLib().filter((p) => !p.deleted);
}
function workTrashLib() {
  return workLib().filter((p) => !!p.deleted);
}
function getPose(id) {
  return state.data.poses.find((p) => p.id === Number(id)) || null;
}
function getOrderById(id) {
  return state.data.orders.find((o) => o.id === Number(id)) || null;
}
function getPackage(id) {
  return state.data.packages.find((p) => p.id === Number(id)) || null;
}
function sortOrdersAsc(list) {
  return [...list].sort((a, b) => `${a.date} ${a.startTime} ${pad2(a.id)}`.localeCompare(`${b.date} ${b.startTime} ${pad2(b.id)}`));
}
function sortOrdersDesc(list) {
  return [...list].sort((a, b) => `${b.date} ${b.startTime} ${pad2(b.id)}`.localeCompare(`${a.date} ${a.startTime} ${pad2(a.id)}`));
}
function ordersOnDate(date) {
  return sortOrdersAsc(state.data.orders.filter((o) => o.date === date && o.status !== 'cancelled'));
}
function activeOrders() {
  return state.data.orders.filter((o) => o.status !== 'cancelled');
}
function filteredPoses() {
  const f = state.poseUI;
  const q = f.q.trim().toLowerCase();
  return state.data.poses.filter((p) => {
    if (isWork(p)) return false;
    if (f.category !== '全部' && p.category !== f.category) return false;
    if (f.poseType && p.poseType !== f.poseType) return false;
    if (f.tag && !p.tags.includes(f.tag)) return false;
    if (f.favorite && !p.favorite) return false;
    if (f.collection && !p.collectionIds.includes(f.collection)) return false;
    if (q) {
      const hay = [p.title, p.category, p.poseType, p.note, ...(p.roles || []), ...p.tags].join(' ').toLowerCase();
      if (!q.split(/\s+/).every((word) => hay.includes(word))) return false;
    }
    return true;
  });
}
function inspoPoses() {
  const poses = [...poseLib()];
  poses.sort((a, b) => Number(b.favorite) - Number(a.favorite) || b.id - a.id);
  return poses.slice(0, 7);
}
function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '').split('?')[0];
  return ROUTES.includes(raw) ? raw : 'dashboard';
}

/* ------------------------------ API ------------------------------ */

async function api(url, { method = 'GET', body } = {}) {
  if (IS_MOBILE_APP) return window.SG_MOBILE.api(url, { method, body });
  const opts = { method, headers: {} };
  if (body !== undefined) {
    if (typeof body === 'string' || body instanceof Blob || body instanceof URLSearchParams || body instanceof FormData) {
      opts.body = body;
    } else {
      opts.body = JSON.stringify(body);
      opts.headers['Content-Type'] = 'application/json';
    }
  }
  let res;
  try {
    res = await fetch(isMakeup ? '/makeup' + url : url, opts);
  } catch {
    throw new Error('连接不上本地服务，请确认Gato的启动窗口还开着');
  }
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) throw new Error((data && data.error) || `请求失败（${res.status}）`);
  return data;
}

async function refresh() {
  const data = await api('/api/bootstrap');
  state.data = data;
  lastRefreshAt = Date.now();
  render();
}

async function softRefresh() {
  if (!state.data || state.modal || state.confirmOpen || state.upload.busy) return;
  if (!['dashboard', 'orders', 'calendar', 'poses', 'more', 'packages'].includes(state.route)) return;
  const ae = document.activeElement;
  if (ae && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ae.tagName)) return;
  if (Date.now() - lastRefreshAt < 1200) return;
  try {
    state.data = await api('/api/bootstrap');
    lastRefreshAt = Date.now();
    if (!state.modal) render();
  } catch {
    /* 静默失败，等下次 */
  }
}

/* ------------------------------ 提示 / 确认 ------------------------------ */

function toast(message, type = 'ok', undo = null) {
  const root = $('#toastRoot');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `${icon(type === 'error' ? 'alert' : type === 'info' ? 'info' : 'check')}<span>${esc(message)}</span>`;
  if (undo) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'link toast-undo';
    button.textContent = '撤销';
    button.onclick = () => { el.remove(); undo().catch(err => toast(err.message, 'error')); };
    el.appendChild(button);
  }
  root.appendChild(el);
  while (root.children.length > 3) root.firstElementChild.remove();
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 260);
  }, undo ? 6500 : type === 'error' ? 4200 : 2800);
}

function confirmDialog({ title = '确认操作', message = '', confirmText = '确定', cancelText = '取消', danger = false, option = '', amountCents = null } = {}) {
  return new Promise((resolve) => {
    const root = $('#confirmRoot');
    state.confirmOpen = true;
    root.style.display = 'block';
    root.innerHTML = `<div class="overlay confirm-overlay">
      <div class="modal sm confirm-modal" role="alertdialog" aria-modal="true">
        <div class="confirm-body">
          <span class="confirm-icon ${danger ? 'danger' : ''}">${icon(danger ? 'alert' : 'info')}</span>
          <h2>${esc(title)}</h2>
          ${message ? `<p>${esc(message)}</p>` : ''}
          ${state.privacy && amountCents !== null ? `<details><summary>查看本次金额</summary><p>¥${(amountCents / 100).toLocaleString('zh-CN',{minimumFractionDigits:2})}</p></details>` : ''}
          ${option ? `<label class="check-row"><input type="checkbox" data-confirm-option>${esc(option)}</label>` : ''}
        </div>
        <div class="modal-foot">
          <button type="button" class="btn ghost" data-cancel>${esc(cancelText)}</button>
          <button type="button" class="btn ${danger ? 'danger' : 'primary'}" data-confirm>${esc(confirmText)}</button>
        </div>
      </div>
    </div>`;
    const done = (val) => {
      const result = val && option ? { checked: root.querySelector('[data-confirm-option]').checked } : val;
      root.style.display = 'none';
      root.innerHTML = '';
      state.confirmOpen = false;
      document.removeEventListener('keydown', onKey, true);
      resolve(result);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        done(false);
      } else if (e.key === 'Enter' && !e.target.closest('summary, input, [data-cancel]')) {
        e.preventDefault();
        e.stopPropagation();
        done(true);
      }
    };
    root.querySelector('[data-cancel]').onclick = () => done(false);
    root.querySelector('[data-confirm]').onclick = () => done(true);
    root.querySelector('.overlay').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) done(false);
    });
    document.addEventListener('keydown', onKey, true);
    root.querySelector('[data-confirm]').focus();
  });
}

async function copyText(text) {
  if (!text) return;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      toast('已复制到剪贴板');
      return;
    }
  } catch {
    /* 使用降级方案 */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    window.__gatoAllowCopy = true;
    try {
      document.execCommand('copy');
    } finally {
      window.__gatoAllowCopy = false;
    }
    ta.remove();
    toast('已复制到剪贴板');
  } catch {
    toast('复制失败，请长按手动选择', 'error');
  }
}

/* ------------------------------ 路由与渲染 ------------------------------ */

function navigate(route, section = '') {
  if (!ROUTES.includes(route)) route = 'dashboard';
  if (route !== 'online') {
    try {
      if (onlineVoice.active || onlineVoice.loading) stopOnlineVoice();
    } catch {
      /* ignore */
    }
  }
  if (route === 'settings' && section) state.pendingScroll = section;
  if (state.route === route) {
    if (section) scrollToId(section);
    return;
  }
  location.hash = '#/' + route;
}

function scrollToId(id) {
  setTimeout(() => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 60);
}

let dockDropTimer = null;
function syncDockDroplet(prevDock, routeChanged) {
  const tray = $('.mac-dock-tray');
  if (!tray) return;
  const active = tray.querySelector('.mac-dock-item.active');
  const lead = tray.querySelector('.mac-dock-blob.lead');
  const mid = tray.querySelector('.mac-dock-blob.mid');
  const trail = tray.querySelector('.mac-dock-blob.trail');
  const pill = tray.querySelector('.mac-dock-pill');
  const ripple = tray.querySelector('.mac-dock-ripple');
  if (!active || !lead || !mid || !trail || !pill) {
    if (lead) lead.style.opacity = '0';
    if (mid) mid.style.opacity = '0';
    if (trail) trail.style.opacity = '0';
    if (pill) pill.style.opacity = '0';
    return;
  }

  const pad = 6;
  const targetX = active.offsetLeft - pad;
  const targetW = active.offsetWidth + pad * 2;
  const setPos = (el, x, w) => {
    el.style.width = `${w}px`;
    el.style.transform = `translate3d(${x}px, 0, 0)`;
    el.style.opacity = '1';
  };

  if (dockDropTimer) {
    clearTimeout(dockDropTimer);
    dockDropTimer = null;
  }

  const shouldAnimate = routeChanged && prevDock && Number.isFinite(prevDock.x) && Math.abs(prevDock.x - targetX) > 2;
  if (!shouldAnimate) {
    tray.classList.remove('is-flowing');
    lead.style.transition = 'none';
    mid.style.transition = 'none';
    trail.style.transition = 'none';
    pill.style.transition = 'none';
    setPos(lead, targetX, targetW);
    setPos(mid, targetX, targetW);
    setPos(trail, targetX, targetW);
    setPos(pill, targetX, targetW);
    return;
  }

  // Stage 1: Anchor all 3 fluid nodes & specular glass pill at the previous active icon
  lead.style.transition = 'none';
  mid.style.transition = 'none';
  trail.style.transition = 'none';
  pill.style.transition = 'none';
  setPos(lead, prevDock.x, prevDock.w);
  setPos(mid, prevDock.x, prevDock.w);
  setPos(trail, prevDock.x, prevDock.w);
  setPos(pill, prevDock.x, prevDock.w);
  if (ripple) {
    ripple.classList.remove('pop');
    ripple.style.left = `${active.offsetLeft + active.offsetWidth / 2}px`;
  }

  // Force layout reflow so browser commits starting coordinates
  void tray.offsetWidth;

  const dist = Math.abs(targetX - prevDock.x);
  const bridgeSpan = Math.min(targetW * 1.48, targetW + dist * 0.28);
  const dir = targetX > prevDock.x ? 1 : -1;
  tray.style.setProperty('--drop-dir', String(dir));
  tray.classList.add('is-flowing');

  // Stage 2: Fluid Retention (流体滞留)
  // - Lead droplet surges swiftly toward the new icon
  // - Mid bridge stretches dynamically to maintain liquid surface tension
  // - Trail anchor LINGERS at the old icon (135ms viscous retention) before snapping across & merging
  lead.style.transition = 'transform 400ms cubic-bezier(0.24, 1.32, 0.44, 1), width 320ms cubic-bezier(0.2, 0.8, 0.2, 1)';
  mid.style.transition = 'transform 540ms cubic-bezier(0.28, 1.06, 0.36, 1) 65ms, width 460ms cubic-bezier(0.25, 0.9, 0.3, 1) 40ms';
  trail.style.transition = 'transform 680ms cubic-bezier(0.46, 0.04, 0.22, 1.18) 135ms, width 520ms cubic-bezier(0.3, 0.8, 0.25, 1) 135ms';
  pill.style.transition = 'transform 480ms cubic-bezier(0.3, 1.34, 0.48, 1), width 360ms cubic-bezier(0.2, 0.8, 0.2, 1)';

  setPos(lead, targetX, targetW);
  setPos(mid, targetX, bridgeSpan);
  setPos(trail, targetX, targetW);
  setPos(pill, targetX, targetW);

  // Mid-flight snap: retract mid bridge width smoothly back to targetW as trail catches up
  setTimeout(() => {
    if (mid && tray.isConnected) {
      mid.style.width = `${targetW}px`;
    }
  }, 240);

  // Stage 3: Water-drop landing ripple & elastic icon bounce
  active.classList.remove('droplet-land');
  void active.offsetWidth;
  active.classList.add('droplet-land');
  if (ripple) {
    void ripple.offsetWidth;
    ripple.classList.add('pop');
  }

  dockDropTimer = setTimeout(() => {
    tray.classList.remove('is-flowing');
    active.classList.remove('droplet-land');
    dockDropTimer = null;
  }, 860);
}

let mobileDropTimer = null;
function syncMobileDockDroplet(prevMob, routeChanged) {
  const nav = $('.bottom-nav');
  if (!nav) return;
  const active = nav.querySelector('.bottom-link.active');
  const lead = nav.querySelector('.mob-dock-blob.lead');
  const mid = nav.querySelector('.mob-dock-blob.mid');
  const trail = nav.querySelector('.mob-dock-blob.trail');
  const pill = nav.querySelector('.mob-dock-pill');
  const ripple = nav.querySelector('.mob-dock-ripple');
  if (!active || !lead || !mid || !trail || !pill) return;

  const targetX = active.offsetLeft;
  const targetW = active.offsetWidth;
  if (!targetW) return;
  const setPos = (el, x, w) => {
    el.style.width = `${w}px`;
    el.style.transform = `translate3d(${x}px, 0, 0)`;
    el.style.opacity = '1';
  };
  if (mobileDropTimer) {
    clearTimeout(mobileDropTimer);
    mobileDropTimer = null;
  }

  const shouldAnimate = routeChanged && prevMob && Number.isFinite(prevMob.x) && Math.abs(prevMob.x - targetX) > 2;
  if (!shouldAnimate) {
    lead.style.transition = 'none';
    mid.style.transition = 'none';
    trail.style.transition = 'none';
    pill.style.transition = 'none';
    setPos(lead, targetX, targetW);
    setPos(mid, targetX, targetW);
    setPos(trail, targetX, targetW);
    setPos(pill, targetX, targetW);
    return;
  }

  lead.style.transition = 'none';
  mid.style.transition = 'none';
  trail.style.transition = 'none';
  pill.style.transition = 'none';
  setPos(lead, prevMob.x, prevMob.w);
  setPos(mid, prevMob.x, prevMob.w);
  setPos(trail, prevMob.x, prevMob.w);
  setPos(pill, prevMob.x, prevMob.w);
  if (ripple) {
    ripple.classList.remove('pop');
    ripple.style.left = `${targetX + targetW / 2}px`;
  }

  void nav.offsetWidth;
  const dist = Math.abs(targetX - prevMob.x);
  const bridgeSpan = Math.min(targetW * 1.45, targetW + dist * 0.28);

  lead.style.transition = 'transform 380ms cubic-bezier(0.24, 1.32, 0.44, 1), width 300ms ease';
  mid.style.transition = 'transform 520ms cubic-bezier(0.28, 1.06, 0.36, 1) 60ms, width 440ms ease 40ms';
  trail.style.transition = 'transform 660ms cubic-bezier(0.46, 0.04, 0.22, 1.18) 130ms, width 500ms ease 130ms';
  pill.style.transition = 'transform 460ms cubic-bezier(0.3, 1.34, 0.48, 1), width 340ms ease';

  setPos(lead, targetX, targetW);
  setPos(mid, targetX, bridgeSpan);
  setPos(trail, targetX, targetW);
  setPos(pill, targetX, targetW);

  setTimeout(() => {
    if (mid && nav.isConnected) mid.style.width = `${targetW}px`;
  }, 220);

  active.classList.remove('droplet-land');
  void active.offsetWidth;
  active.classList.add('droplet-land');
  if (ripple) {
    void ripple.offsetWidth;
    ripple.classList.add('pop');
  }
  mobileDropTimer = setTimeout(() => {
    active.classList.remove('droplet-land');
    mobileDropTimer = null;
  }, 820);
}

function render({ focus = true } = {}) {
  if (!state.data) return;
  if (state.poseUI.collection && !state.data.collections.some((c) => c.id === state.poseUI.collection)) state.poseUI.collection = null;
  const active = document.activeElement;
  const focusId = focus && active && active.id ? active.id : null;
  let selStart = null;
  let selEnd = null;
  if (focusId) {
    try {
      selStart = active.selectionStart;
      selEnd = active.selectionEnd;
    } catch {
      /* 非输入框 */
    }
  }
  const scroller = $('.main-wrap');
  const prevScrollTop = scroller ? scroller.scrollTop : 0;
  const prevScrollY = window.scrollY;
  const routeChanged = state.lastRoute !== state.route;
  if (routeChanged && state.lastRoute === 'orders') delete state.orderUI.date;

  // Capture previous Dock & Mobile Bottom-Nav active geometry before DOM re-render
  let prevDock = null;
  const oldDockActive = $('.mac-dock-tray .mac-dock-item.active');
  if (oldDockActive) {
    prevDock = { x: oldDockActive.offsetLeft - 6, w: oldDockActive.offsetWidth + 12 };
  }
  let prevMob = null;
  const oldMobActive = $('.bottom-nav .bottom-link.active');
  if (oldMobActive && oldMobActive.offsetWidth) {
    prevMob = { x: oldMobActive.offsetLeft, w: oldMobActive.offsetWidth };
  }

  $('#app').innerHTML = shellHTML();
  renderModal();
  state.lastRoute = state.route;
  syncDockDroplet(prevDock, routeChanged);
  syncMobileDockDroplet(prevMob, routeChanged);

  // 手机上周视图横向滚动：自动把「今天」或第一个有排单的日子滑到眼前
  if (state.route === 'calendar' && state.calendar.mode === 'week') {
    setTimeout(() => {
      const grid = $('.week-grid');
      if (!grid || grid.scrollWidth <= grid.clientWidth + 4) return;
      const target = grid.querySelector('.week-col.today') || grid.querySelector('.week-col.has-orders');
      if (!target) return;
      const gr = grid.getBoundingClientRect();
      const tr = target.getBoundingClientRect();
      const delta = tr.left - gr.left - 2;
      if (delta > 0) grid.scrollLeft += delta;
    }, 30);
  }

  if (routeChanged) {
    window.scrollTo(0, 0);
    const s2 = $('.main-wrap');
    if (s2) s2.scrollTop = 0;
  } else if (window.matchMedia('(max-width: 960px)').matches) {
    window.scrollTo(0, prevScrollY);
  } else {
    const s2 = $('.main-wrap');
    if (s2) s2.scrollTop = prevScrollTop;
  }

  if (focusId) {
    const el = document.getElementById(focusId);
    if (el && typeof el.focus === 'function') {
      el.focus({ preventScroll: true });
      if (selStart !== null) {
        try {
          el.setSelectionRange(selStart, selEnd);
        } catch {
          /* ignore */
        }
      }
    }
  }

  if (state.route === 'settings') renderQR();
  if (state.route === 'studio') setTimeout(() => scheduleStudioPreview(), 20);

  if (state.pendingScroll) {
    const target = state.pendingScroll;
    state.pendingScroll = '';
    scrollToId(target);
  }

  document.title = state.route === 'dashboard' ? 'Gato · 摄影工作台' : `${PAGE_TITLES[state.route] || 'Gato'} · Gato`;
}

function shellHTML() {
  const route = state.route;
  const s = settings();
  const pendingCount = state.data.orders.filter((o) => o.status === 'pending').length;
  const poseCount = poseLib().length;
  const workCount = activeWorks().length;
  const aiReady = aiConfigured();
  const dark = state.theme === 'dark';

  const navGroups = isMakeup ? [
    { label: '约妆安排', items: [{route:'dashboard', label:'工作台', icon:'home'}, {route:'orders', label:'约妆', icon:'book', badge:pendingCount}, {route:'calendar', label:'日历', icon:'calendar'}] },
    { label: '妆造', items: [{route:'poses', label:'妆面参考', icon:'image', count:poseCount}, {route:'works', label:'妆造案例', icon:'works', count:workCount}] },
    { label: '经营', items: [{route:'packages', label:'妆造项目', icon:'tag'}, {route:'clients', label:'客户档案', icon:'users'}, {route:'settings', label:'设置', icon:'settings'}] },
  ] : [
    {
      label: '日程排期',
      items: [
        { route: 'dashboard', label: '工作台', icon: 'home' },
        { route: 'orders', label: '排单', icon: 'book', badge: pendingCount, badgeAccent: true },
        { route: 'calendar', label: '日历', icon: 'calendar' },
      ],
    },
    {
      label: '视觉资产',
      items: [
        { route: 'poses', label: '动作库', icon: 'image', count: poseCount },
        { route: 'online', label: '随机动作', icon: 'search' },
        { route: 'roles', label: '角色库', icon: 'users' },
        { route: 'works', label: '个人作品', icon: 'works', count: workCount },
      ],
    },
    {
      label: '工坊经营',
      items: [
        { route: 'studio', label: '样片工坊', icon: 'aperture' },
        { route: 'recap', label: '交付复盘', icon: 'eye' },
        { route: 'clients', label: '客户档案', icon: 'users' },
        { route: 'packages', label: '套餐价目', icon: 'tag' },
      ],
    },
    {
      label: '系统',
      items: [
        { route: 'more', label: '更多工具', icon: 'more' },
        { route: 'settings', label: '设置', icon: 'settings' },
      ],
    },
  ];

  const currentGroup = navGroups.find((g) => g.items.some((it) => it.route === route))?.label || '工作台';

  const sideNav = navGroups
    .map(
      (g) => `<div class="side-group">
        <div class="side-group-label">${g.label}</div>
        ${g.items
          .map(
            (it) => `<a href="#/${it.route}" class="side-link${route === it.route ? ' active' : ''}" data-action="nav" data-route="${it.route}">
              ${icon(it.icon)}<span>${it.label}</span>${
                it.badge
                  ? `<em class="nav-badge${it.badgeAccent ? ' accent' : ''}">${it.badge}</em>`
                  : it.count
                    ? `<em class="nav-count">${it.count}</em>`
                    : ''
              }
            </a>`,
          )
          .join('')}
      </div>`,
    )
    .join('');

  const bottomItems = [
    { route: 'dashboard', label: '工作台', icon: 'home' },
    { route: 'orders', label: isMakeup ? '约妆' : '排单', icon: 'book', badge: pendingCount, also: ['calendar'] },
    { route: isMakeup ? 'poses' : 'online', label: isMakeup ? '妆面' : '动作', icon: 'image', also: isMakeup ? ['works'] : ['poses', 'roles'] },
    { route: 'more', label: '更多', icon: 'more' },
  ];
  const bottomNav = bottomItems
    .map((it) => {
      const active = route === it.route || (it.also || []).includes(route) || (it.route === 'more' && !(isMakeup && route === 'works') && ['works', 'packages', 'settings', 'clients', 'studio', 'recap'].includes(route));
      return `<a href="#/${it.route}" class="bottom-link${active ? ' active' : ''}" data-action="nav" data-route="${it.route}">
        <span class="bottom-ico">${icon(it.icon)}${it.badge ? `<em class="bottom-badge">${it.badge}</em>` : ''}</span><span>${it.label}</span>
      </a>`;
    })
    .join('');
  const shootCandidate = pickShootOrder();
  const todayText = fmtDateCN(todayStr(), true);

  return `
  <aside class="sidebar">
    <div class="side-top">
      <div class="mac-window-bar" aria-hidden="true">
        <span class="mac-lights"><i class="mac-dot close"></i><i class="mac-dot min"></i><i class="mac-dot max"></i></span>
        <span class="mac-ver">v${esc(state.data?.info?.version || '2.7.0')}</span>
      </div>
      <div class="board-brand-row"><a class="brand" href="#/dashboard" data-action="nav" data-route="dashboard">
        <span class="brand-mark">${icon('aperture')}</span>
        <span class="brand-text"><strong>Gato</strong><em>${isMakeup ? 'Makeup Studio' : 'Photo Studio'}</em></span>
      </a>${route === 'dashboard' ? boardSwitch() : ''}</div>
      <button type="button" class="side-cmd-btn" data-action="open-command" aria-label="Spotlight 快速搜索">
        ${icon('search')}
        <span>搜索</span>
        <kbd>⌘K</kbd>
      </button>
    </div>
    <nav class="side-nav" aria-label="主导航">${sideNav}</nav>
    <div class="side-foot">
      ${(IS_MOBILE_APP || isMakeup) ? '' : `<a class="ai-card" href="#/settings" data-action="nav" data-route="settings">
        <span class="ai-dot${aiReady ? ' on' : ''}"></span>
        <span class="ai-card-text"><strong>AI 自动打标</strong><em>${aiReady ? (s.ai_enabled ? '已开启 · 自动识别' : '已配置 · 待开启') : '未配置 · 点击设置'}</em></span>
        ${icon('arrow-right', 'ai-arrow')}
      </a>`}
      <div class="side-theme-switch" role="group" aria-label="主题切换">
        <button type="button" class="theme-seg${!dark ? ' on' : ''}" data-action="set-theme" data-theme="light">${icon('sun')}<span>浅色</span></button>
        <button type="button" class="theme-seg${dark ? ' on' : ''}" data-action="set-theme" data-theme="dark">${icon('moon')}<span>深色</span></button>
      </div>
    </div>
  </aside>
  <div class="main-wrap">
    <header class="desktop-topbar">
      <div class="topbar-left">
        <span class="topbar-crumb">${esc(currentGroup)}</span>
        <span class="topbar-sep">/</span>
        <strong class="topbar-page">${esc(PAGE_TITLES[route] || '工作台')}</strong>
        <span class="topbar-date">${esc(todayText)}</span>
      </div>
      <div class="topbar-right">
        <button type="button" class="topbar-cmd" data-action="open-command" title="全局命令面板 (⌘K / Ctrl+K)">
          ${icon('search')}<span>${isMakeup ? '搜索约妆、客户、妆面…' : '搜索排单、客户、动作…'}</span><kbd>⌘K</kbd>
        </button>
        <button type="button" class="topbar-privacy${state.privacy ? ' on' : ''}" data-action="toggle-privacy" title="${state.privacy ? '全局数据已脱敏，点击临时显示明文' : '当前显示明文，点击开启全局脱敏'}">
          ${icon('eye')}<span>${state.privacy ? '已脱敏' : '明文'}</span>
        </button>
        <button type="button" class="btn primary sm topbar-new" data-action="new-order">${icon('plus')}<span>${isMakeup ? '新增约妆' : '新增排单'}</span></button>
        <button type="button" class="icon-btn sm topbar-icon" data-action="toggle-theme" aria-label="切换明暗主题" title="${dark ? '切换到浅色模式' : '切换到深色模式'}">${icon(dark ? 'sun' : 'moon')}</button>
        <button type="button" class="icon-btn sm topbar-icon" data-action="open-help" aria-label="使用帮助" title="使用帮助">${icon('info')}</button>
      </div>
    </header>
    <header class="mobile-top">
      <a class="mobile-brand" href="#/dashboard" data-action="nav" data-route="dashboard">
        <span class="brand-mark sm">${icon('aperture')}<i class="brand-dawn-dot"></i></span><strong>Gato</strong>
      </a>
      ${route === 'dashboard' ? boardSwitch() : `<span class="mobile-top-title">${PAGE_TITLES[route] || ''}</span>`}
      <div class="mobile-top-actions">
        <button type="button" class="icon-btn sm${state.privacy ? ' is-priv' : ''}" data-action="toggle-privacy" aria-label="切换脱敏">${icon('eye')}</button>
        <button type="button" class="icon-btn sm" data-action="open-command" aria-label="搜索">${icon('search')}</button>
        <button type="button" class="icon-btn sm" data-action="toggle-theme" aria-label="切换主题">${icon(dark ? 'sun' : 'moon')}</button>
        <button type="button" class="icon-btn sm" data-action="nav" data-route="settings" aria-label="设置">${icon('settings')}</button>
      </div>
    </header>
    <main class="view">${viewHTML()}</main>
  </div>
  <svg class="mac-dock-svg-defs" aria-hidden="true" focusable="false">
    <defs>
      <filter id="macDockGoo" x="-20%" y="-40%" width="140%" height="180%">
        <feGaussianBlur in="SourceGraphic" stdDeviation="6.5" result="blur" />
        <feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 24 -9" result="goo" />
        <feComposite in="SourceGraphic" in2="goo" operator="atop" />
      </filter>
    </defs>
  </svg>
  <nav class="mac-dock" aria-label="macOS 快捷程序坞">
    <div class="mac-dock-tray">
      <div class="mac-dock-goo" aria-hidden="true">
        <span class="mac-dock-blob lead"></span>
        <span class="mac-dock-blob mid"></span>
        <span class="mac-dock-blob trail"></span>
      </div>
      <span class="mac-dock-pill" aria-hidden="true"></span>
      <span class="mac-dock-ripple" aria-hidden="true"></span>
      ${[
        { route: 'dashboard', label: '工作台', icon: 'home', tone: 'blue', tip: '工作台 · 概览与档期' },
        { route: 'orders', label: isMakeup ? '约妆' : '排单', icon: 'book', tone: 'indigo', badge: pendingCount, also: ['calendar'], tip: isMakeup ? '约妆与日历' : '排单 · 含日历视图' },
        { route: isMakeup ? 'poses' : 'online', label: isMakeup ? '妆面' : '动作', icon: 'image', tone: 'rose', also: isMakeup ? ['works'] : ['poses', 'roles'], tip: isMakeup ? '妆面参考与妆造案例' : '动作 · 动作库 / 随机 / 角色' },
        { route: 'more', label: '更多', icon: 'more', tone: 'steel', also: isMakeup ? ['packages','settings','clients'] : ['works','packages','settings','clients','studio','recap'], tip: isMakeup ? '更多妆造工具' : '更多 · 作品 / 工坊 / 复盘 / 客户 / 设置' },
      ]
        .map((d) => {
          const isAct = route === d.route || (d.also || []).includes(route);
          return `<a href="#/${d.route}" class="mac-dock-item${isAct ? ' active' : ''}" data-action="nav" data-route="${d.route}" data-tip="${d.tip}" aria-label="${d.label}">
            <span class="mac-dock-ico tone-${d.tone}">${icon(d.icon)}${d.badge ? `<em class="mac-dock-badge">${d.badge}</em>` : ''}</span>
            <span class="mac-dock-label">${d.label}</span>
            <i class="mac-dock-dot"></i>
          </a>`;
        })
        .join('')}
    </div>
  </nav>
  <nav class="bottom-nav" aria-label="底部导航">
    <div class="mob-dock-goo" aria-hidden="true">
      <span class="mob-dock-blob lead"></span>
      <span class="mob-dock-blob mid"></span>
      <span class="mob-dock-blob trail"></span>
    </div>
    <span class="mob-dock-pill" aria-hidden="true"></span>
    <span class="mob-dock-ripple" aria-hidden="true"></span>
    ${bottomNav}
  </nav>
  ${shootCandidate && route !== 'settings' ? `<button type="button" class="shoot-fab" data-action="open-shoot" data-id="${shootCandidate.id}" aria-label="${isMakeup ? '开始化妆' : '现在拍'}：${esc(maskName(shootCandidate.clientName))}"><span class="shoot-fab-ico">${icon('aperture')}</span><span>${isMakeup ? '开始化妆' : '现在拍'}</span></button>` : ''}`;
}

/* ------------------------------ 手机 App：同步状态 UI ------------------------------ */

function syncChipInfo() {
  const st = state.sync || (IS_MOBILE_APP ? window.SG_MOBILE.getStatus() : null) || {};
  const mode = st.mode || 'unknown';
  if (st.syncing && mode !== 'offline') return { cls: 'syncing', text: '同步中…' };
  if (mode === 'online') return { cls: 'online', text: st.pending ? `同步中 · ${st.pending}` : '已同步' };
  if (mode === 'offline') return { cls: 'offline', text: st.pending ? `离线 · ${st.pending} 待同步` : '离线' };
  if (mode === 'unpaired') return { cls: 'unpaired', text: '未连接电脑' };
  if (mode === 'unknown') return { cls: st.syncing ? 'syncing' : 'offline', text: st.syncing ? '连接中…' : '连接中' };
  return { cls: 'offline', text: '离线' };
}
function syncChipClass() {
  return syncChipInfo().cls;
}
function syncChipHTML() {
  return `<span class="sync-dot"></span><span>${esc(syncChipInfo().text)}</span>`;
}
function fmtSyncTime(ts) {
  if (!ts) return '还未同步';
  const d = new Date(ts);
  const now = new Date();
  const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  const hm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  return sameDay ? `今天 ${hm}` : `${d.getMonth() + 1}月${d.getDate()}日 ${hm}`;
}
function paintMobileSyncUI() {
  if (!IS_MOBILE_APP) return;
  const chip = $('#mobileSyncChip');
  if (chip) {
    const info = syncChipInfo();
    chip.className = `mobile-sync ${info.cls}`;
    chip.innerHTML = syncChipHTML();
  }
  const st = state.sync || window.SG_MOBILE.getStatus();
  const info = syncChipInfo();
  const pill = $('#syncStatusPill');
  if (pill) {
    pill.textContent = info.text;
    pill.className = `set-state${info.cls === 'online' ? ' on' : ''}`;
  }
  const last = $('#syncLastText');
  if (last) last.textContent = fmtSyncTime(st.lastSyncAt);
  const pend = $('#syncPendingText');
  if (pend) pend.textContent = `${st.pending || 0} 项`;
  const errEl = $('#syncErrorText');
  if (errEl) {
    errEl.textContent = st.lastError || '';
    errEl.style.display = st.lastError ? 'block' : 'none';
  }
}
function handleMobileStatus(st) {
  const prev = state.sync || {};
  state.sync = st;
  paintMobileSyncUI();
  if (!state.data) return;
  if (prev.mode && prev.mode !== st.mode) {
    if (st.mode === 'online') toast('已连接电脑，数据同步完成', 'ok');
    else if (st.mode === 'offline') toast(st.pending ? `当前离线，${st.pending} 项改动会先存在手机里` : '当前离线，改动会先存在手机里，连上电脑后自动同步', 'info');
  }
}
function remapAppIds(idMap) {
  if (!idMap) return;
  const map = (type, id) => {
    const n = Number(id);
    if (!(n < 0)) return id;
    const v = idMap[type] && idMap[type][n];
    return v === undefined ? id : v;
  };
  if (state.poseUI && state.poseUI.collection) {
    const n = map('collection', state.poseUI.collection);
    if (n !== state.poseUI.collection) state.poseUI.collection = n;
  }
}
function handleMobileSynced(idMap, info) {
  remapAppIds(idMap);
  state.sync = window.SG_MOBILE.getStatus();
  paintMobileSyncUI();
  const ae = document.activeElement;
  const typing = ae && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ae.tagName);
  if (state.route === 'settings' && typing) {
    api('/api/bootstrap')
      .then((data) => {
        state.data = data;
        paintMobileSyncUI();
      })
      .catch(() => {});
  } else {
    api('/api/bootstrap')
      .then((data) => {
        state.data = data;
        render();
      })
      .catch(() => {});
  }
  if (info && info.conflicts) toast(`已同步，但有 ${info.conflicts} 项改动因电脑端数据变化未能合并`, 'info');
}

async function handleMobileBackupImport(file) {
  if (!IS_MOBILE_APP || !file) return;
  let info;
  try {
    info = await window.SG_MOBILE.prepareBackupImport(file);
  } catch (err) {
    toast(err.message || '备份文件无法读取', 'error');
    return;
  }
  let when = '未知时间';
  if (info.createdAt) {
    const d = new Date(info.createdAt);
    if (!Number.isNaN(d.getTime())) when = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }
  const parts = [`${info.orders} 条预约`, `${info.poses} 项素材`, `${info.images} 张图片`];
  if (info.pending) parts.push(`${info.pending} 项未同步改动`);
  const ok = await confirmDialog({
    title: '恢复手机本地备份？',
    message: `备份时间 ${when}，包含 ${parts.join('、')}。${info.legacy ? '这是旧版摄影备份，仅恢复摄影板块。' : '确认后将同时恢复摄影和妆娘两个板块。' }`,
    confirmText: '恢复备份',
    danger: true,
  });
  if (!ok) {
    window.SG_MOBILE.discardBackupImport();
    return;
  }
  try {
    await window.SG_MOBILE.applyBackupImport();
  } catch (err) {
    window.SG_MOBILE.discardBackupImport();
    toast(err.message || '恢复备份失败', 'error');
  }
}

/* ------------------------------ 手机 App：应用内更新（界面热更新 + APK 更新） ------------------------------ */

function hasUpdateBridge() {
  return !!(
    IS_MOBILE_APP &&
    window.GatoNative &&
    typeof window.GatoNative.applyWebUpdate === 'function' &&
    typeof window.GatoNative.getAppVersion === 'function'
  );
}

function nativeAppInfo() {
  if (IS_MOBILE_APP && window.GatoNative && typeof window.GatoNative.getAppVersion === 'function') {
    try {
      const o = JSON.parse(String(window.GatoNative.getAppVersion() || '{}'));
      if (o && Number(o.versionCode) > 0) return { versionName: String(o.versionName || ''), versionCode: Number(o.versionCode) };
    } catch {
      /* ignore */
    }
  }
  const w = state.webInfo || {};
  return { versionName: String(w.version || ''), versionCode: Number(w.webVersionCode) || 0 };
}

function webVersionInfo() {
  const w = state.webInfo || {};
  return { version: String(w.version || ''), versionCode: Number(w.webVersionCode) || 0, builtAt: String(w.builtAt || '') };
}

function cloudUpdateBase() {
  let base = '';
  try {
    base = localStorage.getItem('gato-cloud-update-base') || '';
  } catch {
    base = '';
  }
  if (!base && window.SG_CLOUD_UPDATE_BASE) base = String(window.SG_CLOUD_UPDATE_BASE);
  if (!base && state.webInfo && state.webInfo.cloudUpdateBase) base = String(state.webInfo.cloudUpdateBase);
  return String(base || '').trim().replace(/\/+$/, '');
}

function pcUpdateBase() {
  return (IS_MOBILE_APP && window.SG_MOBILE && window.SG_MOBILE.getServer && window.SG_MOBILE.getServer()) || '';
}

function updateSourceUrl() {
  return cloudUpdateBase() || pcUpdateBase();
}

function cloudUpdateInputValue() {
  try {
    return localStorage.getItem('gato-cloud-update-base') || '';
  } catch {
    return '';
  }
}

function resolveUpdateUrl(base, path) {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  return String(base || '').replace(/\/+$/, '') + (String(path).startsWith('/') ? path : '/' + path);
}

async function loadWebInfo(force = false) {
  if (state.webInfo && !force) return state.webInfo;
  try {
    const res = await fetch('build-info.json', { cache: 'no-store' });
    if (res.ok) state.webInfo = await res.json();
  } catch {
    /* 读取不到就沿用现有信息 */
  }
  return state.webInfo || {};
}

async function fetchUpdateJson(url, timeout = 7000) {
  const native = IS_MOBILE_APP && window.GatoNative && typeof window.GatoNative.fetchText === 'function' ? window.GatoNative : null;
  if (native) {
    let text = '';
    try {
      text = String(native.fetchText(url) || '');
    } catch (err) {
      throw new Error(`更新清单获取失败：${err?.message || '网络错误'}`);
    }
    try {
      return JSON.parse(text);
    } catch {
      throw new Error('更新清单格式不正确');
    }
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, { cache: 'no-store', signal: ctrl.signal });
    const text = await res.text();
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error('更新清单格式不正确');
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

function updateStateText() {
  const u = state.update || {};
  if (u.checking) return '检查中…';
  if (u.error) return '检查失败';
  if (u.web) return '有界面更新';
  if (u.apk) return '有新版 App';
  if (u.checkedAt) return '已是最新';
  return '未检查';
}

function updateCardBodyHTML() {
  const u = state.update || {};
  const n = nativeAppInfo();
  const w = webVersionInfo();
  const cloud = !!cloudUpdateBase();
  const bridge = hasUpdateBridge();
  let html = `<div class="sync-info">
        <p><span>App 版本</span><b>v${esc(n.versionName || '—')}${n.versionCode ? `（${n.versionCode}）` : ''}</b></p>
        <p><span>界面版本</span><b>v${esc(w.version || '—')}${w.versionCode ? `（${w.versionCode}）` : ''}</b></p>
        <p><span>更新来源</span><b>${cloud ? '云端更新（GitHub Releases）' : '电脑端（兜底）'}</b></p>
        <p><span>上次检查</span><b>${u.checkedAt ? esc(fmtSyncTime(u.checkedAt)) : '尚未检查'}</b></p>
      </div>`;
  if (!bridge) {
    html += `<p class="hint" style="margin-top:0">当前不在 Gato App 内（或 App 版本较旧），不能使用应用内更新；请安装新版 APK。</p>`;
  }
  if (u.error) html += `<p class="sync-error" style="display:block">${esc(u.error)}</p>`;
  if (u.web) {
    html += `<div class="update-box">
        <div class="update-title">发现界面热更新 <em>v${esc(u.web.versionName || '')}</em></div>
        ${u.web.notes ? `<p>${esc(u.web.notes)}</p>` : ''}
        <p class="hint">只替换界面文件（JS/CSS/页面），不需要重新安装，也不会动你的数据；应用后界面会自动重载。</p>
        <button type="button" class="btn primary sm" data-action="mobile-apply-web-update"${bridge ? '' : ' disabled'}>${icon('refresh')}应用界面热更新</button>
      </div>`;
  }
  if (u.apk) {
    html += `<div class="update-box">
        <div class="update-title">发现新版 App <em>v${esc(u.apk.versionName || '')}${u.apk.versionCode ? `（${u.apk.versionCode}）` : ''}</em></div>
        ${u.apk.notes ? `<p>${esc(u.apk.notes)}</p>` : ''}
        <p class="hint">会从云端下载安装包并交给系统安装器；首次可能需要允许 Gato「安装未知应用」。无需连接电脑。</p>
        <button type="button" class="btn primary sm" data-action="mobile-install-update"${bridge ? '' : ' disabled'}>${icon('download')}下载并安装新版</button>
      </div>`;
  }
  if (!u.web && !u.apk && u.checkedAt && !u.error) html += `<p class="hint" style="margin-top:0">已是最新版本。</p>`;
  return html;
}

function paintMobileUpdateUI() {
  if (!IS_MOBILE_APP) return;
  const body = $('#mobileUpdateBody');
  if (body) body.innerHTML = updateCardBodyHTML();
  const pill = $('#updateStatePill');
  if (pill) {
    const txt = updateStateText();
    pill.textContent = txt;
    pill.className = `set-state${state.update.web || state.update.apk ? ' on' : ''}`;
  }
}

async function applyWebUpdate({ auto = false } = {}) {
  const u = state.update;
  const w = u.web;
  if (!w) {
    if (!auto) toast('没有待应用的界面更新', 'info');
    return;
  }
  if (!hasUpdateBridge()) {
    if (!auto) toast('当前环境不支持应用内热更新，请安装新版 APK', 'error');
    return;
  }
  try {
    if (!auto) toast(`正在下载并应用界面热更新 v${w.versionName || ''}…`, 'info');
    else toast('发现界面热更新，正在应用…', 'info');
    const resText = String(window.GatoNative.applyWebUpdate(w.url, w.sha256 || '', Number(w.versionCode) || 0) || '');
    let res;
    try {
      res = JSON.parse(resText);
    } catch {
      res = { ok: false, error: '更新返回内容不正确' };
    }
    if (!res || !res.ok) throw new Error((res && res.error) || '应用热更新失败');
    u.web = null;
    u.error = '';
    try {
      sessionStorage.setItem('gato-hot-applied', JSON.stringify({ version: w.versionName || '', versionCode: w.versionCode }));
    } catch {
      /* ignore */
    }
    paintMobileUpdateUI();
    setTimeout(() => window.location.reload(), 250);
  } catch (err) {
    u.error = err.message || '应用热更新失败';
    paintMobileUpdateUI();
    toast(auto ? `${u.error}，继续使用当前界面` : u.error, 'error');
  }
}

async function checkForUpdates({ auto = false } = {}) {
  if (!IS_MOBILE_APP) return;
  const u = state.update;
  if (u.checking) return;
  const cloudBase = cloudUpdateBase();
  const pcBase = pcUpdateBase();
  const sources = [];
  if (cloudBase) sources.push({ base: cloudBase, manifest: `${cloudBase}/manifest.json?ts=${Date.now()}` });
  if (pcBase && pcBase !== cloudBase) sources.push({ base: pcBase, manifest: `${pcBase}/update/manifest.json` });
  if (!sources.length) {
    if (!auto) {
      u.error = '当前没有可用的更新地址，请安装新版 APK 或连接电脑';
      paintMobileUpdateUI();
      toast(u.error, 'info');
    }
    return;
  }
  if (auto && !hasUpdateBridge()) return;
  u.checking = true;
  u.error = '';
  paintMobileUpdateUI();
  try {
    await loadWebInfo();
    let manifest = null;
    let usedBase = '';
    let lastErr = null;
    for (const s of sources) {
      try {
        const m = await fetchUpdateJson(s.manifest, 7000);
        if (!m || m.app !== 'shiguang-studio' || !m.apk || !m.web) throw new Error('更新地址没有提供有效的更新清单');
        manifest = m;
        usedBase = s.base;
        break;
      } catch (err) {
        lastErr = err;
      }
    }
    if (!manifest) throw lastErr || new Error('更新地址没有提供有效的更新清单');
    const webNow = webVersionInfo();
    const appNow = nativeAppInfo();
    const webCode = Number(manifest.web.versionCode) || 0;
    const apkCode = Number(manifest.apk.versionCode) || 0;
    u.manifest = manifest;
    u.checkedAt = Date.now();
    u.web =
      webCode > webNow.versionCode
        ? {
            versionName: String(manifest.web.versionName || ''),
            versionCode: webCode,
            url: resolveUpdateUrl(usedBase, manifest.web.url),
            sha256: String(manifest.web.sha256 || ''),
            size: Number(manifest.web.size) || 0,
            notes: String(manifest.web.notes || ''),
          }
        : null;
    u.apk =
      apkCode > appNow.versionCode
        ? {
            versionName: String(manifest.apk.versionName || ''),
            versionCode: apkCode,
            url: resolveUpdateUrl(usedBase, manifest.apk.url),
            sha256: String(manifest.apk.sha256 || ''),
            size: Number(manifest.apk.size) || 0,
            notes: String(manifest.apk.notes || ''),
          }
        : null;
    u.checking = false;
    u.error = '';
    paintMobileUpdateUI();
    if (auto) {
      promptAppUpdate();
      return;
    }
    if (u.web) toast(`发现界面热更新 v${u.web.versionName || ''}，可在 设置 → 应用更新 中应用`, 'info');
    else if (u.apk) toast(`发现新版 App v${u.apk.versionName || ''}，可在 设置 → 应用更新 中安装`, 'info');
    else toast('当前已是最新版本', 'ok');
  } catch (err) {
    u.checking = false;
    const notPublished = err && err.message === 'HTTP 404';
    if (notPublished) {
      u.checkedAt = Date.now();
      u.error = auto ? '' : '电脑端还没有发布更新清单';
      paintMobileUpdateUI();
      if (!auto) toast(u.error, 'info');
      return;
    }
    u.error = err && err.name === 'AbortError' ? '连接电脑超时，请确认电脑端正在运行后重试' : err.message || '检查更新失败';
    paintMobileUpdateUI();
    if (!auto) toast(u.error, 'error');
  }
}

function updatePromptModalHTML(m) {
  const useApk = !!m.apk;
  const target = useApk ? m.apk : m.web;
  if (!target) return '';
  const title = useApk ? `发现新版 App v${target.versionName || ''}` : `发现界面更新 v${target.versionName || ''}`;
  const notes = String(target.notes || '').trim();
  const size = Number(target.size) || 0;
  const sub = useApk
    ? '下载完成后按系统提示安装，数据不会丢失；新版 App 已包含最新界面。'
    : '界面热更新不需要重装，也不会动你的数据；下载完成后界面会自动重载。';
  const sizeText = size > 0 ? `更新包大小约 ${(size / 1048576).toFixed(1)} MB，` : '';
  const inner = `<div class="modal-head">
      <div><p class="eyebrow">UPDATE AVAILABLE</p><h2>${esc(title)}</h2><p class="modal-sub">${esc(sub)}</p></div>
    </div>
    <div class="modal-body">
      ${notes ? `<div class="update-prompt-notes">${esc(notes)}</div>` : ''}
      <p class="hint" style="margin-top:12px">${sizeText}下载时会显示进度（已下载大小、总大小、百分比），完成后按提示继续。</p>
    </div>
    <div class="modal-foot">
      <button type="button" class="btn ghost" data-action="update-later">暂不更新</button>
      <button type="button" class="btn primary" data-action="update-now">${icon('download')}${useApk ? '立即下载安装' : '立即更新'}</button>
    </div>`;
  return modalWrap(inner, 'sm');
}

function promptAppUpdate() {
  const u = state.update || {};
  if (!u.web && !u.apk) return;
  if (state.modal || state.confirmOpen) return;
  const key = `${u.web ? u.web.versionCode : 0}:${u.apk ? u.apk.versionCode : 0}`;
  try {
    if (sessionStorage.getItem('gato-update-dismissed') === key) return;
  } catch {
    /* ignore */
  }
  state.modal = { type: 'updatePrompt', web: u.web, apk: u.apk, key };
  renderModal();
}

function dismissUpdatePrompt() {
  const m = state.modal;
  if (m && m.type === 'updatePrompt') {
    try {
      if (m.key) sessionStorage.setItem('gato-update-dismissed', m.key);
    } catch {
      /* ignore */
    }
  }
  closeModal();
}

async function installApkUpdate() {
  const a = state.update.apk;
  if (!a) return;
  if (!IS_MOBILE_APP || !window.GatoNative || typeof window.GatoNative.downloadAndInstallApk !== 'function') {
    toast('当前 App 版本不支持应用内安装更新，请手动下载安装包', 'error');
    return;
  }
  const btn = document.querySelector('#mobileUpdateBody [data-action="mobile-install-update"]');
  const old = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> 下载安装包…';
  }
  try {
    const resText = String(window.GatoNative.downloadAndInstallApk(a.url, a.sha256 || '') || '');
    let res;
    try {
      res = JSON.parse(resText);
    } catch {
      res = { ok: false, error: '返回内容不正确' };
    }
    if (res && res.ok) toast('安装包已下载，请按系统提示完成安装', 'ok');
    else if (res && res.needPermission) toast('请允许 Gato「安装未知应用」，授权后回来再点一次「下载并安装新版」', 'info');
    else throw new Error((res && res.error) || '下载更新失败');
  } catch (err) {
    toast(err.message || '下载更新失败', 'error');
  } finally {
    if (btn && document.body.contains(btn)) {
      btn.disabled = false;
      btn.innerHTML = old;
    }
  }
}

function maybeAutoCheckUpdates() {
  if (!IS_MOBILE_APP || !hasUpdateBridge()) return;
  if (!updateSourceUrl()) return;
  setTimeout(() => {
    if (state.modal || state.confirmOpen || document.hidden) return;
    checkForUpdates({ auto: true }).catch(() => {});
  }, 1200);
}

function viewHTML() {
  switch (state.route) {
    case 'orders':
      return ordersHTML();
    case 'calendar':
      return calendarHTML();
    case 'poses':
      return isMakeup ? makeup.gallery() : posesHTML();
    case 'works':
      return isMakeup ? makeup.gallery() : worksHTML();
    case 'online':
      return onlineHTML();
    case 'studio':
      return studioHTML();
    case 'recap':
      return recapHTML();
    case 'roles':
      return rolesHTML();
    case 'packages':
      return packagesHTML();
    case 'clients':
      return clientsHTML();
    case 'settings':
      return settingsHTML();
    case 'more':
      return isMakeup ? makeup.more() : moreHTML();
    default:
      return isMakeup ? makeup.dashboard() : dashboardHTML();
  }
}

function pageHead({ eyebrow, title, sub = '', actions = '' }) {
  return `<header class="page-head">
    <div class="page-head-text">${eyebrow ? `<p class="eyebrow">${esc(eyebrow)}</p>` : ''}<h1>${esc(title)}</h1>${sub ? `<p class="page-sub">${esc(sub)}</p>` : ''}</div>
    ${actions ? `<div class="head-actions">${actions}</div>` : ''}
  </header>`;
}
function statusPill(status) {
  const s = STATUS[status] || STATUS.pending;
  return `<span class="status-pill ${s.cls}"><i></i>${s.label}</span>`;
}

/* ------------------------------ 工作台 ------------------------------ */

function dashboardHTML() {
  const d = state.data;
  const orders = d.orders;
  const now = new Date();
  const today = todayStr();
  const monthKey = today.slice(0, 7);
  const hour = now.getHours();
  const greeting = hour < 5 ? '夜深了' : hour < 9 ? '早上好' : hour < 12 ? '上午好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好';

  const todayOrders = sortOrdersAsc(orders.filter((o) => o.date === today && o.status !== 'cancelled'));
  const upcomingAll = sortOrdersAsc(orders.filter((o) => o.status !== 'cancelled' && o.status !== 'delivered' && o.date >= today));
  const upcoming = upcomingAll.slice(0, 5);
  const focusOrder = todayOrders[0] || upcoming[0] || null;
  const monthOrders = orders.filter((o) => o.status !== 'cancelled' && o.date.startsWith(monthKey));
  const monthDelivered = orders.filter((o) => o.status === 'delivered' && o.date.startsWith(monthKey)).length;
  const monthIncome = incomeByMonth(orders).get(monthKey) || { count: 0, cents: 0 };
  const outstandingOrders = activeOrders().filter((o) => o.balanceCents > 0);
  const outstanding = outstandingOrders.reduce((sum, o) => sum + o.balanceCents, 0);
  const pending = orders.filter((o) => o.status === 'pending').length;
  const monthTotal = monthOrders.reduce((sum, o) => sum + o.totalCents, 0);
  const monthCollected = monthOrders.reduce((sum, o) => sum + o.paidCents, 0);
  const progressPct = monthTotal > 0 ? Math.min(100, Math.round((monthCollected / monthTotal) * 100)) : monthCollected > 0 ? 100 : 0;

  let heroTitle;
  if (todayOrders.length) heroTitle = `今天有 ${todayOrders.length} 场拍摄，<br>镜头已经准备好了。`;
  else if (focusOrder) heroTitle = `今天留白，<br>下一场是 ${fmtDateCN(focusOrder.date, false)}。`;
  else heroTitle = '档期还空着，<br>去约第一场拍摄吧。';
  const heroSub = todayOrders.length
    ? '出门前再看一眼动作参考，拍摄会更从容。'
    : focusOrder
      ? '提前把参考动作选好，到现场直接开拍。'
      : '先把套餐和动作库整理好，接单时会轻松很多。';

  const ticketHTML = focusOrder
    ? (() => {
        const f = focusOrder;
        const dt = parseDate(f.date);
        return `<button type="button" class="ticket" data-action="open-order" data-id="${f.id}">
          <span class="ticket-top"><span class="ticket-eyebrow">${todayOrders.includes(f) ? 'TODAY’S SHOOT' : 'NEXT SHOOT'}</span>${statusPill(f.status)}</span>
          <span class="ticket-main">
            <span class="ticket-date"><strong>${dt.getDate()}</strong><span>${dt.getMonth() + 1}月 · ${weekdayShort(f.date)}</span></span>
            <span class="ticket-info">
              <strong>${esc(maskName(f.clientName))}</strong>
              <span>${esc(f.startTime)} – ${esc(f.endTime)}${f.packageName ? ' · ' + esc(f.packageName) : ''}</span>
              <span class="ticket-loc">${icon('pin')}${esc(f.location ? maskLocation(f.location) : '地点待定')}</span>
              ${orderRoles(f).length || f.activity ? `<span class="ticket-roles">${orderRoles(f).map((r) => `<span class="role-chip sm">${esc(r)}</span>`).join('')}${f.activity ? `<span class="activity-chip sm">${icon('book')}${esc(f.activity)}</span>` : ''}</span>` : ''}
            </span>
          </span>
          <span class="ticket-bottom"><span>${f.poseIds && f.poseIds.length ? `${f.poseIds.length} 个参考动作已关联` : '还没有关联动作参考'}</span><span class="ticket-more">查看排单 ${icon('arrow-right')}</span></span>
        </button>`;
      })()
    : `<div class="ticket ticket-empty">
        <span class="ticket-empty-ico">${icon('aperture')}</span>
        <strong>还没有排单</strong>
        <span>把第一场拍摄记下来，档期和收款都会清清楚楚。</span>
        <button type="button" class="btn light sm" data-action="new-order">${icon('plus')}新增排单</button>
      </div>`;

  const statCards = [
    { idx: '01', label: '本月排单', value: String(monthOrders.length), unit: '场', sub: `已交付 ${monthDelivered} 场`, icon: 'calendar', route: 'orders' },
    { idx: '02', label: '待确认', value: String(pending), unit: '场', sub: pending ? '记得和客户确认档期' : '档期都确认好了', icon: 'clock', route: 'orders', accent: pending > 0 },
    { idx: '03', label: '本月收入', value: money(monthIncome.cents), sub: `按收款日期 · ${monthIncome.count} 笔`, icon: 'wallet', route: 'recap' },
    { idx: '04', label: '待收款', value: money(outstanding), sub: `${outstandingOrders.length} 场未收清`, icon: 'wallet', route: 'orders', warn: outstanding > 0 },
  ];

  const inspo = inspoPoses();
  const collections = d.collections;

  return `
  <section class="hero">
    <span class="hero-aperture">${icon('aperture')}</span>
    <div class="hero-copy">
      <p class="hero-kicker"><i class="dawn-live-dot"></i>${greeting}，${esc(settings().studio_name || 'Gato')}</p>
      <p class="hero-date">${now.getMonth() + 1}月${now.getDate()}日 · ${weekdayShort(today)}</p>
      <h2 class="hero-title">${heroTitle}</h2>
      <p class="hero-sub">${esc(heroSub)}</p>
      <div class="hero-actions">
        <button type="button" class="btn light" data-action="new-order">${icon('plus')}新增排单</button>
        ${focusOrder ? `<button type="button" class="btn outline-light" data-action="open-shoot" data-id="${focusOrder.id}">${icon('aperture')}现在拍</button>` : ''}
        <button type="button" class="btn outline-light" data-action="nav" data-route="poses">翻动作库</button>
      </div>
    </div>
    <div class="hero-ticket">${ticketHTML}</div>
  </section>

  <section class="stats-grid">
    ${statCards
      .map(
        (c) => `<button type="button" class="stat-card${c.accent ? ' is-accent' : ''}${c.warn ? ' is-warn' : ''}" data-action="nav" data-route="${c.route}">
          <span class="stat-top"><span class="stat-idx">${c.idx}</span><span class="stat-ico">${icon(c.icon)}</span></span>
          <span class="stat-label">${c.label}</span>
          <div class="stat-value">${esc(c.value)}${c.unit ? `<em>${c.unit}</em>` : ''}</div>
          <span class="stat-sub">${esc(c.sub)}</span>
        </button>`,
      )
      .join('')}
  </section>

  <div class="dash-grid">
    <section class="dash-main">
      <div class="section-head">
        <h2 class="section-title">接下来</h2>
        <button type="button" class="link" data-action="nav" data-route="orders">全部排单 ${icon('arrow-right')}</button>
      </div>
      ${
        upcoming.length
          ? `<div class="order-list">${upcoming.map(orderRowHTML).join('')}</div>`
          : `<div class="empty-state small">
              <span class="empty-ico">${icon('calendar')}</span>
              <h3>接下来的档期是空的</h3>
              <p>一旦有客户约拍，把时间、地点和套餐记下来，就不会忘。</p>
              <button type="button" class="btn primary" data-action="new-order">${icon('plus')}新增排单</button>
            </div>`
      }
    </section>
    <aside class="dash-side">
      <div class="card side-card">
        <div class="section-head">
          <h2 class="section-title">本月拍摄订单回款</h2>
          <span class="mini-badge">${monthOrders.length ? `${monthOrders.length} 场` : '—'}</span>
        </div>
        ${
          monthOrders.length
            ? `<div class="pay-summary"><span class="pay-big">${money(monthCollected)}</span><span class="pay-total">/ 订单总额 ${money(monthTotal)}</span></div>
               <div class="bar"><span style="width:${progressPct}%"></span></div>
               <div class="pay-meta"><span>已收 ${progressPct}%</span><span>${monthTotal - monthCollected > 0 ? `还差 ${money(monthTotal - monthCollected)}` : '全部收齐'}</span></div>`
            : `<p class="muted">这个月还没有排单。安排好拍摄后，收款进度会显示在这里。</p>`
        }
      </div>
      <div class="card side-card">
        <div class="section-head">
          <h2 class="section-title">动作集</h2>
          <button type="button" class="link" data-action="nav" data-route="poses">全部 ${icon('arrow-right')}</button>
        </div>
        ${
          collections.length
            ? `<div class="collection-list">${collections
                .slice(0, 5)
                .map(
                  (c) => `<button type="button" class="collection-row" data-action="goto-pose-collection" data-id="${c.id}">
                    <span class="collection-dot"></span><span class="collection-name">${esc(c.name)}</span><span class="collection-count">${c.poseIds.length}</span>${icon('chevron-right')}
                  </button>`,
                )
                .join('')}</div>`
            : `<p class="muted">还没有动作集。在动作库的查看页里，可以把常用动作归进同一个动作集。</p>`
        }
      </div>
    </aside>
  </div>

  <section class="inspo">
    <div class="section-head">
      <h2 class="section-title">动作灵感</h2>
      <button type="button" class="link" data-action="nav" data-route="poses">进入动作库 ${icon('arrow-right')}</button>
    </div>
    ${
      inspo.length
        ? `<div class="inspo-row">${inspo
            .map(
              (p) => `<button type="button" class="inspo-card" data-action="open-pose" data-from="inspo" data-id="${p.id}">
                <img src="${esc(p.thumbUrl)}" alt="${esc(p.title)}" loading="lazy">
                <span class="inspo-shade"></span>
                <span class="inspo-title">${esc(p.title)}</span>
                <span class="inspo-tag">${esc(p.category)} · ${esc(p.poseType)}</span>
              </button>`,
            )
            .join('')}</div>`
        : `<div class="empty-state small">
            <span class="empty-ico">${icon('image')}</span>
            <h3>动作库还是空的</h3>
            <p>把喜欢的姿势参考存进来，下次排单时直接挑。</p>
            <button type="button" class="btn primary" data-action="nav" data-route="poses">${icon('upload')}去上传动作</button>
          </div>`
    }
  </section>`;
}

/* ------------------------------ 排单 ------------------------------ */

function orderRoles(o) {
  if (!o) return [];
  if (Array.isArray(o.roles)) return o.roles.map(String).filter(Boolean);
  if (typeof o.roles === 'string') return splitRolesInput(o.roles);
  return [];
}

function splitRolesInput(input, max = 8) {
  const out = [];
  const seen = new Set();
  for (const raw of String(input || '').split(/[，,、/|;；\n]+/)) {
    const role = raw.replace(/^#+/, '').trim().replace(/\s+/g, ' ');
    if (!role) continue;
    const key = role.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(role.slice(0, 30));
    if (out.length >= max) break;
  }
  return out;
}

function allRoleNames() {
  const set = new Set();
  for (const p of state.data?.poses || []) for (const r of p.roles || []) set.add(r);
  for (const o of state.data?.orders || []) for (const r of orderRoles(o)) set.add(r);
  return [...set].filter(Boolean).sort((a, b) => a.localeCompare(b, 'zh-CN'));
}

function orderTimeRangeText(o, spaced = true) {
  if (o.extraSlots?.length) return orderSlots(o).map(slot => `${slot.startTime}–${slot.endTime}`).join('、');
  const f = String(o.timeFuzzy || '').trim();
  const range = spaced ? `${o.startTime} – ${o.endTime}` : `${o.startTime}–${o.endTime}`;
  if (!f || normalizeDashText(f) === `${o.startTime}–${o.endTime}`) return range;
  return `${f} · ${range}`;
}

function savedPhotoType() {
  try {
    const type = localStorage.getItem('gato-photo-list-type');
    return ['portrait', 'event'].includes(type) ? type : 'all';
  } catch { return 'all'; }
}

const PHOTO_GROUPS = [
  ['before', '待拍摄', ['pending', 'confirmed']],
  ['after', '拍后处理', ['shot', 'editing']],
  ['delivered', '已交付', ['delivered']],
];

function bookingListDate() {
  return state.orderUI.date || todayStr();
}

function bookedDays() {
  const days = new Map();
  for (const o of state.data.orders) {
    if (o.status === 'cancelled') continue;
    if (!isMakeup && state.orderUI.type !== 'all' && state.orderUI.type !== (o.orderType || 'portrait')) continue;
    const day = days.get(o.date) || { total: 0, pending: 0 };
    day.total++;
    if (o.status === 'pending' || o.status === 'confirmed') day.pending++;
    days.set(o.date, day);
  }
  return days;
}

function bookingDateBar() {
  const selected = bookingListDate();
  const today = todayStr();
  const all = selected === 'all';
  const day = all ? today : selected;
  const days = bookedDays();
  const ordered = [...days.keys()].sort();
  const prev = ordered.filter(d => d < day).pop();
  const next = ordered.find(d => d > day);
  const {total, pending} = days.get(day) || {total:0, pending:0};
  const arrow = (target, name, glyph) => `<button type="button" class="icon-btn" data-action="booking-date" data-day="${target || ''}" ${target ? '' : 'disabled'} aria-label="${name}">${icon(glyph)}</button>`;
  return `<div class="photo-day-bar"><div class="photo-day-controls" role="group" aria-label="预约日期">
    ${arrow(prev, '上一个有单日期', 'chevron-left')}
    <button type="button" class="btn ghost sm" id="bookingDatePicker" data-action="booking-calendar" aria-haspopup="dialog">${icon('calendar')}${all ? '选择日期' : fmtDateFull(day)}</button>
    ${arrow(next, '下一个有单日期', 'chevron-right')}
    <button type="button" class="chip${selected === today ? ' on' : ''}" data-action="booking-date" data-day="today">今天</button>
    <button type="button" class="chip${all ? ' on' : ''}" data-action="booking-date" data-day="all">全部日期</button>
    </div><p class="photo-day-summary" aria-live="polite">${day === today ? '今天' : fmtDateFull(day)}${isMakeup ? '共约' : '共'} <strong>${total}</strong> 单 · 还剩 <strong>${pending}</strong> 单${isMakeup ? '未开妆' : '待拍'}</p></div>`;
}

function bookingCalendarHTML(m) {
  const days = bookedDays();
  const first = parseDate(m.month + '-01');
  const end = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const months = [...new Set([m.month,todayStr().slice(0,7), ...[...days.keys()].map(d => d.slice(0,7))])].sort();
  const cells = Array((first.getDay() + 6) % 7).fill('<span></span>');
  for (let n = 1; n <= end; n++) {
    const date = m.month + '-' + pad2(n);
    const count = days.get(date)?.total;
    cells.push(`<button type="button" class="booking-day" data-action="booking-date" data-day="${date}" aria-pressed="${date === bookingListDate()}" aria-label="${fmtDateFull(date)}，${count || 0} 单" ${count ? '' : 'disabled'}><strong>${n}</strong>${count ? `<small>${count} 单</small>` : ''}</button>`);
  }
  return modalWrap(`<div class="modal-head"><h2>选择${isMakeup ? '约妆' : '拍摄'}日期</h2><button type="button" class="icon-btn" aria-label="关闭" data-action="close-modal">${icon('x')}</button></div>
    <div class="modal-body"><div class="booking-month-head"><button class="icon-btn" aria-label="上个月" data-action="booking-month" data-step="-1">${icon('chevron-left')}</button>
    <select id="bookingMonth" aria-label="跳转月份">${months.map(k => `<option value="${k}" ${k === m.month ? 'selected' : ''}>${k}</option>`).join('')}</select>
    <button class="icon-btn" aria-label="下个月" data-action="booking-month" data-step="1">${icon('chevron-right')}</button></div>
    <div class="booking-month-grid">${[...'一二三四五六日'].map(w => `<span>${w}</span>`).join('')}${cells.join('')}</div></div>`, 'sm');
}

function photoResults(orders) {
  const { status, q } = state.orderUI;
  const date = bookingListDate();
  if (date !== 'all') orders = orders.filter(o => o.date === date);
  const tabs = PHOTO_GROUPS.map(([id,label,stages]) => {
    const count = orders.filter(o => stages.includes(o.status)).length;
    return `<button type="button" class="chip${id === status ? ' on' : ''}" data-action="order-status" data-status="${id}" aria-pressed="${id === status}">${label}<span class="chip-num">${count}</span></button>`;
  }).join('');
  const group = PHOTO_GROUPS.find(([id]) => id === status);
  const byDate = new Map();
  const rows = orders.filter(o => group ? group[2].includes(o.status) : o.status !== 'cancelled');
  for (const order of sortOrdersAsc(rows)) {
    if (!byDate.has(order.date)) byDate.set(order.date, []);
    byDate.get(order.date).push(order);
  }
  const days = [...byDate.entries()];
  if (status === 'after' || status === 'delivered') days.reverse();
  const sections = days.map(([day, items]) => `<section class="order-section" data-shoot-date="${esc(day)}">
    <div class="section-head"><h2>${date === 'all' ? fmtDateFull(day) : group?.[1] || '排单'}</h2><span>${items.length} 单</span></div>
    <div class="order-list">${items.map(o => orderRowHTML(o, true)).join('')}</div></section>`);
  return `<div class="filter-chips photo-stages" role="group" aria-label="拍摄进度">${tabs}</div>${sections.join('') || `<div class="empty-state small"><h3>${q ? '没有符合条件的排单' : '暂无' + (group?.[1] || '') + '排单'}</h3><button type="button" class="btn ghost" data-action="new-order">新增排单</button></div>`}`;
}

function photoCardControls(o) {
  const previous = previousPhotoStatus(o);
  const next = PHOTO_STAGES[PHOTO_STAGES.indexOf(o.status) + 1];
  const nextLabel = {confirmed:'确认定档', shot:'标记已拍摄', editing:'开始修图', delivered:'确认交付'};
  const button = (target, label, primary) => `<button type="button" class="btn ${primary ? 'primary' : 'ghost'} sm" data-action="set-order-status" data-order-id="${o.id}" data-status="${target}">${label}</button>`;
  return `<div class="photo-card-actions">${previous ? button(previous,'退回' + STATUS[previous].label,false) : ''}${next ? button(next,nextLabel[next],true) : ''}</div>`;
}

function orderRowHTML(o, controls = false) {
  const quick = controls === true && !isMakeup && o.status !== 'cancelled';
  const dt = parseDate(o.date);
  const isToday = o.date === todayStr();
  const cancelled = o.status === 'cancelled';
  const roles = orderRoles(o);
  const activity = String(o.activity || '').trim();
  let payText;
  if (o.totalCents === 0) payText = o.paidCents > 0 ? `已收 ${money(o.paidCents)}` : '未填写金额';
  else if (o.paidCents <= 0) payText = '未收款';
  else if (o.balanceCents <= 0) payText = '已收清';
  else payText = `已收 ${money(o.paidCents)}`;
  const cleared = o.totalCents > 0 && o.balanceCents <= 0;
  return `<article class="order-row${cancelled ? ' is-cancelled' : ''}" data-action="open-order" data-id="${o.id}">
    <div class="date-block"><span class="dow">${isToday ? '今天' : weekdayShort(o.date)}</span><strong>${dt.getDate()}</strong><span class="mon">${dt.getMonth() + 1}月</span></div>
    <div class="order-main">
      <div class="order-top">${orderTypeBadge(o.orderType)}<h3>${esc(maskName(o.clientName))}</h3>${roles.map((r) => `<span class="role-chip">${esc(r)}</span>`).join('')}${activity ? `<span class="activity-chip">${icon('book')}${esc(activity)}</span>` : ''}${statusPill(o.status)}</div>
      <p class="order-meta"><span class="meta-time">${icon('clock')}${esc(orderTimeRangeText(o))}</span><span class="meta-dot">·</span><span class="meta-loc">${icon('pin')}${esc(o.location ? maskLocation(o.location) : '地点待定')}</span></p>
      <div class="order-foot">
        <span class="soft-tag">${esc(o.packageName || '未选套餐')}</span>
        <span class="order-pay${cleared ? ' clear' : ''}"><strong>${money(o.totalCents)}</strong><em>${quick && o.balanceCents > 0 ? `待收尾款 ${money(o.balanceCents)}` : esc(payText)}</em></span>
        ${o.poseIds.length ? `<span class="pose-count">${icon('image')}${o.poseIds.length}</span>` : ''}
      </div>
      ${quick ? photoCardControls(o) : ''}
    </div>
    <span class="order-arrow">${icon('chevron-right')}</span>
  </article>`;
}

function orderActivities() {
  const set = new Set();
  for (const o of state.data?.orders || []) {
    const a = String(o.activity || '').trim();
    if (a) set.add(a);
  }
  return [...set].sort((a, b) => a.localeCompare(b, 'zh-CN'));
}

function ordersHTML() {
  if (isMakeup) {
    return `${pageHead({ eyebrow: '', title: '约妆', actions: '<button type="button" class="btn primary" data-action="new-order">新增约妆</button>' })}
      ${scheduleTabsHTML('orders')}
      ${bookingDateBar()}
      <div class="search-row"><label class="search-box">${icon('search')}<input id="orderSearch" type="search" placeholder="搜索客户、角色、妆风、地点或项目" value="${esc(state.orderUI.q)}"></label></div>
      <div id="orderResults">${orderResultsHTML()}</div>`;
  }
  const activities = orderActivities();
  const activityOptions = [
    `<option value="all"${state.orderUI.activity === 'all' ? ' selected' : ''}>全部活动</option>`,
    ...activities.map((a) => `<option value="${esc(a)}"${state.orderUI.activity === a ? ' selected' : ''}>${esc(a)}</option>`),
  ].join('');
  return `${pageHead({
    eyebrow: 'BOOKINGS',
    title: '排单',
    sub: '客户、角色、活动、时间与收款，一场拍摄的全貌都在这里。',
    actions: `<button type="button" class="btn ghost" data-action="order-trash-open">${icon('trash')}回收站${cancelledOrders().length ? `（${cancelledOrders().length}）` : ''}</button><button type="button" class="btn ghost" data-action="open-voice">${icon('mic')}语音排单</button><button type="button" class="btn ghost" data-action="open-batch-import">${icon('upload')}批量拆单</button><button type="button" class="btn primary" data-action="new-order">${icon('plus')}新增排单</button>`,
  })}
  ${scheduleTabsHTML('orders')}
  <div class="seg segmented photo-types" role="group" aria-label="排单类型">${[['all','全部'],['portrait','正片'],['event','场照']].map(([type,label]) => `<button type="button" class="${state.orderUI.type === type ? 'on' : ''}" aria-pressed="${state.orderUI.type === type}" data-action="photo-list-type" data-type="${type}">${label}</button>`).join('')}</div>
  ${bookingDateBar()}
  <div class="search-row">
    <div class="search-box">${icon('search')}<input id="orderSearch" type="search" placeholder="搜索客户、角色、活动、地点、套餐或备注…" value="${esc(state.orderUI.q)}" autocomplete="off"></div>
    ${activities.length ? `<select id="orderActivityFilter" class="filter-select" aria-label="按活动筛选">${activityOptions}</select>` : ''}
  </div>
  <div id="orderResults">${orderResultsHTML()}</div>`;
}

function orderResultsHTML() {
  const ui = state.orderUI;
  const allOrders = state.data.orders;
  const activities = orderActivities();
  if (ui.activity !== 'all' && !activities.includes(ui.activity)) ui.activity = 'all';
  const q = ui.q.trim().toLowerCase();
  let base = allOrders.filter((o) => {
    if (!q) return true;
    return [o.clientName, ...orderRoles(o), o.activity, o.wechat, o.location, o.packageName, o.notes, o.date, STATUS[o.status]?.label || '']
      .join(' ')
      .toLowerCase()
      .includes(q);
  });
  if (ui.activity !== 'all') base = base.filter((o) => String(o.activity || '') === ui.activity);
  if (ui.type === 'portrait' || ui.type === 'event') base = base.filter((o) => (o.orderType === 'event' ? 'event' : 'portrait') === ui.type);
  if (!isMakeup) return photoResults(base);
  const date = bookingListDate();
  if (date !== 'all') base = base.filter(o => o.date === date);
  const counts = { all: base.filter(o => o.status !== 'cancelled').length };
  for (const s of Object.keys(STATUS)) counts[s] = base.filter((o) => o.status === s).length;
  const chips = STATUS_FILTERS.map((s) => {
    const label = s === 'all' ? '全部' : STATUS[s].label;
    return `<button type="button" class="chip${ui.status === s ? ' on' : ''}" data-action="order-status" data-status="${s}">${label}<span class="chip-num">${counts[s] || 0}</span></button>`;
  }).join('');

  const list = base.filter(o => ui.status === 'all' ? o.status !== 'cancelled' : o.status === ui.status);
  const hasFilter = !!q || ui.status !== 'all';
  let body = '';
  if (!allOrders.length) {
    body = `<div class="empty-state big">
      <span class="empty-ico">${icon('book')}</span>
      <h3>${isMakeup ? '还没有约妆' : '还没有排单'}</h3>
      <p>${isMakeup ? '记下第一位客人的开妆和完妆时间。' : '从第一场拍摄开始：记下客户、时间和地点，后面收款、找动作都挂在这场排单上。'}</p>
      <button type="button" class="btn primary" data-action="new-order">${icon('plus')}${isMakeup ? '新增第一份约妆' : '新增第一场排单'}</button>
    </div>`;
  } else if (!list.length) {
    body = `<div class="empty-state">
      <span class="empty-ico">${icon('search')}</span>
      <h3>${isMakeup ? '没有符合条件的约妆' : '没有符合条件的排单'}</h3>
      <p>可切换日期、搜索词或约妆状态。</p>
      <button type="button" class="btn ghost" data-action="order-clear-filters">清空筛选</button>
    </div>`;
  } else {
    const groups = new Map();
    for (const order of sortOrdersAsc(list)) {
      if (!groups.has(order.date)) groups.set(order.date, []);
      groups.get(order.date).push(order);
    }
    body = [...groups].map(([day, orders]) => `<section class="order-section" data-booking-day="${esc(day)}"><div class="section-head"><h2>${fmtDateFull(day)}</h2><span>${orders.length} 单</span></div><div class="order-list">${orders.map(orderRowHTML).join('')}</div></section>`).join('');
  }
  return `<div class="filter-chips">${chips}</div>
    <div class="results-meta"><span>当前 ${list.length} 场${hasFilter ? `（共 ${allOrders.length} 场）` : ''}</span>${hasFilter ? `<button type="button" class="link" data-action="order-clear-filters">清空筛选</button>` : ''}</div>
    ${body}`;
}

function paintOrderResults() {
  const el = $('#orderResults');
  if (el) el.innerHTML = orderResultsHTML();
}

/* ------------------------------ 客户 / Coser 档案 ------------------------------ */

function clientProfiles() {
  const map = new Map();
  const today = todayStr();
  for (const o of state.data.orders || []) {
    if (o.status === 'cancelled') continue;
    const name = String(o.clientName || '').trim();
    if (!name) continue;
    const key = name.toLowerCase();
    let c = map.get(key);
    if (!c) {
      c = {
        name,
        phone: '',
        wechat: '',
        orders: [],
        shootCount: 0,
        totalCents: 0,
        paidCents: 0,
        outstandingCents: 0,
        roles: new Set(),
        activities: new Set(),
        lastDate: '',
        nextDate: '',
        pending: 0,
      };
      map.set(key, c);
    }
    c.orders.push(o);
    c.shootCount += 1;
    c.totalCents += Number(o.totalCents) || 0;
    c.paidCents += Number(o.paidCents) || 0;
    c.outstandingCents += Math.max(0, Number(o.balanceCents) || 0);
    orderRoles(o).forEach((r) => c.roles.add(r));
    if (o.activity) c.activities.add(o.activity);
    if (!c.phone && o.phone) c.phone = o.phone;
    if (!c.wechat && o.wechat) c.wechat = o.wechat;
    if (o.date > c.lastDate) c.lastDate = o.date;
    if (o.date >= today && o.status !== 'delivered' && (!c.nextDate || o.date < c.nextDate)) c.nextDate = o.date;
    if (o.status === 'pending') c.pending += 1;
  }
  return [...map.values()].sort(
    (a, b) => String(a.nextDate || '9999').localeCompare(String(b.nextDate || '9999')) || String(b.lastDate).localeCompare(String(a.lastDate)) || a.name.localeCompare(b.name, 'zh-CN'),
  );
}

function clientCardHTML(c) {
  const initial = state.privacy ? '*' : c.name.slice(0, 1).toUpperCase();
  const contacts = [
    c.wechat ? `<span class="contact-line"><span class="contact-text">${icon('chat')}${esc(maskContact(c.wechat))}</span></span>` : '',
  ].join('');
  const roles = [...c.roles];
  return `<article class="client-card">
    <div class="client-head">
      <span class="client-avatar">${esc(initial)}</span>
      <div class="client-title"><h3>${esc(maskName(c.name))}</h3><div class="client-contacts">${contacts || '<span class="muted">未留联系方式</span>'}</div></div>
      ${c.pending ? `<span class="client-pending">${c.pending} 场待确认</span>` : ''}
    </div>
    <div class="client-stats">
      <div><b>${c.shootCount}</b><span>${isMakeup ? '约妆次数' : '拍摄场次'}</span></div>
      <div><b>${money(c.totalCents)}</b><span>累计订单</span></div>
      <div><b>${money(c.paidCents)}</b><span>已收</span></div>
      <div><b class="${c.outstandingCents > 0 ? 'warn' : ''}">${money(c.outstandingCents)}</b><span>待收</span></div>
    </div>
    ${roles.length || c.activities.size ? `<div class="client-tags">${roles.map((r) => `<span class="role-chip">${esc(r)}</span>`).join('')}${[...c.activities].map((a) => `<span class="activity-chip">${icon('book')}${esc(a)}</span>`).join('')}</div>` : ''}
    <div class="client-dates">
      <span>${isMakeup ? '最近约妆' : '最近拍摄'}：${c.lastDate ? esc(fmtDateCN(c.lastDate)) : '—'}</span>
      <span>下一场：${c.nextDate ? esc(fmtDateCN(c.nextDate)) : '暂无'}</span>
    </div>
    <div class="client-foot">
      <button type="button" class="btn ghost sm" data-action="client-orders" data-name="${esc(c.name)}">${icon('book')}${isMakeup ? '查看约妆' : '查看排单'}</button>
      <span class="client-foot-hint">共 ${c.orders.length} 场记录</span>
    </div>
  </article>`;
}

function clientListHTML() {
  const q = state.clientUI.q.trim().toLowerCase();
  const all = clientProfiles();
  const list = all.filter((c) => {
    if (!q) return true;
    return [c.name, c.phone, c.wechat, ...c.roles, ...c.activities].join(' ').toLowerCase().includes(q);
  });
  if (!all.length) {
    return `<div class="empty-state big">
      <span class="empty-ico">${icon('users')}</span>
      <h3>还没有客户档案</h3>
      <p>${isMakeup ? '创建约妆后，这里会列出每位客户的约妆、角色和收款。' : '第一次给客户排单后，这里会自动按客户汇总拍摄场次、角色、收款和下一场约拍。'}</p>
      <button type="button" class="btn primary" data-action="new-order">${icon('plus')}${isMakeup ? '新增约妆' : '新增排单'}</button>
    </div>`;
  }
  if (!list.length) {
    return `<div class="empty-state"><span class="empty-ico">${icon('search')}</span><h3>没有匹配的客户</h3><p>换个称呼、角色名或活动试试。</p></div>`;
  }
  return `<div class="client-grid">${list.map(clientCardHTML).join('')}</div>`;
}

function clientsHTML() {
  const all = clientProfiles();
  const q = state.clientUI.q.trim();
  return `${pageHead({
    eyebrow: 'CLIENTS',
    title: isMakeup ? '客户档案' : '客户 / Coser 档案',
    sub: isMakeup ? '查看每位客户的约妆、收款和下次预约。' : '自动从排单汇总：拍过几场、约过哪些角色、还差多少尾款，一眼看清。',
  })}
  <div class="search-row">
    <div class="search-box">${icon('search')}<input id="clientSearch" type="search" placeholder="${isMakeup ? '搜索客户、QQ/微信、角色或妆风…' : '搜索客户、QQ/微信、角色、活动…'}" value="${esc(q)}" autocomplete="off"></div>
    <span class="clients-count">${all.length} 位客户</span>
  </div>
  <div id="clientList">${clientListHTML()}</div>`;
}

/* ------------------------------ 批量拆单（本地解析 + AI 解析） ------------------------------ */

function localParseOrders(text, today = todayStr()) {
  const now = parseDate(today);
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const drafts = [];
  for (const rawLine of lines) {
    let line = rawLine.replace(/^(?:[\-*•·]\s*|\d{1,2}[.、)）]\s*)/, '').trim();
    if (!line) continue;
    if (/^(日期|时间|排单|拍摄计划|约拍模板|格式|模板)/.test(line) && !/\d{1,2}\s*[:：点]/.test(line) && !/\d{1,2}\s*月/.test(line)) continue;
    let startTime = '10:00';
    let endTime = '11:30';
    let hasTime = false;
    const tm = line.match(/(上午|下午|中午|晚上)?\s*(\d{1,2})\s*[:：点]\s*(\d{2})?\s*(?:[-–—~～到至]\s*(上午|下午|中午|晚上)?\s*(\d{1,2})\s*[:：点]\s*(\d{2})?)?/);
    if (tm) {
      let h1 = Number(tm[2]);
      const m1 = Number(tm[3] || 0);
      let h2 = tm[5] ? Number(tm[5]) : null;
      const m2 = tm[6] ? Number(tm[6]) : 0;
      if (/下午|晚上/.test(tm[1] || '') && h1 < 12) h1 += 12;
      if (h2 !== null && /下午|晚上/.test(tm[4] || '') && h2 < 12) h2 += 12;
      if (h1 >= 0 && h1 < 24 && m1 < 60) {
        startTime = `${pad2(h1)}:${pad2(m1)}`;
        if (h2 !== null && h2 >= 0 && h2 < 24 && m2 < 60) {
          if (h2 < h1 || (h2 === h1 && m2 <= m1)) h2 += 12;
          endTime = `${pad2(h2 % 24)}:${pad2(m2)}`;
        } else {
          endTime = addMinutes(startTime, 90);
        }
        hasTime = true;
        line = line.replace(tm[0], ' ');
      }
    }
    let date = '';
    let hasDate = false;
    if (/今天/.test(line)) {
      date = today;
      line = line.replace(/今天/g, ' ');
      hasDate = true;
    } else if (/明天/.test(line)) {
      date = ymd(addDays(now, 1));
      line = line.replace(/明天/g, ' ');
      hasDate = true;
    } else if (/后天/.test(line)) {
      date = ymd(addDays(now, 2));
      line = line.replace(/后天/g, ' ');
      hasDate = true;
    } else {
      let dm = line.match(/(20\d{2})\s*[年\-/.]\s*(\d{1,2})\s*[月\-/.]\s*(\d{1,2})\s*[日号]?/);
      if (!dm) dm = line.match(/(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]?/);
      if (dm) {
        let y = now.getFullYear();
        let mo;
        let da;
        if (dm.length === 4) {
          y = Number(dm[1]);
          mo = Number(dm[2]);
          da = Number(dm[3]);
        } else {
          mo = Number(dm[1]);
          da = Number(dm[2]);
        }
        const dd = new Date(y, mo - 1, da);
        if (dd.getFullYear() === y && dd.getMonth() === mo - 1 && dd.getDate() === da) {
          date = ymd(dd);
          hasDate = true;
          line = line.replace(dm[0], ' ');
        }
      }
    }
    if (!date) date = today;

    let totalCents = 0;
    let depositCents = 0;
    let clientName = '';
    let activity = '';
    let location = '';
    let notes = '';
    let roles = [];
    const take = (re, fn) => {
      const m = line.match(re);
      if (m) {
        fn(m);
        line = line.replace(m[0], ' ');
      }
    };
    take(/(?:定金|订金|已付|已收)\s*[:：]?\s*[¥￥]?\s*(\d+(?:\.\d+)?)/, (m) => { depositCents = Math.round(Number(m[1]) * 100); });
    take(/(?:全款|总价|总金额|金额|费用|价格)\s*[:：]?\s*[¥￥]?\s*(\d+(?:\.\d+)?)/, (m) => { totalCents = Math.round(Number(m[1]) * 100); });
    take(/(?:客户|单主|Coser|coser)\s*[:：]\s*([^\s|｜,，;；]+)/, (m) => { clientName = m[1]; });
    take(/(?:角色|出镜|CN|cn)\s*[:：]\s*([^\s|｜;；]+)/, (m) => { roles = splitRolesInput(m[1]); });
    take(/(?:活动|漫展)\s*[:：]\s*([^\s|｜,，;；]+)/, (m) => { activity = m[1]; });
    take(/(?:地点|地址|场地)\s*[:：]\s*([^\s|｜,，;；]+)/, (m) => { location = m[1]; });

    const parts = line.split(/[|｜]/).map((s) => s.trim());
    while (parts.length && !parts[0]) parts.shift();
    while (parts.length && !parts[parts.length - 1]) parts.pop();
    if (parts.length >= 2 && /[|｜]/.test(line)) {
      if (!clientName) clientName = parts.shift() || '';
      if (!roles.length && parts.length) roles = splitRolesInput(parts.shift());
      if (!activity && parts.length) activity = parts.shift() || '';
      if (!location && parts.length) location = parts.shift() || '';
      if (!totalCents && parts.length) {
        const n = Number(String(parts[0]).replace(/[¥￥]/g, ''));
        if (String(parts[0] || '').trim() !== '' && Number.isFinite(n)) {
          totalCents = Math.round(n * 100);
          parts.shift();
        }
      }
      if (!depositCents && parts.length) {
        const n = Number(String(parts[0]).replace(/[¥￥]/g, ''));
        if (String(parts[0] || '').trim() !== '' && Number.isFinite(n)) {
          depositCents = Math.round(n * 100);
          parts.shift();
        }
      }
      if (!notes && parts.length) notes = parts.filter(Boolean).join(' ');
    } else {
      const tokens = line.replace(/[，,；;]+/g, ' ').split(/\s+/).filter(Boolean);
      if (!clientName && tokens.length) clientName = tokens.shift();
      if (!roles.length && tokens.length) roles = splitRolesInput(tokens.shift());
      if (!location && tokens.length) location = tokens.shift();
      if (tokens.length) {
        const idx = tokens.findIndex((t) => /^[¥￥]?\d+(?:\.\d+)?$/.test(t));
        if (idx >= 0 && !totalCents) {
          totalCents = Math.round(Number(tokens[idx].replace(/[¥￥]/g, '')) * 100);
          tokens.splice(idx, 1);
        }
        if (!notes && tokens.length) notes = tokens.join(' ');
      }
    }
    if (!clientName) continue;
    drafts.push({ clientName, date, startTime, endTime, roles, activity, location, totalCents, depositCents, notes, selected: true });
    if (drafts.length >= 30) break;
  }
  return drafts;
}

function batchDraftHTML(d, i) {
  return `<div class="batch-item${d.selected === false ? ' off' : ''}">
    <button type="button" class="batch-check${d.selected === false ? '' : ' on'}" data-action="batch-toggle" data-index="${i}" aria-label="${d.selected === false ? '选中' : '取消选中'}">${icon('check')}</button>
    <div class="batch-main">
      <div class="batch-top"><strong>${esc(d.clientName)}</strong>${orderRoles(d).map((r) => `<span class="role-chip sm">${esc(r)}</span>`).join('')}${d.activity ? `<span class="activity-chip sm">${icon('book')}${esc(d.activity)}</span>` : ''}<span class="batch-when">${esc(fmtDateCN(d.date, false))} ${esc(d.startTime)}–${esc(d.endTime)}</span></div>
      <p class="batch-meta">${esc(d.location || '地点待定')} · 全款 ${money(d.totalCents || 0)}${d.depositCents ? ` · 定金 ${money(d.depositCents)}` : ''}</p>
      ${d.notes ? `<p class="batch-notes">${esc(d.notes)}</p>` : ''}
    </div>
    <button type="button" class="icon-btn sm danger-hover" data-action="batch-remove" data-index="${i}" aria-label="移除这一场">${icon('x')}</button>
  </div>`;
}

function batchImportHTML(m) {
  const drafts = m.drafts || [];
  const selectedCount = drafts.filter((d) => d.selected !== false).length;
  const aiReady = aiConfigured();
  const inner = `<div class="modal-head">
      <div><p class="eyebrow">BATCH IMPORT</p><h2>批量拆单</h2><p class="modal-sub">粘贴微信约拍文案或排班表，拆成多场排单后勾选导入。</p></div>
      <button type="button" class="icon-btn" data-action="close-modal" aria-label="关闭" ${m.busy ? 'disabled' : ''}>${icon('x')}</button>
    </div>
    <div class="modal-body">
      <label class="field"><span>粘贴多场约拍文字</span><textarea id="batchText" rows="7" placeholder="每行一场，例如：&#10;12月30日 10:00-12:00 林小满 胡桃/芙宁娜 老码头台阶 全款699 定金200&#10;12月31日 14:00-16:00 周予安 CP31 蓝墙前侧身站立 植物园温室 全款899" ${m.busy ? 'disabled' : ''}>${esc(m.text || '')}</textarea></label>
      <div class="batch-parse-row">
        <button type="button" class="btn primary sm" data-action="batch-parse" ${m.busy ? 'disabled' : ''}>${icon('sparkles')}解析排单</button>
        ${aiReady ? `<button type="button" class="btn ghost sm" data-action="batch-parse-ai" ${m.busy ? 'disabled' : ''}>${m.busy ? '<span class="spinner"></span> AI 解析中…' : `${icon('sparkles')}AI 智能拆单`}</button>` : ''}
        <span class="hint">本地格式：每行一场；配置 AI 后也可以直接粘贴微信聊天记录，让 AI 智能拆单。${aiReady ? '' : '（AI 未配置）'}</span>
      </div>
      ${m.error ? `<div class="batch-error">${icon('alert')}<span>${esc(m.error)}</span></div>` : ''}
      ${
        drafts.length
          ? `<div class="batch-preview">
              <div class="batch-preview-head"><strong>已解析 ${drafts.length} 场</strong><span class="hint">勾选要导入的场次；导入后可以在排单详情里再修改。</span></div>
              <div class="batch-list">${drafts.map(batchDraftHTML).join('')}</div>
            </div>`
          : `<p class="hint" style="margin:12px 2px 0">还没有解析结果。粘贴文字后点「解析排单」；本机离线也可以用本地解析。</p>`
      }
    </div>
    <div class="modal-foot">
      <button type="button" class="btn ghost" data-action="close-modal" ${m.busy ? 'disabled' : ''}>取消</button>
      <button type="button" class="btn primary" data-action="batch-import" ${m.busy || !selectedCount ? 'disabled' : ''}>${icon('check')}导入勾选的 ${selectedCount} 场</button>
    </div>`;
  return modalWrap(inner, 'lg');
}

/* ------------------------------ 语音速建 ------------------------------ */

let voiceRec = null;
const offlineVoice = { libPromise: null, modelPromise: null, model: null, recognizer: null, active: false, latest: '', finals: [] };
const onlineVoice = { active: false, loading: false, cancelled: false, recognizer: null, sr: null, latest: '', finals: [] };

function loadVoskLib() {
  if (window.Vosk) return Promise.resolve(window.Vosk);
  if (offlineVoice.libPromise) return offlineVoice.libPromise;
  offlineVoice.libPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = '/vendor/vosk/vosk.js';
    s.onload = () => {
      if (window.Vosk) resolve(window.Vosk);
      else reject(new Error('离线语音组件没有加载出来'));
    };
    s.onerror = () => {
      offlineVoice.libPromise = null;
      reject(new Error('离线语音组件加载失败'));
    };
    document.head.appendChild(s);
  });
  return offlineVoice.libPromise;
}

function loadVoskModel() {
  if (offlineVoice.model) return Promise.resolve(offlineVoice.model);
  if (offlineVoice.modelPromise) return offlineVoice.modelPromise;
  offlineVoice.modelPromise = (async () => {
    const V = await loadVoskLib();
    const model = await Promise.race([
      V.createModel('/vendor/vosk/model.bin'),
      new Promise((_, reject) => setTimeout(() => reject(new Error('离线语音模型加载超时')), 30000)),
    ]);
    offlineVoice.model = model;
    return model;
  })().catch((err) => {
    offlineVoice.modelPromise = null;
    throw err;
  });
  return offlineVoice.modelPromise;
}

function offlineVoiceText() {
  let text = offlineVoice.finals.join('');
  const latest = offlineVoice.latest || '';
  if (latest && !text.includes(latest)) text += latest;
  return text.replace(/\s+/g, '').trim();
}

function paintOfflineVoiceText() {
  const m = state.modal;
  if (!m || m.type !== 'voice') return;
  const t = offlineVoiceText();
  m.text = t;
  const ta = $('#voiceText');
  if (ta) ta.value = t;
}

async function stopOfflineVoice(finalize = true) {
  const m = state.modal;
  const wasActive = offlineVoice.active;
  offlineVoice.active = false;
  try {
    if (window.GatoNative && typeof window.GatoNative.stopPcmCapture === 'function') window.GatoNative.stopPcmCapture();
  } catch {
    /* ignore */
  }
  const rec = offlineVoice.recognizer;
  offlineVoice.recognizer = null;
  if (rec && wasActive) {
    try {
      rec.retrieveFinalResult();
    } catch {
      /* ignore */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  if (finalize && m && m.type === 'voice') {
    const t = offlineVoiceText();
    if (t) m.text = t;
    m.listening = false;
    m.stage = t ? '识别完成，可以修改文字后点「整理成排单」' : '没有听清，再点麦克风试一次';
    renderModal();
  }
}

function stopVoiceInput() {
  if (offlineVoice.active || offlineVoice.recognizer) stopOfflineVoice(false);
  try {
    if (voiceRec) {
      voiceRec.onend = null;
      voiceRec.onresult = null;
      voiceRec.onerror = null;
      voiceRec.stop();
    }
  } catch {
    /* ignore */
  }
  voiceRec = null;
  try {
    if (window.GatoNative && typeof window.GatoNative.stopVoiceInput === 'function') window.GatoNative.stopVoiceInput();
  } catch {
    /* ignore */
  }
}

function voiceModalHTML(m) {
  const inner = `<div class="modal-head">
      <div><p class="eyebrow">VOICE ORDER</p><h2>语音排单</h2><p class="modal-sub">说一句或一段约拍安排，识别成文字后可以拆成多场排单。</p></div>
      <button type="button" class="icon-btn" data-action="close-modal" aria-label="关闭">${icon('x')}</button>
    </div>
    <div class="modal-body">
      <div class="voice-panel">
        <button type="button" class="voice-mic${m.listening ? ' listening' : ''}" data-action="voice-toggle" aria-label="${m.listening ? '停止语音输入' : '开始语音输入'}">${icon('mic')}</button>
        <p class="voice-status" id="voiceStatus">${esc(m.listening ? m.stage || '正在听… 说完后再点一下麦克风停止' : m.stage || '点麦克风开始说话')}</p>
        ${m.error ? `<div class="batch-error">${icon('alert')}<span>${esc(m.error)}</span></div>` : ''}
      </div>
      <label class="field"><span>识别文字（也可以直接输入或粘贴）</span><textarea id="voiceText" rows="6" placeholder="例如：12月31日下午两点到四点拍苏晚，角色甘雨、刻晴，CP31 国际博览中心，全款899，已收定金300；1月2日阿梨拍芙宁娜，10点到11点半西湖边，699。">${esc(m.text || '')}</textarea></label>
      <div class="voice-actions">
        <button type="button" class="btn primary" data-action="voice-to-batch">${icon('sparkles')}整理成排单</button>
        <button type="button" class="btn ghost" data-action="close-modal">取消</button>
      </div>
      <p class="hint">手机 App 优先使用内置离线中文语音模型（不联网、不需要 API；首次加载约几秒，识别后可手动修改）；离线模型不可用时自动退回系统语音。电脑 / 手机浏览器支持时使用浏览器语音识别；也可以直接输入或粘贴文字，再用本地 / AI 拆单。</p>
    </div>`;
  return modalWrap(inner, 'md');
}

function openVoiceModal() {
  stopVoiceInput();
  state.modal = { type: 'voice', text: '', listening: false, error: '', mode: 'native', stage: '' };
  renderModal();
}

function startSystemVoiceInput() {
  const m = state.modal;
  if (!m || m.type !== 'voice') return;
  m.error = '';
  m.stage = '';
  stopVoiceInput();
  const native = window.GatoNative && typeof window.GatoNative.startVoiceInput === 'function' ? window.GatoNative : null;
  if (native) {
    try {
      const raw = String(native.startVoiceInput() || '');
      let res = {};
      try {
        res = JSON.parse(raw);
      } catch {
        res = { ok: true };
      }
      if (res && res.ok === false) {
        m.listening = false;
        m.error = res.error || '无法开始语音输入';
        renderModal();
        return;
      }
      m.listening = true;
      m.mode = 'native';
      m.error = '';
      renderModal();
      return;
    } catch (err) {
      m.listening = false;
      m.error = err?.message || '无法开始语音输入';
      renderModal();
      return;
    }
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    m.listening = false;
    m.error = '当前环境没有可用的语音识别。可以直接在下面输入或粘贴约拍文案。';
    renderModal();
    return;
  }
  try {
    const rec = new SR();
    rec.lang = 'zh-CN';
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      let text = '';
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
      if (state.modal && state.modal.type === 'voice') {
        state.modal.text = text;
        const ta = $('#voiceText');
        if (ta) ta.value = text;
      }
    };
    rec.onerror = (e) => {
      if (state.modal && state.modal.type === 'voice') {
        state.modal.listening = false;
        state.modal.error = `语音识别失败：${e.error || '未知错误'}`;
        voiceRec = null;
        renderModal();
      }
    };
    rec.onend = () => {
      voiceRec = null;
      if (state.modal && state.modal.type === 'voice' && state.modal.listening) {
        state.modal.listening = false;
        renderModal();
      }
    };
    rec.start();
    voiceRec = rec;
    m.listening = true;
    m.mode = 'browser';
    m.error = '';
    renderModal();
  } catch (err) {
    m.listening = false;
    m.error = err?.message || '无法开始语音识别';
    renderModal();
  }
}

async function startVoiceInput() {
  const m = state.modal;
  if (!m || m.type !== 'voice') return;
  m.error = '';
  m.stage = '';
  const canOffline = window.GatoNative && typeof window.GatoNative.startPcmCapture === 'function';
  if (!canOffline) {
    startSystemVoiceInput();
    return;
  }
  stopVoiceInput();
  m.listening = true;
  m.mode = 'offline';
  m.stage = '正在加载离线语音模型（首次约几秒）…';
  renderModal();
  try {
    const model = await loadVoskModel();
    if (state.modal !== m) return;
    const rec = new model.KaldiRecognizer(16000);
    offlineVoice.recognizer = rec;
    offlineVoice.latest = '';
    offlineVoice.finals = [];
    offlineVoice.active = true;
    rec.on('result', (msg) => {
      const t = msg && msg.result && msg.result.text ? String(msg.result.text) : '';
      if (t) offlineVoice.finals.push(t);
      offlineVoice.latest = '';
      paintOfflineVoiceText();
    });
    rec.on('partialresult', (msg) => {
      offlineVoice.latest = msg && msg.result && msg.result.partial ? String(msg.result.partial) : '';
      paintOfflineVoiceText();
    });
    const raw = String(window.GatoNative.startPcmCapture() || '');
    let res = {};
    try {
      res = JSON.parse(raw);
    } catch {
      res = { ok: true };
    }
    if (res && res.ok === false) throw new Error(res.error || '无法打开麦克风');
    m.stage = '正在听… 说完后再点一下麦克风停止';
    m.error = '';
    renderModal();
  } catch (err) {
    offlineVoice.active = false;
    offlineVoice.recognizer = null;
    if (state.modal !== m) return;
    m.listening = false;
    m.mode = 'native';
    m.stage = '';
    m.error = `离线语音不可用（${err?.message || '模型或麦克风'}），已尝试切回系统语音`;
    renderModal();
    startSystemVoiceInput();
  }
}

/* 离线语音：原生 AudioRecord 16k PCM → Vosk 本地模型 */
window.__gatoPcmChunk = function (base64) {
  const rec =
    onlineVoice.active && onlineVoice.recognizer
      ? onlineVoice.recognizer
      : offlineVoice.active && offlineVoice.recognizer
        ? offlineVoice.recognizer
        : null;
  if (!rec) return;
  try {
    const bin = atob(String(base64 || ''));
    const len = bin.length - (bin.length % 2);
    const buf = new ArrayBuffer(len);
    const u8 = new Uint8Array(buf);
    for (let i = 0; i < len; i++) u8[i] = bin.charCodeAt(i);
    const i16 = new Int16Array(buf);
    const f32 = new Float32Array(i16.length);
    for (let i = 0; i < i16.length; i++) f32[i] = i16[i] / 32768;
    rec.acceptWaveformFloat(f32, 16000);
  } catch {
    /* 忽略单块音频错误 */
  }
};
window.__gatoPcmError = function (msg) {
  if (onlineVoice.active || onlineVoice.loading) {
    const wasOnline = onlineVoice.active;
    onlineVoice.active = false;
    onlineVoice.loading = false;
    onlineVoice.recognizer = null;
    updateOnlineVoiceBtn(false);
    if (wasOnline || state.route === 'online') toast(String(msg || '录音失败'), 'error');
    return;
  }
  offlineVoice.active = false;
  offlineVoice.recognizer = null;
  if (!state.modal || state.modal.type !== 'voice') return;
  state.modal.listening = false;
  state.modal.mode = 'offline';
  state.modal.error = String(msg || '录音失败');
  state.modal.stage = '';
  renderModal();
};

/* 在线图源搜索框的语音输入：App 用离线 Vosk，PC/浏览器退回浏览器语音识别 */
function onlineVoiceText() {
  let text = onlineVoice.finals.join('');
  const latest = onlineVoice.latest || '';
  if (latest && !text.includes(latest)) text += latest;
  return text.replace(/\s+/g, '').trim();
}

function paintOnlineVoiceText() {
  const t = onlineVoiceText();
  if (!t || state.route !== 'online') return;
  state.onlineUI.q = t;
  paintOnlineQuery();
}

function updateOnlineVoiceBtn(active) {
  const btn = $('#onlineVoiceBtn');
  if (!btn) return;
  btn.classList.toggle('listening', !!active);
  btn.setAttribute('aria-pressed', active ? 'true' : 'false');
}

function startOnlineBrowserSR() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return false;
  try {
    if (onlineVoice.sr) {
      try {
        onlineVoice.sr.stop();
      } catch {
        /* ignore */
      }
    }
    const rec = new SR();
    rec.lang = 'zh-CN';
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      let text = '';
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
      onlineVoice.latest = text.replace(/\s+/g, '').trim();
      onlineVoice.finals = [];
      paintOnlineVoiceText();
    };
    rec.onerror = () => {
      if (onlineVoice.sr === rec) {
        onlineVoice.sr = null;
        onlineVoice.active = false;
        updateOnlineVoiceBtn(false);
        toast('语音识别失败，可直接输入搜索词', 'error');
      }
    };
    rec.onend = () => {
      if (onlineVoice.sr === rec) {
        onlineVoice.sr = null;
        onlineVoice.active = false;
        updateOnlineVoiceBtn(false);
      }
    };
    rec.start();
    onlineVoice.sr = rec;
    onlineVoice.active = true;
    updateOnlineVoiceBtn(true);
    toast('正在听…说完再点一下麦克风', 'info');
    return true;
  } catch {
    return false;
  }
}

async function stopOnlineVoice() {
  onlineVoice.cancelled = true;
  if (onlineVoice.sr) {
    try {
      const sr = onlineVoice.sr;
      onlineVoice.sr = null;
      sr.onend = null;
      sr.onresult = null;
      sr.onerror = null;
      sr.stop();
    } catch {
      /* ignore */
    }
  }
  const wasActive = onlineVoice.active;
  onlineVoice.active = false;
  onlineVoice.loading = false;
  try {
    if (window.GatoNative && typeof window.GatoNative.stopPcmCapture === 'function') window.GatoNative.stopPcmCapture();
  } catch {
    /* ignore */
  }
  const rec = onlineVoice.recognizer;
  onlineVoice.recognizer = null;
  if (rec && wasActive) {
    try {
      rec.retrieveFinalResult();
    } catch {
      /* ignore */
    }
    await new Promise((r) => setTimeout(r, 450));
  }
  paintOnlineVoiceText();
  updateOnlineVoiceBtn(false);
}

async function startOnlineVoice() {
  if (onlineVoice.loading) {
    onlineVoice.cancelled = true;
    onlineVoice.loading = false;
    updateOnlineVoiceBtn(false);
    return;
  }
  if (onlineVoice.active) {
    await stopOnlineVoice();
    return;
  }
  const native = window.GatoNative && typeof window.GatoNative.startPcmCapture === 'function';
  if (!native) {
    if (!startOnlineBrowserSR()) toast('当前环境没有可用的语音识别，可直接输入搜索词', 'info');
    return;
  }
  onlineVoice.loading = true;
  onlineVoice.cancelled = false;
  updateOnlineVoiceBtn(true);
  toast('正在加载离线语音模型…', 'info');
  try {
    const model = await loadVoskModel();
    if (onlineVoice.cancelled || state.route !== 'online') {
      onlineVoice.loading = false;
      updateOnlineVoiceBtn(false);
      return;
    }
    const rec = new model.KaldiRecognizer(16000);
    onlineVoice.recognizer = rec;
    onlineVoice.latest = '';
    onlineVoice.finals = [];
    onlineVoice.active = true;
    onlineVoice.loading = false;
    rec.on('result', (msg) => {
      const t = msg && msg.result && msg.result.text ? String(msg.result.text) : '';
      if (t) onlineVoice.finals.push(t);
      onlineVoice.latest = '';
      paintOnlineVoiceText();
    });
    rec.on('partialresult', (msg) => {
      onlineVoice.latest = msg && msg.result && msg.result.partial ? String(msg.result.partial) : '';
      paintOnlineVoiceText();
    });
    const raw = String(window.GatoNative.startPcmCapture() || '');
    let res = {};
    try {
      res = JSON.parse(raw);
    } catch {
      res = { ok: true };
    }
    if (res && res.ok === false) throw new Error(res.error || '无法打开麦克风');
    updateOnlineVoiceBtn(true);
    toast('正在听…说完再点一下麦克风', 'info');
  } catch (err) {
    onlineVoice.active = false;
    onlineVoice.recognizer = null;
    onlineVoice.loading = false;
    updateOnlineVoiceBtn(false);
    if (!startOnlineBrowserSR()) toast(`语音不可用：${err?.message || '模型或麦克风'}，可直接输入搜索词`, 'error');
  }
}

function openBatchWithText(text, autoParse = true) {
  const t = String(text || '').trim();
  state.modal = { type: 'batchImport', text: t, drafts: [], busy: false, error: '' };
  renderModal();
  if (autoParse && t) {
    const m = state.modal;
    // 语音/一段话里常有多场，用分号、句号先切成多行再做本地解析
    const drafts = localParseOrders(t.replace(/[；;。]\s*/g, '\n'), todayStr());
    m.drafts = drafts;
    m.error = drafts.length ? '' : '';
    renderModal();
    if (drafts.length) toast(`已解析 ${drafts.length} 场排单，可勾选导入或让 AI 再拆一次`, 'ok');
  }
}

/* 原生语音识别回调（Android SpeechRecognizer） */
window.__gatoVoiceResult = function (text, isFinal) {
  if (!state.modal || state.modal.type !== 'voice') return;
  state.modal.text = String(text || '');
  const ta = $('#voiceText');
  if (ta) ta.value = state.modal.text;
  if (isFinal) {
    state.modal.listening = false;
    const btn = $('#overlayRoot .voice-mic');
    if (btn) btn.classList.remove('listening');
    const st = $('#voiceStatus');
    if (st) st.textContent = '识别完成，可以修改文字后点「整理成排单」';
  }
};
window.__gatoVoiceError = function (msg) {
  if (!state.modal || state.modal.type !== 'voice') return;
  state.modal.listening = false;
  state.modal.error = String(msg || '语音识别失败');
  voiceRec = null;
  renderModal();
};

/* ------------------------------ 压缩包导入（ZIP / RAR / 7z，本地 WASM） ------------------------------ */

const ARCHIVE_IMG_RE = /\.(jpe?g|png|webp|gif|avif)$/i;

function archiveImportHTML(m) {
  const kind = m.kind === 'pose' ? 'pose' : 'work';
  const sizeText = m.file ? `${(m.file.size / 1024 / 1024).toFixed(1)} MB` : '';
  const inner = `<div class="modal-head">
      <div><p class="eyebrow">ARCHIVE IMPORT</p><h2>从压缩包导入</h2><p class="modal-sub">支持 ZIP / RAR / 7z，自动提取其中的 JPG、PNG、WebP、GIF、AVIF 图片；电脑和手机都能离线解压。</p></div>
      <button type="button" class="icon-btn" data-action="close-modal" aria-label="关闭" ${m.busy ? 'disabled' : ''}>${icon('x')}</button>
    </div>
    <div class="modal-body">
      <div class="archive-kind">
        <button type="button" class="chip${kind === 'work' ? ' on' : ''}" data-action="archive-kind" data-kind="work" ${m.busy ? 'disabled' : ''}>${icon('works')}导入为个人作品</button>
        <button type="button" class="chip${kind === 'pose' ? ' on' : ''}" data-action="archive-kind" data-kind="pose" ${m.busy ? 'disabled' : ''}>${icon('image')}导入为动作参考</button>
      </div>
      <input type="file" id="archiveFileInput" accept=".zip,.rar,.7z,application/zip,application/x-zip-compressed,application/x-rar-compressed,application/vnd.rar,application/x-7z-compressed" hidden ${m.busy ? 'disabled' : ''}>
      <div class="upload-drop archive-drop${m.file ? ' compact' : ''}" data-action="archive-pick" role="button" tabindex="0">
        ${
          m.file
            ? `${icon('folder')}<span><strong>${esc(m.file.name)}</strong> · ${esc(sizeText)}</span>`
            : `<span class="upload-drop-icon">${icon('folder')}</span><strong>点击选择压缩包</strong><span class="hint">ZIP / RAR / 7z，内含图片即可；加密压缩包暂不支持</span>`
        }
      </div>
      ${m.file ? `<button type="button" class="btn ghost sm" data-action="archive-pick" ${m.busy ? 'disabled' : ''}>${icon('refresh')}重新选择</button>` : ''}
      ${m.error ? `<div class="batch-error">${icon('alert')}<span>${esc(m.error)}</span></div>` : ''}
      <p class="hint">${kind === 'work' ? '导入后会从原图读取 EXIF 拍摄参数，统一打上「压缩包导入」标签；单张超过 30MB 或不是图片的文件会跳过。' : '导入后进入动作库，统一打上「压缩包导入」标签；单张超过 30MB 的文件会跳过。'}</p>
      <div class="archive-stage" id="archiveStage">${esc(m.stage || '')}</div>
    </div>
    <div class="modal-foot">
      <button type="button" class="btn ghost" data-action="close-modal" ${m.busy ? 'disabled' : ''}>取消</button>
      <button type="button" class="btn primary" data-action="archive-start" ${m.busy || !m.file ? 'disabled' : ''}>${m.busy ? '<span class="spinner"></span> 正在解压导入…' : `${icon('upload')}开始导入`}</button>
    </div>`;
  return modalWrap(inner, 'md');
}

async function startArchiveImport() {
  const m = state.modal;
  if (!m || m.type !== 'archiveImport' || m.busy || !m.file) return;
  const kind = m.kind === 'pose' ? 'pose' : 'work';
  m.busy = true;
  m.error = '';
  m.stage = '正在解压压缩包…';
  renderModal();
  try {
    let mod;
    try {
      mod = await import('/vendor/libarchive/libarchive.js');
    } catch {
      throw new Error('压缩包解压组件加载失败，请检查应用资源是否完整');
    }
    const archive = await mod.Archive.open(m.file);
    let entries;
    try {
      await archive.extractFiles();
      entries = await archive.getFilesArray();
    } catch (err) {
      throw new Error('压缩包解压失败：' + (err?.message || '格式不受支持、文件损坏或已加密'));
    }
    const files = (entries || [])
      .filter((e) => e && e.file instanceof File && ARCHIVE_IMG_RE.test(e.file.name || ''))
      .map((e) => e.file);
    if (!files.length) throw new Error('压缩包里没有找到 JPG / PNG / WebP / GIF / AVIF 图片');
    const list = files.slice(0, 120);
    const skipped = files.length - list.length;
    let okCount = 0;
    let failCount = 0;
    const errs = [];
    for (let i = 0; i < list.length; i++) {
      const file = list[i];
      if (file.size > 30 * 1024 * 1024) {
        failCount++;
        if (errs.length < 3) errs.push(`${file.name} 超过 30MB`);
        continue;
      }
      m.stage = `正在导入 ${i + 1} / ${list.length} · ${file.name}`;
      const stageEl = $('#archiveStage');
      if (stageEl) stageEl.textContent = m.stage;
      try {
        const exif = kind === 'work' ? await extractExif(file) : {};
        const q = new URLSearchParams({
          title: titleFromFilename(file.name, kind),
          category: '其它',
          poseType: '其他',
          tags: '压缩包导入',
          kind,
        });
        if (kind === 'work' && Object.keys(exif).length) q.set('exif', JSON.stringify(exif));
        const uploaded = await api(`/api/poses/upload?${q}`, { method: 'POST', body: file });
        const pose = uploaded.pose;
        try {
          const thumb = await makeThumb(file);
          if (thumb) await api(`/api/poses/${pose.id}/thumb`, { method: 'POST', body: thumb });
        } catch {
          /* 缩略图失败不影响导入 */
        }
        okCount++;
      } catch (err) {
        failCount++;
        if (errs.length < 3) errs.push(`${file.name}：${err.message || '上传失败'}`);
      }
    }
    state.modal = null;
    try {
      await refresh();
    } catch {
      /* ignore */
    }
    if (okCount) {
      let msg = `已从压缩包导入 ${okCount} 张${kind === 'work' ? '作品' : '动作'}`;
      if (failCount) msg += `，${failCount} 张跳过/失败`;
      if (skipped) msg += `（超过 120 张的部分未导入）`;
      toast(msg, 'ok');
    } else {
      toast(`没有导入成功：${errs[0] || '请检查压缩包内容'}`, 'error');
    }
    if (okCount && failCount) toast(`有 ${failCount} 张未导入：${errs[0] || ''}`, 'error');
  } catch (err) {
    m.busy = false;
    m.stage = '';
    m.error = err?.message || '压缩包导入失败';
    renderModal();
  }
}

/* ------------------------------ 悬浮图源 / 截屏收集（手机 App 原生） ------------------------------ */

const OVERLAY_NATIVE = () => (window.GatoNative && typeof window.GatoNative.getRecentScreenshots === 'function' ? window.GatoNative : null);

function overlayCollectHTML(m) {
  const hasNative = !!OVERLAY_NATIVE();
  const kind = m.kind === 'pose' ? 'pose' : 'work';
  const items = m.items || [];
  const selected = items.filter((it) => it.selected !== false).length;
  const inner = `<div class="modal-head">
      <div><p class="eyebrow">FLOATING CAPTURE</p><h2>悬浮窗与截屏收集</h2><p class="modal-sub">在刷抖音 / 小红书时保留一个小悬浮条，看到喜欢的动作截图；回到 Gato 读取最近截图，导入成作品或动作参考。</p></div>
      <button type="button" class="icon-btn" data-action="close-modal" aria-label="关闭" ${m.busy ? 'disabled' : ''}>${icon('x')}</button>
    </div>
    <div class="modal-body">
      ${
        !hasNative
          ? `<div class="tip-banner">${icon('info')}<span>悬浮窗和截屏收集只在手机 App 里可用；电脑端和普通浏览器里可以直接用「随机动作」搜索，或上传 / 导入压缩包。</span></div>`
          : `<div class="overlay-panel">
              <div class="overlay-state">${icon('works')}<div><strong>悬浮条</strong><span>显示在其它 App 上层，含「Gato / 抖音 / 小红书」三个快捷入口；首次开启需要允许「显示在其他应用上层」。</span></div></div>
              <div class="overlay-actions">
                <button type="button" class="btn primary sm" data-action="overlay-start" ${m.busy ? 'disabled' : ''}>${icon('plus')}开启悬浮窗</button>
                <button type="button" class="btn ghost sm" data-action="overlay-stop" ${m.busy ? 'disabled' : ''}>${icon('x')}关闭悬浮窗</button>
                <button type="button" class="btn ghost sm" data-action="overlay-scan" ${m.busy ? 'disabled' : ''}>${icon('refresh')}读取最近截图</button>
              </div>
              <p class="hint">读取截图需要相册权限；只列出最近名称含「Screenshot / 截屏」的图片，不会上传或发送到任何服务器，除非你点「导入」。</p>
            </div>`
      }
      ${m.error ? `<div class="batch-error">${icon('alert')}<span>${esc(m.error)}</span></div>` : ''}
      ${hasNative ? `<div class="overlay-kind"><span class="field-label">导入为</span><div class="chip-wrap"><button type="button" class="chip${kind === 'work' ? ' on' : ''}" data-action="overlay-kind" data-kind="work" ${m.busy ? 'disabled' : ''}>${icon('works')}个人作品</button><button type="button" class="chip${kind === 'pose' ? ' on' : ''}" data-action="overlay-kind" data-kind="pose" ${m.busy ? 'disabled' : ''}>${icon('image')}动作参考</button></div></div>` : ''}
      ${
        items.length
          ? `<div class="overlay-list-wrap"><div class="batch-preview-head"><strong>最近 ${items.length} 张截图</strong><span class="hint">勾选要导入的；可以导入后在作品/动作里再改标题和标签。</span></div>
              <div class="overlay-list">${items
                .map(
                  (it, i) => `<button type="button" class="overlay-item${it.selected !== false ? ' selected' : ''}" data-action="overlay-toggle" data-index="${i}" ${m.busy ? 'disabled' : ''}>
                    <img src="data:${esc(it.mime || 'image/jpeg')};base64,${it.dataBase64}" alt="${esc(it.name || '截图')}" loading="lazy">
                    <span class="overlay-check">${it.selected !== false ? icon('check') : ''}</span>
                    <span class="overlay-name">${esc(it.name || '截图')}</span>
                  </button>`,
                )
                .join('')}</div></div>`
          : hasNative
            ? `<div class="empty-state small"><span class="empty-ico">${icon('aperture')}</span><h3>还没有读取截图</h3><p>点「读取最近截图」把刚截的图收进来；读取后只会显示在本地，导入前不会上传。</p></div>`
            : ''
      }
      <div class="archive-stage" id="overlayStage">${esc(m.stage || '')}</div>
    </div>
    <div class="modal-foot">
      <button type="button" class="btn ghost" data-action="close-modal" ${m.busy ? 'disabled' : ''}>取消</button>
      ${hasNative ? `<button type="button" class="btn primary" data-action="overlay-import" ${m.busy || !selected ? 'disabled' : ''}>${m.busy ? '<span class="spinner"></span> 正在导入…' : `${icon('upload')}导入勾选的 ${selected} 张`}</button>` : ''}
    </div>`;
  return modalWrap(inner, 'md');
}

function base64ToFile(base64, name, mime) {
  const bin = atob(String(base64 || ''));
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new File([arr], name || 'screenshot.jpg', { type: mime || 'image/jpeg' });
}

async function scanOverlayScreenshots() {
  const m = state.modal;
  if (!m || m.type !== 'overlayCollect' || m.busy) return;
  const native = OVERLAY_NATIVE();
  if (!native) {
    m.error = '当前环境不支持读取系统截图，请在手机 App 中使用';
    renderModal();
    return;
  }
  m.error = '';
  m.stage = '正在读取最近截图…';
  renderModal();
  try {
    const raw = String(native.getRecentScreenshots(8) || '');
    let res;
    try {
      res = JSON.parse(raw);
    } catch {
      res = { ok: false, error: raw || '读取截图失败' };
    }
    if (state.modal !== m) return;
    m.stage = '';
    if (!res || res.ok === false) {
      m.error = (res && res.error) || '读取截图失败，请检查相册权限';
      if (res && res.needPermission) {
        const btn = $('#overlayRoot [data-action="overlay-scan"]');
        if (btn) btn.innerHTML = `${icon('refresh')}已请求相册权限，允许后再点一次`;
      }
      renderModal();
      return;
    }
    m.items = (Array.isArray(res.items) ? res.items : []).map((it) => ({ ...it, selected: true }));
    if (!m.items.length) m.error = '最近没有找到名称含 Screenshot / 截屏 的图片；先在抖音 / 小红书截几张图，再回来读取。';
    renderModal();
  } catch (err) {
    if (state.modal !== m) return;
    m.stage = '';
    m.error = err?.message || '读取截图失败';
    renderModal();
  }
}

async function importOverlayScreenshots() {
  const m = state.modal;
  if (!m || m.type !== 'overlayCollect' || m.busy) return;
  const kind = m.kind === 'pose' ? 'pose' : 'work';
  const list = (m.items || []).filter((it) => it.selected !== false);
  if (!list.length) return;
  m.busy = true;
  m.error = '';
  m.stage = '正在导入截图…';
  renderModal();
  let okCount = 0;
  let failCount = 0;
  const errs = [];
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    m.stage = `正在导入 ${i + 1} / ${list.length} · ${it.name || '截图'}`;
    const stageEl = $('#overlayStage');
    if (stageEl) stageEl.textContent = m.stage;
    try {
      const file = base64ToFile(it.dataBase64, it.name || 'screenshot.jpg', it.mime || 'image/jpeg');
      if (file.size > 30 * 1024 * 1024) throw new Error('超过 30MB');
      const exif = kind === 'work' ? await extractExif(file) : {};
      const rawName = String(it.name || '截图').replace(/\.[^.]+$/, '');
      const cleanBase = rawName.replace(/^Screenshot[_\-\s]*/i, '').replace(/^截屏[_\-\s]*/, '').replace(/[_\-]+/g, ' ').trim();
      const q = new URLSearchParams({
        title: `截屏 ${cleanBase || rawName}`.slice(0, 60),
        category: '其它',
        poseType: '其他',
        tags: '截屏收集',
        kind,
      });
      if (kind === 'work' && Object.keys(exif).length) q.set('exif', JSON.stringify(exif));
      const uploaded = await api(`/api/poses/upload?${q}`, { method: 'POST', body: file });
      const pose = uploaded.pose;
      try {
        const thumb = await makeThumb(file);
        if (thumb) await api(`/api/poses/${pose.id}/thumb`, { method: 'POST', body: thumb });
      } catch {
        /* ignore */
      }
      okCount++;
    } catch (err) {
      failCount++;
      if (errs.length < 3) errs.push(`${it.name || '截图'}：${err.message || '上传失败'}`);
    }
  }
  state.modal = null;
  try {
    await refresh();
  } catch {
    /* ignore */
  }
  if (okCount) {
    let msg = `已从截屏收集导入 ${okCount} 张${kind === 'work' ? '作品' : '动作'}`;
    if (failCount) msg += `，${failCount} 张失败`;
    toast(msg, 'ok');
  } else toast(`没有导入成功：${errs[0] || '请重试'}`, 'error');
  if (okCount && failCount) toast(`有 ${failCount} 张未导入：${errs[0] || ''}`, 'error');
}

/* 原生权限回调 */
window.__gatoMediaPermission = function (granted) {
  if (!state.modal || state.modal.type !== 'overlayCollect') return;
  if (granted) scanOverlayScreenshots();
  else {
    state.modal.error = '没有相册权限，无法读取截图；可以在系统设置里允许 Gato 访问照片，或直接在作品页上传截图。';
    renderModal();
  }
};

/* ------------------------------ 日历 ------------------------------ */

function calendarPeriodInfo() {
  const cal = state.calendar;
  if (cal.mode === 'month') {
    const first = new Date(cal.cursor.getFullYear(), cal.cursor.getMonth(), 1);
    const last = new Date(cal.cursor.getFullYear(), cal.cursor.getMonth() + 1, 0);
    return {
      start: ymd(first),
      end: ymd(last),
      label: `${cal.cursor.getFullYear()}年${cal.cursor.getMonth() + 1}月`,
    };
  }
  const end = addDays(cal.weekStart, 6);
  const sameYear = cal.weekStart.getFullYear() === end.getFullYear();
  return {
    start: ymd(cal.weekStart),
    end: ymd(end),
    label: `${sameYear ? '' : cal.weekStart.getFullYear() + '年'}${cal.weekStart.getMonth() + 1}月${cal.weekStart.getDate()}日 – ${end.getMonth() + 1}月${end.getDate()}日`,
  };
}

function calendarHTML() {
  const cal = state.calendar;
  const today = todayStr();
  const period = calendarPeriodInfo();
  const summary = activeOrders().filter((o) => o.date >= period.start && o.date <= period.end);
  const sumTotal = summary.reduce((s, o) => s + o.totalCents, 0);
  const sumPaid = summary.reduce((s, o) => s + o.paidCents, 0);
  const confirmed = summary.filter((o) => o.status === 'confirmed').length;
  const pending = summary.filter((o) => o.status === 'pending').length;
  const mode = cal.mode;

  let main = '';
  if (mode === 'month') {
    const y = cal.cursor.getFullYear();
    const m = cal.cursor.getMonth();
    const first = new Date(y, m, 1);
    const gridStart = startOfWeek(first);
    const last = new Date(y, m + 1, 0);
    const days = Math.round((last - gridStart) / 86400000) + 1;
    const totalCells = Math.ceil(days / 7) * 7;
    const weekdays = ['一', '二', '三', '四', '五', '六', '日'];
    let cells = '';
    for (let i = 0; i < totalCells; i++) {
      const date = addDays(gridStart, i);
      const ds = ymd(date);
      const inMonth = date.getMonth() === m;
      const isToday = ds === today;
      const list = inMonth ? ordersOnDate(ds) : [];
      const chips = list
        .slice(0, 3)
        .map((o) => `<span class="cal-chip ${STATUS[o.status].cls}" data-action="open-order" data-id="${o.id}" title="${esc(maskName(o.clientName))} ${esc(orderTimeRangeText(o))}">${esc(o.startTime)} ${esc(maskName(o.clientName))}</span>`)
        .join('');
      const dots = list.slice(0, 4).map((o) => `<span class="cal-dot ${STATUS[o.status].cls}"></span>`).join('');
      cells += `<div class="cal-cell${inMonth ? '' : ' out'}${isToday ? ' today' : ''}${list.length ? ' has-orders' : ''}" data-action="open-day" data-date="${ds}">
        <div class="cal-cell-head"><span class="cal-daynum">${date.getDate()}</span>${isToday ? '<span class="cal-today-label">今天</span>' : ''}${list.length > 3 ? `<span class="cal-more">+${list.length - 3}</span>` : ''}</div>
        <div class="cal-chips">${chips}</div>
        <div class="cal-dots">${dots}</div>
      </div>`;
    }
    main = `<div class="cal-grid-wrap">
      <div class="cal-weekdays">${weekdays.map((w) => `<span>周${w}</span>`).join('')}</div>
      <div class="cal-grid">${cells}</div>
    </div>`;
  } else {
    let cols = '';
    const calEnd = addDays(cal.weekStart, 6);
    for (let i = 0; i < 7; i++) {
      const date = addDays(cal.weekStart, i);
      const ds = ymd(date);
      const isToday = ds === today;
      const list = ordersOnDate(ds);
      cols += `<article class="week-col${isToday ? ' today' : ''}${i >= 5 ? ' weekend' : ''}${list.length ? ' has-orders' : ''}">
        <header class="week-head" data-action="open-day" data-date="${ds}">
          <div class="week-head-main"><span class="week-dow">周${'日一二三四五六'[date.getDay()]}</span><strong>${date.getDate()}</strong></div>
          <div class="week-head-side"><span class="week-mon">${date.getMonth() + 1}月</span>${isToday ? '<span class="week-today">今天</span>' : ''}</div>
        </header>
        <div class="week-list">
          ${
            list.length
              ? list
                  .map(
                    (o) => `<button type="button" class="week-order ${STATUS[o.status].cls}" data-action="open-order" data-id="${o.id}">
                      <span class="week-time">${esc(orderTimeRangeText(o))}</span>
                      <strong>${esc(maskName(o.clientName))}</strong>
                      <span class="week-sub">${esc(o.packageName || '未选套餐')}</span>
                      <span class="week-loc">${icon('pin')}${esc(o.location ? maskLocation(o.location) : '地点待定')}</span>
                    </button>`,
                  )
                  .join('')
              : '<div class="week-free">空闲</div>'
          }
        </div>
        <button type="button" class="week-add" data-action="new-order" data-date="${ds}">${icon('plus')}${isMakeup ? '约妆' : '排单'}</button>
      </article>`;
    }
    main = `<div class="week-grid">${cols}</div>`;
  }

  return `${pageHead({
    eyebrow: 'CALENDAR',
    title: '日历',
    sub: '一眼看清哪天有空、哪天已排满。点日期可以看到当天全部安排。',
    actions: `<button type="button" class="btn primary" data-action="new-order">${icon('plus')}${isMakeup ? '新增约妆' : '新增排单'}</button>`,
  })}
  ${scheduleTabsHTML('calendar')}
  <div class="cal-toolbar">
    <div class="cal-nav">
      <button type="button" class="icon-btn" data-action="cal-prev" aria-label="上一${mode === 'month' ? '月' : '周'}">${icon('chevron-left')}</button>
      <h2 class="cal-period">${esc(period.label)}</h2>
      <button type="button" class="icon-btn" data-action="cal-next" aria-label="下一${mode === 'month' ? '月' : '周'}">${icon('chevron-right')}</button>
      <button type="button" class="btn ghost sm cal-today-btn" data-action="cal-today">回到今天</button>
    </div>
    <div class="segmented">
      <button type="button" class="${mode === 'month' ? 'on' : ''}" data-action="cal-mode" data-mode="month">月历</button>
      <button type="button" class="${mode === 'week' ? 'on' : ''}" data-action="cal-mode" data-mode="week">周视图</button>
    </div>
  </div>
  <div class="cal-summary">
    <span class="cal-sum-item"><strong>${summary.length}</strong> 场拍摄</span>
    <span class="cal-sum-item">已定档 <strong>${confirmed}</strong></span>
    <span class="cal-sum-item">待确认 <strong>${pending}</strong></span>
    <span class="cal-sum-item">预计 <strong>${money(sumTotal)}</strong></span>
    <span class="cal-sum-item">已收 <strong>${money(sumPaid)}</strong></span>
  </div>
  ${main}`;
}

/* ------------------------------ 动作库 ------------------------------ */

function poseCardHTML(p) {
  return `<article class="pose-card" data-action="open-pose" data-id="${p.id}">
    <div class="pose-thumb">
      <img src="${esc(p.thumbUrl)}" alt="${esc(p.title)}" loading="lazy" onerror="this.onerror=null;this.src='${esc(p.url)}'">
      <span class="pose-cat">${esc(p.category)} · ${esc(p.poseType)}</span>
      ${p.sample ? '<span class="pose-sample">示例</span>' : ''}
      <button type="button" class="fav-btn${p.favorite ? ' on' : ''}" data-action="toggle-pose-fav" data-id="${p.id}" aria-label="${p.favorite ? '取消收藏' : '收藏'}">${icon('heart', p.favorite ? 'fill' : '')}</button>
    </div>
    <div class="pose-info">
      <h3>${esc(p.title || '未命名动作')}</h3>
      ${(p.roles || []).length ? `<div class="pose-roles">${p.roles.slice(0, 3).map((r) => `<span class="role-chip sm">${esc(r)}</span>`).join('')}</div>` : ''}
      <div class="pose-tags">${p.tags.slice(0, 3).map((t) => `<span>#${esc(t)}</span>`).join('')}${p.tags.length > 3 ? `<span class="more-tags">+${p.tags.length - 3}</span>` : ''}</div>
    </div>
  </article>`;
}

function posesHTML() {
  const all = poseLib();
  const cols = state.data.collections;
  const aiReady = aiConfigured();
  return `${pageHead({
    eyebrow: 'POSE LIBRARY',
    title: '动作库',
    sub: `${all.length} 个动作 · ${cols.length} 个动作集。把好看的姿势存进来，下次拍摄直接挑。`,
    actions: `<button type="button" class="btn ghost" data-action="open-archive-import" data-kind="pose">${icon('folder')}导入压缩包</button><button type="button" class="btn ghost" data-action="open-collections">${icon('folder')}动作集</button><button type="button" class="btn primary" data-action="open-upload">${icon('upload')}上传动作</button>`,
  })}
  ${inspirationTabsHTML('poses')}
  ${
    aiReady
      ? ''
      : `<div class="tip-banner">${icon('sparkles')}<span>配置 AI 视觉模型后，上传动作可以自动识别标题与标签；当然，手动打标签也完全够用。</span><button type="button" class="link" data-action="nav" data-route="settings">去配置</button></div>`
  }
  <div class="search-row">
    <div class="search-box">${icon('search')}<input id="poseSearch" type="search" placeholder="搜索动作、标签或场景，比如：回眸、台阶、逆光" value="${esc(state.poseUI.q)}" autocomplete="off"></div>
  </div>
  <div id="poseResults">${poseResultsHTML()}</div>`;
}

function poseResultsHTML() {
  const all = poseLib();
  const f = state.poseUI;
  const categoriesPresent = categories().filter((c) => all.some((p) => p.category === c));
  const tagCounts = new Map();
  for (const p of all) for (const t of p.tags) tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
  const topTags = [...tagCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 14);
  const cols = state.data.collections;
  const filtered = filteredPoses();
  const hasFilter = f.category !== '全部' || !!f.poseType || !!f.tag || f.favorite || !!f.collection || !!f.q.trim();

  const filterPanel = `<div class="pose-filter-panel">
    <div class="filter-line">
      <span class="filter-label">分类</span>
      <div class="chip-scroll">
        <button type="button" class="chip${f.category === '全部' ? ' on' : ''}" data-action="set-pose-filter" data-key="category" data-value="全部">全部<span class="chip-num">${all.length}</span></button>
        ${categoriesPresent
          .map((c) => {
            const n = all.filter((p) => p.category === c).length;
            return `<button type="button" class="chip${f.category === c ? ' on' : ''}" data-action="set-pose-filter" data-key="category" data-value="${esc(c)}">${esc(c)}<span class="chip-num">${n}</span></button>`;
          })
          .join('')}
      </div>
    </div>
    <div class="filter-line">
      <span class="filter-label">动作集</span>
      <div class="chip-scroll">
        <button type="button" class="chip${!f.collection ? ' on' : ''}" data-action="set-pose-filter" data-key="collection" data-value="">全部</button>
        ${cols
          .map((c) => `<button type="button" class="chip${f.collection === c.id ? ' on' : ''}" data-action="set-pose-filter" data-key="collection" data-value="${c.id}">${esc(c.name)}<span class="chip-num">${c.poseIds.length}</span></button>`)
          .join('')}
      </div>
    </div>
    <div class="filter-line">
      <span class="filter-label">筛选</span>
      <div class="chip-scroll">
        <select id="poseTypeFilter" class="filter-select" aria-label="按姿态筛选">
          <option value="">全部姿态</option>
          ${poseTypes().map((t) => `<option value="${esc(t)}"${f.poseType === t ? ' selected' : ''}>${esc(t)}</option>`).join('')}
        </select>
        <button type="button" class="chip${f.favorite ? ' on' : ''}" data-action="set-pose-filter" data-key="favorite" data-value="1">${icon('heart', f.favorite ? 'fill' : '')}只看收藏</button>
        ${topTags
          .map(([t, n]) => `<button type="button" class="tag-chip${f.tag === t ? ' on' : ''}" data-action="set-pose-filter" data-key="tag" data-value="${esc(t)}">#${esc(t)}<span>${n}</span></button>`)
          .join('')}
      </div>
    </div>
    <div class="pose-filter-foot">
      <span>${hasFilter ? `筛选出 ${filtered.length} / ${all.length} 个动作` : `共 ${all.length} 个动作`}</span>
      ${hasFilter ? `<button type="button" class="link" data-action="pose-clear-filters">清空筛选</button>` : ''}
    </div>
  </div>`;

  let grid;
  if (!all.length) {
    grid = `<div class="empty-state big">
      <span class="empty-ico">${icon('image')}</span>
      <h3>动作库还是空的</h3>
      <p>把你喜欢的姿势参考图存进来，按分类、标签、动作集整理；排单时可以一键关联给某场拍摄。</p>
      <button type="button" class="btn primary" data-action="open-upload">${icon('upload')}上传第一批动作</button>
    </div>`;
  } else if (!filtered.length) {
    grid = `<div class="empty-state">
      <span class="empty-ico">${icon('search')}</span>
      <h3>没有找到匹配的动作</h3>
      <p>换个关键词，或者清空筛选再找找。</p>
      <button type="button" class="btn ghost" data-action="pose-clear-filters">清空筛选</button>
    </div>`;
  } else {
    grid = `<div class="pose-grid">${filtered.map(poseCardHTML).join('')}</div>`;
  }

  return `${all.length ? filterPanel : ''}${grid}`;
}

function paintPoseResults() {
  const el = $('#poseResults');
  if (el) el.innerHTML = poseResultsHTML();
}

/* ------------------------------ 个人作品 ------------------------------ */

function filteredWorks() {
  const ui = state.workUI;
  const q = ui.q.trim().toLowerCase();
  return workLib()
    .filter((p) => {
      if (p.deleted) return false;
      if (ui.favorite && !p.favorite) return false;
      if (!q) return true;
      const e = p.exif || {};
      const hay = [p.title, p.note, ...(p.tags || []), ...(p.roles || []), e.make, e.model, e.lens, e.dateTime].join(' ').toLowerCase();
      return q.split(/\s+/).every((word) => hay.includes(word));
    })
    .sort((a, b) => b.id - a.id);
}

function workGearParts(p) {
  const e = p.exif || {};
  const parts = [];
  const cam = [e.make, e.model].filter(Boolean).join(' ');
  if (cam) parts.push(cam);
  if (e.focalLength) parts.push(`${Math.round(Number(e.focalLength) * 10) / 10}mm`);
  if (e.fNumber) parts.push(`f/${Number(e.fNumber)}`);
  return parts;
}

function fmtExposure(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n >= 1) return `${Math.round(n * 10) / 10}s`;
  return `1/${Math.round(1 / n)}s`;
}

function workExifHTML(p) {
  const e = p.exif || {};
  const rows = [];
  const cam = [e.make, e.model].filter(Boolean).join(' ');
  if (cam) rows.push(['相机', cam]);
  if (e.lens) rows.push(['镜头', e.lens]);
  if (e.focalLength) rows.push(['焦距', `${Math.round(Number(e.focalLength) * 10) / 10}mm`]);
  if (e.fNumber) rows.push(['光圈', `f/${Number(e.fNumber)}`]);
  if (e.exposureTime) rows.push(['快门', fmtExposure(e.exposureTime)]);
  if (e.iso) rows.push(['ISO', String(e.iso)]);
  if (e.dateTime) rows.push(['拍摄时间', String(e.dateTime).slice(0, 16)]);
  if (e.width && e.height) rows.push(['尺寸', `${e.width} × ${e.height}`]);
  if (!rows.length) return '';
  return `<div class="work-exif"><span class="field-label">拍摄参数</span><div class="work-exif-grid">${rows
    .map(([k, v]) => `<div><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`)
    .join('')}</div></div>`;
}

function workCardHTML(p) {
  const gear = workGearParts(p);
  const selecting = !!state.workUI.selecting;
  const selected = selecting && state.workUI.selected.includes(p.id);
  return `<article class="work-card${selected ? ' selected' : ''}" data-action="${selecting ? 'work-select' : 'open-work'}" data-id="${p.id}">
    <div class="work-thumb">
      <img src="${esc(p.thumbUrl)}" alt="${esc(p.title || '作品')}" loading="lazy">
      ${p.sample ? '<span class="pose-sample">示例</span>' : ''}
      ${selecting ? `<span class="work-select-dot${selected ? ' on' : ''}">${selected ? icon('check') : ''}</span>` : `<button type="button" class="fav-btn${p.favorite ? ' on' : ''}" data-action="toggle-pose-fav" data-id="${p.id}" aria-label="${p.favorite ? '取消收藏' : '收藏'}">${icon('heart', p.favorite ? 'fill' : '')}</button>`}
      ${gear.length ? `<span class="work-gear">${esc(gear.slice(0, 2).join(' · '))}</span>` : ''}
    </div>
    <div class="work-info">
      <h3>${esc(p.title || '未命名作品')}</h3>
      ${(p.roles || []).length ? `<div class="pose-roles">${p.roles.slice(0, 3).map((r) => `<span class="role-chip sm">${esc(r)}</span>`).join('')}</div>` : ''}
      <div class="pose-tags">${(p.tags || []).slice(0, 4).map((t) => `<span>#${esc(t)}</span>`).join('')}${(p.tags || []).length > 4 ? `<span class="more-tags">+${p.tags.length - 4}</span>` : ''}</div>
    </div>
  </article>`;
}

function workResultsHTML() {
  const all = activeWorks();
  const list = filteredWorks();
  const ui = state.workUI;
  const hasFilter = !!ui.q.trim() || ui.favorite;
  const trashCount = workTrashLib().length;
  if (!all.length) {
    return `<div class="empty-state big">
      <span class="empty-ico">${icon('works')}</span>
      <h3>还没有个人作品</h3>
      <p>把拍完的照片传进来，自动读取相机、镜头、焦距等 EXIF 参数；之后可以按标签、角色和收藏整理，也能做成样片拼图或接单海报。</p>
      <button type="button" class="btn primary" data-action="open-work-upload">${icon('upload')}上传第一批作品</button>
      ${trashCount ? `<button type="button" class="btn ghost" data-action="work-trash-open">${icon('trash')}回收站里还有 ${trashCount} 张</button>` : ''}
    </div>`;
  }
  if (!list.length) {
    return `<div class="empty-state"><span class="empty-ico">${icon('search')}</span><h3>没有符合条件的作品</h3><p>换一个关键词，或者取消「只看收藏」。</p></div>`;
  }
  return `${ui.selecting ? `<div class="work-bulkbar">
      <span class="bulk-count">已选 ${ui.selected.length} 张</span>
      <div class="bulk-actions">
        <button type="button" class="btn ghost sm" data-action="work-select-all">${ui.selected.length === list.length ? '取消全选' : '全选'}</button>
        <button type="button" class="btn ghost sm" data-action="work-batch-fav" ${ui.selected.length ? '' : 'disabled'}>${icon('heart')}收藏</button>
        <button type="button" class="btn ghost sm" data-action="work-batch-trash" ${ui.selected.length ? '' : 'disabled'}>${icon('trash')}移入回收站</button>
      </div>
    </div>` : ''}
    <div class="results-meta"><span>当前 ${list.length} 张${hasFilter ? `（共 ${all.length} 张）` : ''}</span></div>
    <div class="works-grid">${list.map(workCardHTML).join('')}</div>`;
}

function worksHTML() {
  const all = activeWorks();
  const trashCount = workTrashLib().length;
  const selecting = !!state.workUI.selecting;
  return `${pageHead({
    eyebrow: 'PORTFOLIO',
    title: '个人作品',
    sub: `${all.length} 张作品。自动读取 EXIF 拍摄参数；标签、收藏、备注都会保存在本机。`,
    actions: `<button type="button" class="btn ghost" data-action="nav" data-route="studio">${icon('aperture')}工坊</button><button type="button" class="btn ghost" data-action="open-archive-import" data-kind="work">${icon('folder')}导入压缩包</button><button type="button" class="btn ghost" data-action="work-trash-open">${icon('trash')}回收站${trashCount ? `（${trashCount}）` : ''}</button><button type="button" class="btn ghost${selecting ? ' on' : ''}" data-action="work-select-mode">${icon('check')}${selecting ? '完成' : '多选'}</button><button type="button" class="btn primary" data-action="open-work-upload">${icon('upload')}上传作品</button>`,
  })}
  <div class="search-row">
    <div class="search-box">${icon('search')}<input id="workSearch" type="search" placeholder="搜索作品标题、标签、器材、备注…" value="${esc(state.workUI.q)}" autocomplete="off"></div>
    <button type="button" class="chip${state.workUI.favorite ? ' on' : ''}" data-action="work-fav-filter">${icon('heart', state.workUI.favorite ? 'fill' : '')}只看收藏</button>
  </div>
  <div id="workResults">${workResultsHTML()}</div>`;
}

function paintWorkResults() {
  const el = $('#workResults');
  if (el) el.innerHTML = workResultsHTML();
}

function workTrashModalHTML() {
  const list = workTrashLib().sort((a, b) => b.id - a.id);
  const inner = `<div class="modal-head">
      <div><p class="eyebrow">RECYCLE BIN</p><h2>${isMakeup ? '案例回收站' : '作品回收站'}</h2><p class="modal-sub">原图和标签仍保留在这里，可以恢复，也可以彻底删除。</p></div>
      <button type="button" class="icon-btn" data-action="close-modal" aria-label="关闭">${icon('x')}</button>
    </div>
    <div class="modal-body">
      ${
        list.length
          ? `<div class="trash-list">${list
              .map(
                (p) => `<div class="trash-item">
                  <img src="${esc(p.thumbUrl)}" alt="${esc(p.title || '作品')}" loading="lazy">
                  <div class="trash-main"><strong>${esc(p.title || '未命名作品')}</strong><span>${(p.tags || []).slice(0, 4).map((t) => `#${esc(t)}`).join(' ') || '无标签'}</span></div>
                  <div class="trash-actions">
                    <button type="button" class="btn ghost sm" data-action="work-restore" data-id="${p.id}">${icon('refresh')}恢复</button>
                    <button type="button" class="btn ghost sm danger" data-action="work-purge" data-id="${p.id}">${icon('trash')}彻底删除</button>
                  </div>
                </div>`,
              )
              .join('')}</div>`
          : `<div class="empty-state small"><span class="empty-ico">${icon('trash')}</span><h3>回收站是空的</h3><p>移入回收站的图片会出现在这里。</p></div>`
      }
    </div>
    <div class="modal-foot">
      ${list.length ? `<button type="button" class="link-danger" data-action="work-empty-trash">${icon('trash')}清空回收站</button>` : ''}
      <button type="button" class="btn ghost" data-action="close-modal">关闭</button>
    </div>`;
  return modalWrap(inner, 'md');
}

/* ------------------------------ 在线图源 ------------------------------ */

function extLinkAttrs() {
  return IS_MOBILE_APP ? 'target="_self"' : 'target="_blank" rel="noopener noreferrer"';
}

function onlineSearchUrl(platform, query) {
  const q = String(query || '').trim();
  if (platform === 'xhs') return `https://www.xiaohongshu.com/search_result?keyword=${encodeURIComponent(q)}`;
  return `https://www.douyin.com/search/${encodeURIComponent(q)}`;
}

function openInspiration(platform, query) {
  const q = String(query ?? '').trim();
  if (!q) {
    toast('先输入角色、动作或风格，或者点一个灵感标签', 'info');
    return;
  }
  const isXhs = platform === 'xhs' || platform === 'red';
  const plat = isXhs ? 'xhs' : 'douyin';
  const label = isXhs ? '小红书' : '抖音';
  const native = window.GatoNative;
  if (native && typeof native.openSearchApp === 'function') {
    try {
      const raw = String(native.openSearchApp(plat, q) || '');
      let res = {};
      try {
        res = JSON.parse(raw);
      } catch {
        res = { ok: true };
      }
      if (res && res.ok) {
        if (res.via === 'search') toast(`已在${label}中搜索「${q.slice(0, 18)}${q.length > 18 ? '…' : ''}」`, 'ok');
        else if (res.via === 'app') toast(res.message || `已打开${label}，搜索词已复制，可直接粘贴搜索`, 'ok');
        else if (res.via === 'web') toast(res.message || `没有检测到${label} App，已用浏览器打开`, 'info');
        else if (res.message) toast(res.message, 'info');
        return;
      }
      if (res && res.error) {
        toast(res.error, 'error');
        return;
      }
    } catch {
      /* 原生方法异常时退回浏览器 */
    }
  }
  const url = onlineSearchUrl(plat, q);
  if (IS_MOBILE_APP) window.location.href = url;
  else window.open(url, '_blank', 'noopener,noreferrer');
}

function addOnlineQueryTerm(term) {
  const t = String(term ?? '').trim();
  if (!t) return;
  const tokens = String(state.onlineUI.q || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!tokens.includes(t)) tokens.push(t);
  state.onlineUI.q = tokens.join(' ');
  paintOnlineQuery();
  const input = $('#onlineQuery');
  if (input) input.blur();
}

function inspirationTabsHTML(active) {
  return `<div class="inspiration-tabs" role="tablist" aria-label="找动作">
    <button type="button" class="insp-tab${active === 'poses' ? ' on' : ''}" data-action="nav" data-route="poses">${icon('image')}动作库</button>
    <button type="button" class="insp-tab${active === 'online' ? ' on' : ''}" data-action="nav" data-route="online">${icon('search')}随机动作</button>
    <button type="button" class="insp-tab${active === 'roles' ? ' on' : ''}" data-action="nav" data-route="roles">${icon('users')}角色库</button>
  </div>`;
}

function scheduleTabsHTML(active) {
  return `<div class="inspiration-tabs" role="tablist" aria-label="${isMakeup ? '约妆与日历' : '排单与日历'}">
    <button type="button" class="insp-tab${active === 'orders' ? ' on' : ''}" data-action="nav" data-route="orders">${icon('book')}${isMakeup ? '约妆' : '排单'}</button>
    <button type="button" class="insp-tab${active === 'calendar' ? ' on' : ''}" data-action="nav" data-route="calendar">${icon('calendar')}日历</button>
  </div>`;
}

function onlineRoleItems() {
  const map = new Map();
  for (const o of sortOrdersDesc(state.data?.orders || [])) {
    for (const r of orderRoles(o)) map.set(r, (map.get(r) || 0) + 1);
  }
  for (const p of state.data?.poses || []) for (const r of p.roles || []) map.set(r, (map.get(r) || 0) + 1);
  return [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN')).slice(0, 18);
}

function onlineChipHTML(q, label, sub = '') {
  const tokens = String(state.onlineUI.q || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const on = tokens.includes(String(q).trim());
  return `<button type="button" class="online-chip${on ? ' on' : ''}" data-action="online-chip" data-q="${esc(q)}"><span>${esc(label)}</span>${sub ? `<em>${esc(sub)}</em>` : ''}</button>`;
}

function onlineSelectedText() {
  const tokens = String(state.onlineUI.q || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return tokens.length ? tokens.join(' + ') : '还没有，点下面的标签或角色可以追加多个';
}

function onlineMode() {
  return ONLINE_MODES.find((m) => m.key === state.onlineUI.mode) || ONLINE_MODES[0];
}

function onlinePageItems(pool, page, size) {
  const src = Array.isArray(pool) ? pool.filter(Boolean) : [];
  if (!src.length) return [];
  const start = ((Number(page) || 0) * size) % src.length;
  const out = [];
  for (let i = 0; i < size && i < src.length; i++) out.push(src[(start + i) % src.length]);
  return out;
}

function onlineRolePool() {
  const user = onlineRoleItems().map(([r]) => r);
  return [...new Set([...user, ...ONLINE_CHARACTER_POOL])];
}

function onlineGroupItems(key) {
  const page = state.onlineUI.charPage || 0;
  if (key === 'role') return onlinePageItems(onlineRolePool(), page, 6);
  if (key === 'work') return onlinePageItems(ONLINE_WORK_POOL, page, 6);
  return ONLINE_GROUP_ITEMS[key] || [];
}

function onlineHTML() {
  const q = state.onlineUI.q || '';
  const mode = onlineMode();
  const groups = mode.groups
    .map((key) => ({ key, label: ONLINE_GROUP_LABELS[key], items: onlineGroupItems(key) }))
    .filter((g) => g.items.length);
  return `${pageHead({
    eyebrow: 'RANDOM ACTIONS',
    title: '随机动作',
    sub: '拍照姿势 / 漫展场照 / 角色立绘三类随机动作搜索：点标签组合搜索词，再跳转抖音 / 小红书；只拼接搜索词，不抓取或保存第三方内容。',
  })}
  ${inspirationTabsHTML('online')}
  <section class="online-search-card">
    <div class="online-search-bar">
      <span class="online-search-ico">${icon('search')}</span>
      <input id="onlineQuery" type="search" placeholder="输入角色、动作、场景或风格" value="${esc(q)}" autocomplete="off">
      <button type="button" class="online-search-clear" data-action="online-clear-query" title="清空搜索词">清空</button>
      <button type="button" class="online-mic-btn${onlineVoice.active ? ' listening' : ''}" id="onlineVoiceBtn" data-action="online-voice" aria-label="语音输入搜索词" title="语音输入搜索词">${icon('mic')}</button>
    </div>
    <div class="online-mode-tabs" role="tablist" aria-label="搜索类型">
      ${ONLINE_MODES.map((m) => `<button type="button" class="online-mode-tab${m.key === mode.key ? ' on' : ''}" data-action="online-mode" data-mode="${m.key}">${m.label}</button>`).join('')}
    </div>
    <div class="online-go-row">
      <button type="button" class="btn online-go-douyin" data-action="online-go" data-platform="douyin">${icon('search')}搜抖音<span class="online-go-arrow">↗</span></button>
      <button type="button" class="btn online-go-xhs xhs-btn" data-action="online-go" data-platform="xhs">${icon('search')}搜小红书<span class="online-go-arrow">↗</span></button>
    </div>
  </section>
  <section class="online-tags-card">
    <div class="online-tags-head">
      <h2>搜索标签</h2>
      <button type="button" class="online-shuffle-btn" data-action="online-shuffle">换一批角色 / IP</button>
    </div>
    <div class="online-tag-groups">
      ${groups
        .map(
          (g) => `<div class="online-tag-row" data-group="${g.key}"><span class="online-tag-cat">${g.label}</span><div class="online-tag-chips">${g.items.map((item) => onlineChipHTML(item, item)).join('')}</div></div>`,
        )
        .join('')}
    </div>
    <p class="online-tags-hint">点标签追加到搜索词，可多选组合；再点一次取消。选好后点上面的「搜抖音 / 搜小红书」。</p>
  </section>`;
}

function paintOnlineQuery() {
  const el = $('#onlineQuery');
  if (el) el.value = state.onlineUI.q || '';
  const sel = $('#onlineSelectedText');
  if (sel) sel.textContent = onlineSelectedText();
  const tokens = new Set(
    String(state.onlineUI.q || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean),
  );
  document.querySelectorAll('.online-chip[data-q]').forEach((chip) => {
    chip.classList.toggle('on', tokens.has(String(chip.dataset.q || '').trim()));
  });
}

/* ------------------------------ 样片 / 海报工坊 ------------------------------ */

const STUDIO_TEMPLATES = [
  { id: 'row', name: '经典横排', kind: 'collage', max: 3, hint: '横排 1–3 张' },
  { id: 'magazine', name: '杂志 1+2', kind: 'collage', max: 3, hint: '1 大 + 最多 2 小' },
  { id: 'grid', name: '经典宫格', kind: 'collage', max: 4, hint: '2×2 宫格' },
  { id: 'film', name: '暗房胶片', kind: 'collage', max: 3, hint: '暗底 + 拍摄参数' },
  { id: 'poster', name: '接单海报 · 暖色', kind: 'poster', max: 1, hint: '照片 + 价目 + 二维码' },
  { id: 'posterDark', name: '接单海报 · 暗房', kind: 'poster', max: 1, hint: '深色高级感' },
];
function studioTemplate(id) {
  return STUDIO_TEMPLATES.find((t) => t.id === id) || STUDIO_TEMPLATES[0];
}
function ensureStudioState() {
  const s = state.studio;
  const works = activeWorks();
  if (!s.inited) {
    s.inited = true;
    s.title = settings().studio_name || 'Gato';
    s.subtitle = '个人写真 / Cos 正片 · 档期预约';
    s.price = '¥699 起';
    s.contact = '';
    s.qr = '';
    s.packageId = '';
    s.template = 'row';
    const initial = state.workUI.selected && state.workUI.selected.length ? state.workUI.selected : works.slice(0, 4).map((p) => p.id);
    s.selected = initial.filter((id) => works.some((p) => p.id === id)).slice(0, 4);
  }
  s.selected = (s.selected || []).filter((id) => works.some((p) => p.id === id));
  return s;
}

function studioHTML() {
  const s = ensureStudioState();
  const tpl = studioTemplate(s.template);
  const works = activeWorks();
  const pkgOptions = state.data.packages
    .map((p) => `<option value="${p.id}"${String(s.packageId) === String(p.id) ? ' selected' : ''}>${esc(p.name)} · ¥${fmtMoney(p.priceCents)}</option>`)
    .join('');
  return `${pageHead({
    eyebrow: 'STUDIO',
    title: '样片 / 海报工坊',
    sub: '选几张作品，套用样片拼图或接单海报模板；导出的图片保存在本地，不会加水印。',
  })}
  <div class="studio-layout">
    <div class="studio-preview-col">
      <div class="studio-canvas-card"><canvas id="studioCanvas" width="1080" height="1440" aria-label="海报预览"></canvas></div>
      <p class="hint">预览为 1080×1440 PNG；手机上保存到相册，电脑端下载到浏览器下载目录。</p>
    </div>
    <div class="studio-controls">
      <section class="studio-panel">
        <h3><em class="step-idx">01</em>选模板</h3>
        <div class="chip-wrap studio-templates">${STUDIO_TEMPLATES.map((t) => `<button type="button" class="chip${s.template === t.id ? ' on' : ''}" data-action="studio-template" data-id="${t.id}">${esc(t.name)}</button>`).join('')}</div>
        <p class="hint">${esc(tpl.hint)}${tpl.kind === 'poster' ? ' · 最多选 1 张作品' : ` · 最多选 ${tpl.max} 张作品`}</p>
      </section>
      <section class="studio-panel">
        <h3><em class="step-idx">02</em>选作品 <span class="studio-sel-count">已选 ${s.selected.length} / ${tpl.max}</span></h3>
        ${works.length ? `<div class="studio-works">${works.map((p) => `<button type="button" class="studio-work${s.selected.includes(p.id) ? ' selected' : ''}" data-action="studio-toggle-work" data-id="${p.id}"><img src="${esc(p.thumbUrl)}" alt="${esc(p.title || '作品')}" loading="lazy"><span>${s.selected.includes(p.id) ? icon('check') : ''}</span></button>`).join('')}</div>` : `<p class="muted">还没有作品。先到「个人作品」上传照片，再回来做拼图或海报。</p>`}
        ${state.workUI.selected && state.workUI.selected.length ? `<p class="hint">作品页选中的作品已带入工坊。</p>` : ''}
      </section>
      <section class="studio-panel">
        <h3><em class="step-idx">03</em>文案与联系方式</h3>
        <label class="field"><span>标题</span><input id="studioTitle" value="${esc(s.title)}" maxlength="40" autocomplete="off" placeholder="工作室名 / 主标题"></label>
        <label class="field"><span>副标题 / 套餐卖点</span><textarea id="studioSubtitle" rows="2" maxlength="140" placeholder="如：个人写真 / Cos 正片 · 档期预约">${esc(s.subtitle)}</textarea></label>
        <label class="field"><span>从套餐带入文案</span><select id="studioPackage"><option value="">手动填写</option>${pkgOptions}</select></label>
        <label class="field"><span>价格 / 档期</span><input id="studioPrice" value="${esc(s.price)}" maxlength="40" autocomplete="off" placeholder="如：¥699 起"></label>
        <label class="field"><span>联系方式 / 约拍方式</span><textarea id="studioContact" rows="2" maxlength="140" placeholder="如：微信 gato_photo / 备注「约拍」">${esc(s.contact)}</textarea></label>
        <label class="field"><span>二维码内容（可选）</span><input id="studioQr" value="${esc(s.qr)}" maxlength="200" autocomplete="off" placeholder="微信号 / 二维码链接；留空不画二维码"></label>
        <div class="studio-actions"><button type="button" class="btn primary" data-action="studio-save">${icon('download')}保存 1080×1440 图片</button></div>
      </section>
    </div>
  </div>`;
}

function loadStudioImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片加载失败'));
    img.src = url;
  });
}

function studioRoundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function studioImageCover(ctx, img, x, y, w, h, radius) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const scale = Math.max(w / iw, h / ih);
  const sw = w / scale;
  const sh = h / scale;
  const sx = (iw - sw) / 2;
  const sy = (ih - sh) / 2;
  ctx.save();
  studioRoundRect(ctx, x, y, w, h, radius || 0);
  ctx.clip();
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  ctx.restore();
}

function studioWrapText(ctx, text, x, y, maxWidth, lineHeight, opts = {}) {
  const { font, color, align = 'left', maxLines = 3 } = opts;
  if (font) ctx.font = font;
  if (color) ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  const lines = [];
  for (const para of String(text ?? '').split(/\n/)) {
    let cur = '';
    for (const ch of para) {
      const test = cur + ch;
      if (cur && ctx.measureText(test).width > maxWidth) {
        lines.push(cur);
        cur = ch;
      } else {
        cur = test;
      }
      if (lines.length >= maxLines) break;
    }
    if (lines.length < maxLines) lines.push(cur);
    if (lines.length >= maxLines) break;
  }
  let yy = y;
  for (const line of lines.slice(0, maxLines)) {
    const tx = align === 'center' ? x + maxWidth / 2 : align === 'right' ? x + maxWidth : x;
    ctx.fillText(line, tx, yy);
    yy += lineHeight;
  }
  return yy;
}

function studioQRDataUrl(text) {
  if (!text || typeof window.qrcode !== 'function') return '';
  try {
    const qr = window.qrcode(0, 'M');
    qr.addData(String(text).slice(0, 200));
    qr.make();
    return qr.createDataURL(6, 2);
  } catch {
    return '';
  }
}

let studioPreviewTimer = null;
let studioDrawSeq = 0;
function scheduleStudioPreview() {
  if (studioPreviewTimer) clearTimeout(studioPreviewTimer);
  studioPreviewTimer = setTimeout(() => {
    studioPreviewTimer = null;
    renderStudioCanvas().catch(() => {});
  }, 70);
}

async function renderStudioCanvas() {
  const canvas = $('#studioCanvas');
  if (!canvas) return;
  const s = ensureStudioState();
  const tpl = studioTemplate(s.template);
  const works = s.selected.map((id) => getPose(id)).filter((p) => p && isWork(p) && !p.deleted).slice(0, tpl.max);
  const imgs = [];
  for (const p of works) {
    try {
      imgs.push(await loadStudioImage(p.url));
    } catch {
      imgs.push(null);
    }
  }
  let qrImg = null;
  const qrData = studioQRDataUrl(s.qr);
  if (qrData) {
    try {
      qrImg = await loadStudioImage(qrData);
    } catch {
      qrImg = null;
    }
  }
  const seq = ++studioDrawSeq;
  await new Promise((r) => setTimeout(r, 0));
  if (seq !== studioDrawSeq || !canvas.isConnected || $('#studioCanvas') !== canvas) return;
  const ctx = canvas.getContext('2d');
  const W = 1080;
  const H = 1440;
  ctx.clearRect(0, 0, W, H);
  ctx.textBaseline = 'top';
  const isPoster = tpl.kind === 'poster';
  const dark = s.template === 'film' || s.template === 'posterDark';
  const ink = dark ? '#f4ecdf' : '#221d17';
  const subtle = dark ? '#c3b6a3' : '#7f705d';
  const accent = dark ? '#e8a35f' : '#c2562f';
  const serif = "'STSong', 'SimSun', 'Noto Serif CJK SC', 'Songti SC', serif";
  const sans = "'Microsoft YaHei', 'PingFang SC', 'Noto Sans CJK SC', sans-serif";
  if (dark) {
    const g = ctx.createLinearGradient(0, 0, W, H);
    if (s.template === 'posterDark') {
      g.addColorStop(0, '#17130f');
      g.addColorStop(0.65, '#221a13');
      g.addColorStop(1, '#3a2618');
    } else {
      g.addColorStop(0, '#14110d');
      g.addColorStop(1, '#211a13');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  } else {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#fbf6ee');
    g.addColorStop(0.6, '#f4eadc');
    g.addColorStop(1, '#eadbc7');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  if (isPoster) {
    // 接单海报：左图右文
    ctx.fillStyle = accent;
    ctx.font = `700 24px ${sans}`;
    ctx.textAlign = 'left';
    ctx.fillText('GATO · PHOTOGRAPHY', 64, 52);
    ctx.fillStyle = subtle;
    ctx.font = `400 20px ${sans}`;
    ctx.fillText('档期预约 / 作品样片', 64, 86);
    // 照片
    const px = 60;
    const py = 170;
    const pw = 560;
    const ph = 800;
    ctx.save();
    if (imgs[0]) {
      studioImageCover(ctx, imgs[0], px, py, pw, ph, 26);
    } else {
      ctx.fillStyle = dark ? 'rgba(255,255,255,0.06)' : 'rgba(31,28,24,0.06)';
      studioRoundRect(ctx, px, py, pw, ph, 26);
      ctx.fill();
      ctx.fillStyle = subtle;
      ctx.font = `400 30px ${serif}`;
      ctx.textAlign = 'center';
      ctx.fillText('选择一张作品放在这里', px + pw / 2, py + ph / 2 - 20);
    }
    ctx.restore();
    ctx.strokeStyle = dark ? 'rgba(255,255,255,0.12)' : 'rgba(31,28,24,0.12)';
    ctx.lineWidth = 2;
    studioRoundRect(ctx, px, py, pw, ph, 26);
    ctx.stroke();
    // 右侧文字
    const rx = 672;
    const rw = 344;
    let ty = 170;
    ctx.textAlign = 'left';
    ty = studioWrapText(ctx, s.title || 'Gato', rx, ty, rw, 68, { font: `700 56px ${serif}`, color: ink, maxLines: 2 });
    ty += 14;
    ty = studioWrapText(ctx, s.subtitle || '', rx, ty, rw, 40, { font: `400 26px ${sans}`, color: subtle, maxLines: 4 });
    ty += 26;
    if (s.price) {
      ty = studioWrapText(ctx, s.price, rx, ty, rw, 74, { font: `700 66px ${serif}`, color: accent, maxLines: 1 });
      ty += 20;
    }
    // 二维码
    if (qrImg) {
      const qs = 170;
      const qy = 750;
      ctx.save();
      studioRoundRect(ctx, rx - 10, qy - 10, qs + 20, qs + 20, 14);
      ctx.fillStyle = '#fffdf8';
      ctx.fill();
      ctx.drawImage(qrImg, rx, qy, qs, qs);
      ctx.restore();
      ctx.fillStyle = subtle;
      ctx.font = `400 19px ${sans}`;
      ctx.textAlign = 'left';
      ctx.fillText('扫码联系 / 预约档期', rx, qy + qs + 22);
    }
    if (s.contact) {
      studioWrapText(ctx, s.contact, rx, qrImg ? 1060 : 980, rw, 34, { font: `400 22px ${sans}`, color: subtle, maxLines: 4 });
    }
    // 底部
    ctx.fillStyle = dark ? 'rgba(255,255,255,0.1)' : 'rgba(31,28,24,0.12)';
    ctx.fillRect(60, 1318, 960, 2);
    ctx.fillStyle = subtle;
    ctx.font = `400 22px ${sans}`;
    ctx.textAlign = 'left';
    ctx.fillText(`© ${new Date().getFullYear()} ${s.title || 'Gato'} · 样片与价目以实际沟通为准`, 62, 1350);
    return;
  }

  // 样片拼图：顶部标题 + 图片区 + 底部信息
  ctx.fillStyle = accent;
  ctx.font = `700 22px ${sans}`;
  ctx.textAlign = 'left';
  ctx.fillText('GATO · PHOTO WORKBENCH', 64, 50);
  ctx.fillStyle = ink;
  ctx.font = `700 58px ${serif}`;
  ctx.fillText(String(s.title || 'Gato').slice(0, 20), 62, 90);
  ctx.fillStyle = subtle;
  ctx.font = `400 24px ${sans}`;
  const subLine = String(s.subtitle || '').split(/\n/)[0].slice(0, 36);
  if (subLine) ctx.fillText(subLine, 64, 170);
  ctx.fillStyle = dark ? 'rgba(255,255,255,0.14)' : 'rgba(31,28,24,0.14)';
  ctx.fillRect(60, 226, 960, 2);

  const top = 268;
  if (s.template === 'row' || s.template === 'film') {
    const n = Math.max(1, Math.min(tpl.max, imgs.length || 1));
    const gap = 22;
    const totalW = 960;
    const w = (totalW - gap * (n - 1)) / n;
    const h = 820;
    for (let i = 0; i < n; i++) {
      const x = 60 + i * (w + gap);
      if (imgs[i]) studioImageCover(ctx, imgs[i], x, top, w, h, 18);
      else {
        ctx.fillStyle = dark ? 'rgba(255,255,255,0.06)' : 'rgba(31,28,24,0.06)';
        studioRoundRect(ctx, x, top, w, h, 18);
        ctx.fill();
        ctx.fillStyle = subtle;
        ctx.font = `400 26px ${serif}`;
        ctx.textAlign = 'center';
        ctx.fillText('选择作品', x + w / 2, top + h / 2 - 14);
      }
    }
    if (s.template === 'film') {
      const p = works[0];
      const e = p?.exif || {};
      const parts = [];
      const cam = [e.make, e.model].filter(Boolean).join(' ');
      if (cam) parts.push(cam);
      if (e.lens) parts.push(e.lens);
      if (e.focalLength) parts.push(`${Math.round(Number(e.focalLength) * 10) / 10}mm`);
      if (e.fNumber) parts.push(`f/${Number(e.fNumber)}`);
      if (e.iso) parts.push(`ISO ${e.iso}`);
      ctx.fillStyle = subtle;
      ctx.font = `400 21px ${sans}`;
      ctx.textAlign = 'left';
      ctx.fillText((parts.length ? parts.join('  ·  ') : '未读取到 EXIF 拍摄参数').slice(0, 70), 64, top + h + 22);
    }
  } else if (s.template === 'magazine') {
    const bigW = 620;
    const bigH = 820;
    if (imgs[0]) studioImageCover(ctx, imgs[0], 60, top, bigW, bigH, 20);
    else {
      ctx.fillStyle = dark ? 'rgba(255,255,255,0.06)' : 'rgba(31,28,24,0.06)';
      studioRoundRect(ctx, 60, top, bigW, bigH, 20);
      ctx.fill();
    }
    const smallX = 704;
    const smallW = 316;
    const smallH = 395;
    const slots = [
      [smallX, top],
      [smallX, top + bigH - smallH],
    ];
    for (let i = 0; i < 2; i++) {
      const img = imgs[i + 1];
      const [x, y] = slots[i];
      if (img) studioImageCover(ctx, img, x, y, smallW, smallH, 18);
      else {
        ctx.fillStyle = dark ? 'rgba(255,255,255,0.05)' : 'rgba(31,28,24,0.05)';
        studioRoundRect(ctx, x, y, smallW, smallH, 18);
        ctx.fill();
        ctx.fillStyle = subtle;
        ctx.font = `400 22px ${serif}`;
        ctx.textAlign = 'center';
        ctx.fillText('备选图', x + smallW / 2, y + smallH / 2 - 12);
      }
    }
  } else {
    // grid
    const n = Math.max(1, Math.min(4, imgs.length || 1));
    const cols = n === 1 ? 1 : 2;
    const rows = Math.ceil(n / cols);
    const gap = 22;
    const totalW = 960;
    const totalH = 840;
    const cw = (totalW - gap * (cols - 1)) / cols;
    const ch = (totalH - gap * (rows - 1)) / rows;
    for (let i = 0; i < n; i++) {
      const cx = 60 + (i % cols) * (cw + gap);
      const cy = top + Math.floor(i / cols) * (ch + gap);
      if (imgs[i]) studioImageCover(ctx, imgs[i], cx, cy, cw, ch, 18);
      else {
        ctx.fillStyle = dark ? 'rgba(255,255,255,0.06)' : 'rgba(31,28,24,0.06)';
        studioRoundRect(ctx, cx, cy, cw, ch, 18);
        ctx.fill();
      }
    }
  }

  // 底部：工作室名 + 联系方式 + 可选二维码
  ctx.fillStyle = dark ? 'rgba(255,255,255,0.12)' : 'rgba(31,28,24,0.12)';
  ctx.fillRect(60, 1300, 960, 2);
  ctx.fillStyle = subtle;
  ctx.font = `400 22px ${sans}`;
  ctx.textAlign = 'left';
  const foot = s.contact ? `${s.title || 'Gato'} · ${s.contact}` : `${s.title || 'Gato'} · PHOTO WORKBENCH`;
  studioWrapText(ctx, foot, 64, 1322, qrImg ? 760 : 950, 30, { font: `400 22px ${sans}`, color: subtle, maxLines: 2 });
  if (qrImg) {
    ctx.save();
    studioRoundRect(ctx, 906, 1290, 116, 116, 12);
    ctx.fillStyle = '#fffdf8';
    ctx.fill();
    ctx.drawImage(qrImg, 914, 1298, 100, 100);
    ctx.restore();
  }
}

async function saveStudioImage() {
  if (state.route !== 'studio') return;
  const canvas = $('#studioCanvas');
  if (!canvas) return;
  await renderStudioCanvas();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) {
    toast('导出图片失败', 'error');
    return;
  }
  const d = new Date();
  const name = `Gato-${state.studio.template}-${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}.png`;
  if (IS_MOBILE_APP && window.GatoNative && typeof window.GatoNative.saveImageToGallery === 'function') {
    try {
      const buf = new Uint8Array(await blob.arrayBuffer());
      let bin = '';
      const chunk = 0x8000;
      for (let i = 0; i < buf.length; i += chunk) bin += String.fromCharCode.apply(null, buf.subarray(i, Math.min(i + chunk, buf.length)));
      const result = String(window.GatoNative.saveImageToGallery(btoa(bin), name) || '');
      let res;
      try {
        res = JSON.parse(result);
      } catch {
        res = { ok: false, error: result || '保存失败' };
      }
      if (res && res.ok) toast(`已保存到相册：${res.saved || name}`, 'ok');
      else toast((res && res.error) || '保存到相册失败', 'error');
    } catch (err) {
      toast(err.message || '保存到相册失败', 'error');
    }
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => {
    try {
      URL.revokeObjectURL(url);
    } catch {
      /* ignore */
    }
  }, 8000);
  toast(`已生成图片：${name}`, 'ok');
}

/* ------------------------------ 角色库（从排单 / 动作 / 作品中自动汇总） ------------------------------ */

function roleStats() {
  const map = new Map();
  const get = (name) => {
    if (!map.has(name)) map.set(name, { name, orders: [], poses: [], works: [], activities: new Map(), lastDate: '' });
    return map.get(name);
  };
  for (const o of state.data.orders || []) {
    if (o.status === 'cancelled') continue;
    for (const r of orderRoles(o)) {
      const it = get(r);
      it.orders.push(o);
      if (o.activity) it.activities.set(o.activity, (it.activities.get(o.activity) || 0) + 1);
      if (o.date && o.date > it.lastDate) it.lastDate = o.date;
    }
  }
  for (const p of state.data.poses || []) {
    if (p.deleted) continue;
    for (const r of p.roles || []) {
      const it = get(r);
      if (isWork(p)) it.works.push(p);
      else it.poses.push(p);
    }
  }
  return [...map.values()].map((it) => ({
    name: it.name,
    orderCount: it.orders.length,
    poseCount: it.poses.length,
    workCount: it.works.length,
    activities: [...it.activities.entries()].sort((a, b) => b[1] - a[1]),
    lastDate: it.lastDate,
    score: it.orders.length * 3 + it.poses.length + it.works.length,
  })).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, 'zh-CN'));
}

function filteredRoleStats() {
  const q = String(state.roleUI.q || '').trim().toLowerCase();
  const roles = roleStats();
  if (!q) return roles;
  return roles.filter((r) => [r.name, ...r.activities.map(([a]) => a)].join(' ').toLowerCase().includes(q));
}

function roleCardHTML(r) {
  return `<article class="role-card">
    <button type="button" class="role-card-head" data-action="role-to-search" data-role="${esc(r.name)}" title="点击把角色加入在线搜索词">
      <span class="role-card-avatar">${esc(String(r.name || '?').slice(0, 1))}</span>
      <div><h3>${esc(r.name)}</h3><span>${r.lastDate ? `最近拍摄 ${esc(r.lastDate)}` : '尚未关联排单'} · 点击去在线搜索</span></div>
    </button>
    <div class="role-card-stats">
      <button type="button" data-action="role-to-orders" data-role="${esc(r.name)}"><strong>${r.orderCount}</strong><span>场排单</span></button>
      <button type="button" data-action="role-to-poses" data-role="${esc(r.name)}"><strong>${r.poseCount}</strong><span>个动作</span></button>
      <button type="button" data-action="role-to-works" data-role="${esc(r.name)}"><strong>${r.workCount}</strong><span>张作品</span></button>
    </div>
    ${r.activities.length ? `<div class="role-chip-row">${r.activities.slice(0, 4).map(([a, n]) => `<span class="role-chip sm">${esc(a)}${n > 1 ? ` ×${n}` : ''}</span>`).join('')}</div>` : ''}
    <div class="role-card-actions">
      <button type="button" class="btn ghost sm role-search-btn" data-action="role-to-search" data-role="${esc(r.name)}">${icon('search')}搜动作</button>
      <button type="button" class="btn ghost sm" data-action="role-to-orders" data-role="${esc(r.name)}">${icon('book')}查排单</button>
      <button type="button" class="btn ghost sm" data-action="role-to-poses" data-role="${esc(r.name)}">${icon('image')}查动作</button>
      <button type="button" class="btn ghost sm" data-action="role-to-works" data-role="${esc(r.name)}">${icon('works')}查作品</button>
    </div>
  </article>`;
}

function roleResultsHTML() {
  const roles = filteredRoleStats();
  const total = roleStats().length;
  if (!total) {
    return `<div class="empty-state big"><span class="empty-ico">${icon('users')}</span><h3>角色库还是空的</h3><p>在排单里填写「角色 / CN」，或在动作 / 作品详情里识别、填写角色后，这里会自动汇总每个角色的拍摄场次、参考动作和作品。</p><div class="foot-actions"><button type="button" class="btn primary" data-action="nav" data-route="orders">去排单页</button><button type="button" class="btn ghost" data-action="nav" data-route="poses">去动作库</button></div></div>`;
  }
  if (!roles.length) return `<div class="empty-state"><span class="empty-ico">${icon('search')}</span><h3>没有找到这个角色</h3><p>换一个关键词，或者去排单 / 动作 / 作品里补充角色。</p></div>`;
  return `<div class="results-meta"><span>共 ${roles.length} 个角色${state.roleUI.q.trim() ? `（全部 ${total} 个）` : ''} · 点击数字可直接按角色查排单、动作或作品</span></div><div class="roles-grid">${roles.map(roleCardHTML).join('')}</div>`;
}

function paintRoleResults() {
  const el = $('#roleResults');
  if (el) el.innerHTML = roleResultsHTML();
}

function rolesHTML() {
  const total = roleStats().length;
  const withOrders = roleStats().filter((r) => r.orderCount > 0).length;
  return `${pageHead({
    eyebrow: 'CHARACTER LIBRARY',
    title: '角色库',
    sub: `${total} 个角色，其中 ${withOrders} 个有排单记录。角色库从排单、动作和作品里的「角色 / CN」自动汇总；点角色名或「搜动作」会把角色加入在线搜索词，可以继续叠加多个标签。不内置外部角色资料。`,
    actions: `<button type="button" class="btn ghost" data-action="nav" data-route="orders">${icon('book')}去排单补角色</button><button type="button" class="btn ghost" data-action="nav" data-route="poses">${icon('image')}去动作库识别</button>`,
  })}
  ${inspirationTabsHTML('roles')}
  <div class="search-row"><div class="search-box">${icon('search')}<input id="roleSearch" type="search" placeholder="搜索角色名或活动，比如：胡桃、CP31" value="${esc(state.roleUI.q)}" autocomplete="off"></div></div>
  <div id="roleResults">${roleResultsHTML()}</div>`;
}

/* ------------------------------ 排单回收站 / 交付复盘 ------------------------------ */

function cancelledOrders() {
  return sortOrdersDesc(state.data.orders.filter((o) => o.status === 'cancelled'));
}

function orderTrashHTML() {
  const list = cancelledOrders();
  const inner = `<div class="modal-head">
      <div><p class="eyebrow">ORDER RECYCLE BIN</p><h2>排单回收站</h2><p class="modal-sub">取消的排单会先留在这里；可以恢复为「待确认」继续排，或者彻底删除。</p></div>
      <button type="button" class="icon-btn" data-action="close-modal" aria-label="关闭">${icon('x')}</button>
    </div>
    <div class="modal-body">
      ${
        list.length
          ? `<div class="trash-list">${list
              .map(
                (o) => `<div class="trash-item order-trash-item">
                  <div class="order-trash-date"><strong>${fmtDateCN(o.date, false)}</strong><span>${esc(o.startTime)}</span></div>
                  <div class="trash-main"><strong>${esc(o.clientName)}</strong><span>${esc([...orderRoles(o), o.activity, o.location].filter(Boolean).join(' · ') || '未填写角色/活动')} · ${money(o.totalCents)}${o.balanceCents > 0 ? ` · 待收 ${money(o.balanceCents)}` : ''}</span></div>
                  <div class="trash-actions">
                    <button type="button" class="btn ghost sm" data-action="order-trash-restore" data-id="${o.id}">${icon('refresh')}恢复排单</button>
                    <button type="button" class="btn ghost sm danger" data-action="order-trash-purge" data-id="${o.id}">${icon('trash')}彻底删除</button>
                  </div>
                </div>`,
              )
              .join('')}</div>`
          : `<div class="empty-state small"><span class="empty-ico">${icon('trash')}</span><h3>排单回收站是空的</h3><p>在排单详情里点「取消这场拍摄」，排单会先进入这里，随时可以恢复。</p></div>`
      }
    </div>
    <div class="modal-foot">
      ${list.length ? `<button type="button" class="link-danger" data-action="order-trash-empty">${icon('trash')}清空回收站</button>` : ''}
      <button type="button" class="btn ghost" data-action="close-modal">关闭</button>
    </div>`;
  return modalWrap(inner, 'md');
}

function orderRecapText(o) {
  const roles = orderRoles(o);
  const payLines = (o.payments || [])
    .map((p) => `${PAY_LABEL[p.type] || '收款'} ${money(p.amountCents)}（${p.paidAt}${p.note ? '，' + p.note : ''}）`)
    .join('；');
  const lines = [
    `【交付复盘 · ${orderTypeLabel(o.orderType)}】${o.clientName} · ${o.date} ${orderTimeRangeText(o, false)}`,
    roles.length ? `角色 / CN：${roles.join('、')}` : '',
    o.activity ? `活动 / 漫展：${o.activity}` : '',
    o.location ? `拍摄地点：${o.location}` : '',
    o.packageName ? `拍摄套餐：${o.packageName}` : '',
    `金额：${money(o.totalCents)}（已收 ${money(o.paidCents)}${o.balanceCents > 0 ? `，待收 ${money(o.balanceCents)}` : '，已收清'}）`,
    `动作参考：${(o.poseIds || []).length} 张`,
    payLines ? `收款记录：${payLines}` : '',
    o.notes ? `备注：${o.notes}` : '',
    '—— Gato 排单工作台',
  ];
  return lines.filter(Boolean).join('\n');
}

function orderRecapModalHTML(m) {
  const o = getOrderById(m.id);
  if (!o) {
    return modalWrap(`<div class="modal-head"><div><p class="eyebrow">RECAP</p><h2>排单不存在</h2></div><button type="button" class="icon-btn" data-action="close-modal">${icon('x')}</button></div><div class="modal-body"><p class="muted">这场排单可能已经被删除了。</p></div>`, 'md');
  }
  const roles = orderRoles(o);
  const poses = (o.poseIds || []).map(getPose).filter(Boolean);
  const text = orderRecapText(o);
  const inner = `<div class="modal-head">
      <div><p class="eyebrow">DELIVERY RECAP · ${orderTypeLabel(o.orderType)}</p><h2>交付复盘 · ${esc(o.clientName)}</h2><p class="modal-sub">${fmtDateFull(o.date)} ${esc(orderTimeRangeText(o, false))} · ${statusPill(o.status)}</p></div>
      <button type="button" class="icon-btn" data-action="close-modal" aria-label="关闭">${icon('x')}</button>
    </div>
    <div class="modal-body">
      <div class="recap-sheet">
        <div class="recap-sheet-row"><span>客户</span><strong>${esc(o.clientName)}</strong></div>
        <div class="recap-sheet-row"><span>角色 / CN</span><strong>${roles.length ? roles.map((r) => `<em class="recap-role">${esc(r)}</em>`).join(' ') : '未填写'}</strong></div>
        <div class="recap-sheet-row"><span>活动 / 漫展</span><strong>${esc(o.activity || '未填写')}</strong></div>
        <div class="recap-sheet-row"><span>拍摄地点</span><strong>${esc(o.location || '地点待定')}</strong></div>
        <div class="recap-sheet-row"><span>套餐</span><strong>${esc(o.packageName || '未选择套餐')}</strong></div>
        <div class="recap-sheet-row"><span>金额</span><strong>${money(o.totalCents)}（已收 ${money(o.paidCents)}${o.balanceCents > 0 ? `，待收 ${money(o.balanceCents)}` : '，已收清'}）</strong></div>
        <div class="recap-sheet-row"><span>动作参考</span><strong>${poses.length} 张</strong></div>
        ${poses.length ? `<div class="recap-poses">${poses.slice(0, 8).map((p) => `<img src="${esc(p.thumbUrl)}" alt="${esc(p.title)}" title="${esc(p.title)}">`).join('')}</div>` : ''}
        ${o.notes ? `<div class="recap-sheet-row"><span>备注</span><strong>${esc(o.notes)}</strong></div>` : ''}
      </div>
      <textarea class="recap-text" id="recapText" rows="9" readonly>${esc(text)}</textarea>
      <p class="hint">可以复制这段复盘发到聊天里，或留存为本次交付记录。</p>
    </div>
    <div class="modal-foot between">
      <button type="button" class="link-quiet" data-action="recap-copy" data-id="${o.id}">${icon('copy')}复制复盘文案</button>
      <div class="foot-actions"><button type="button" class="btn ghost" data-action="close-modal">关闭</button><button type="button" class="btn primary" data-action="copy" data-value="${esc(text)}">${icon('copy')}复制</button></div>
    </div>`;
  return modalWrap(inner, 'md');
}

function recapStats() {
  const delivered = state.data.orders.filter((o) => o.status === 'delivered');
  const total = delivered.reduce((s, o) => s + o.totalCents, 0);
  const paid = delivered.reduce((s, o) => s + o.paidCents, 0);
  const balance = delivered.reduce((s, o) => s + Math.max(0, o.balanceCents), 0);
  const roleCounts = new Map();
  const activityCounts = new Map();
  const income = incomeByMonth(state.data.orders);
  const months = new Map();
  for (const o of delivered) {
    for (const r of orderRoles(o)) roleCounts.set(r, (roleCounts.get(r) || 0) + 1);
    if (o.activity) activityCounts.set(o.activity, (activityCounts.get(o.activity) || 0) + 1);
    const key = String(o.date || '').slice(0, 7);
    if (key) {
      const cur = months.get(key) || { count: 0, total: 0 };
      cur.count++;
      cur.total += o.totalCents;
      months.set(key, cur);
    }
  }
  return {
    delivered,
    total,
    paid,
    balance,
    avg: delivered.length ? Math.round(total / delivered.length) : 0,
    clients: new Set(delivered.map((o) => o.clientName)).size,
    roleCounts: [...roleCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN')),
    activityCounts: [...activityCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN')),
    months: [...new Set([...months.keys(), ...income.keys()])].sort().reverse().map(key => [
      key, { ...months.get(key), income: income.get(key)?.cents || 0 },
    ]),
  };
}

function recapHTML() {
  const st = recapStats();
  const maxRole = st.roleCounts.length ? st.roleCounts[0][1] : 1;
  const maxAct = st.activityCounts.length ? st.activityCounts[0][1] : 1;
  return `${pageHead({
    eyebrow: 'DELIVERY RECAP',
    title: '交付复盘',
    sub: '把已交付的场次汇总成一份可回看的成绩单：场次、金额、角色、活动与客户覆盖。',
    actions: `<button type="button" class="btn ghost" data-action="order-trash-open">${icon('trash')}排单回收站${cancelledOrders().length ? `（${cancelledOrders().length}）` : ''}</button>`,
  })}
  <div class="recap-stats">
    <div class="recap-stat"><span>已交付场次</span><strong>${st.delivered.length}</strong><em>场</em></div>
    <div class="recap-stat"><span>累计订单金额</span><strong>${fmtMoney(st.total)}</strong><em>元</em></div>
    <div class="recap-stat"><span>已收金额</span><strong>${fmtMoney(st.paid)}</strong><em>元</em></div>
    <div class="recap-stat warn"><span>待收尾款</span><strong>${fmtMoney(st.balance)}</strong><em>元</em></div>
    <div class="recap-stat"><span>平均单场</span><strong>${fmtMoney(st.avg)}</strong><em>元</em></div>
    <div class="recap-stat"><span>服务客户</span><strong>${st.clients}</strong><em>位</em></div>
  </div>
  <div class="recap-grid">
    <section class="recap-panel">
      <div class="section-head"><h2 class="section-title">角色交付分布</h2><span class="section-note">${st.roleCounts.reduce((s, [, n]) => s + n, 0)} 个角色场次</span></div>
      ${st.roleCounts.length ? `<div class="recap-bars">${st.roleCounts.slice(0, 12).map(([r, n]) => `<div class="recap-bar-row"><span class="recap-bar-label">${esc(r)}</span><div class="recap-bar"><i style="width:${Math.max(8, Math.round((n / maxRole) * 100))}%"></i></div><em>${n}</em></div>`).join('')}</div>` : '<p class="muted">还没有已交付的排单。把排单推进到「已交付」后，这里会自动统计。</p>'}
    </section>
    <section class="recap-panel">
      <div class="section-head"><h2 class="section-title">活动 / 漫展分布</h2><span class="section-note">${st.activityCounts.reduce((s, [, n]) => s + n, 0)} 场活动</span></div>
      ${st.activityCounts.length ? `<div class="recap-bars">${st.activityCounts.slice(0, 12).map(([a, n]) => `<div class="recap-bar-row"><span class="recap-bar-label">${esc(a)}</span><div class="recap-bar"><i style="width:${Math.max(8, Math.round((n / maxAct) * 100))}%"></i></div><em>${n}</em></div>`).join('')}</div>` : '<p class="muted">给排单填写「活动 / 漫展」，就能看到自己在哪些活动拍得最多。</p>'}
    </section>
    <section class="recap-panel">
      <div class="section-head"><h2 class="section-title">月度交付与收入</h2><span class="section-note">${st.months.length} 个月</span></div>
      ${st.months.length ? `<div class="recap-months">${st.months.map(([m, v]) => `<div class="recap-month"><strong>${esc(m)}</strong><span>拍摄 ${v.count || 0} 场已交付 · 订单 ${fmtMoney(v.total || 0)} · 当月收入 ${fmtMoney(v.income)}</span></div>`).join('')}</div>` : '<p class="muted">暂无月度数据。</p>'}
    </section>
    <section class="recap-panel">
      <div class="section-head"><h2 class="section-title">回收站</h2><span class="section-note">${cancelledOrders().length} 场已取消</span></div>
      <p class="muted">取消的排单不会消失，会先放在排单回收站；需要时可以恢复为「待确认」。<button type="button" class="link" data-action="order-trash-open">打开排单回收站</button></p>
    </section>
  </div>
  <section class="recap-sessions">
    <div class="section-head"><h2 class="section-title">已交付场次</h2><span class="section-note">点一场查看交付复盘</span></div>
    ${st.delivered.length ? `<div class="recap-list">${sortOrdersDesc(st.delivered).map((o) => `<div class="recap-session"><div class="recap-session-main"><strong>${esc(maskName(o.clientName))}</strong><span>${fmtDateCN(o.date, false)} ${esc(o.startTime)} · ${esc([...orderRoles(o), o.activity].filter(Boolean).join(' · ') || '未填写角色/活动')}</span></div><div class="recap-session-money">${money(o.totalCents)}${o.balanceCents > 0 ? `<em>待收 ${money(o.balanceCents)}</em>` : '<em class="clear">已收清</em>'}</div><button type="button" class="btn ghost sm" data-action="order-recap" data-id="${o.id}">${icon('eye')}复盘</button></div>`).join('')}</div>` : `<div class="empty-state small"><span class="empty-ico">${icon('aperture')}</span><h3>还没有已交付的排单</h3><p>在排单详情里把状态推进到「已交付」，这里会生成交付记录与复盘。</p></div>`}
  </section>`;
}

/* ------------------------------ 套餐价目 ------------------------------ */

function packagesHTML() {
  const pkgs = state.data.packages;
  return `${pageHead({
    eyebrow: 'PACKAGES',
    title: PAGE_TITLES.packages,
    sub: isMakeup ? '预约时可直接使用项目的价格与时长。' : '维护你的拍摄套餐与价格，排单时直接选择，自动带入金额和时长。',
    actions: `<button type="button" class="btn primary" data-action="new-package">${icon('plus')}${isMakeup ? '新增项目' : '新增套餐'}</button>`,
  })}
  ${
    pkgs.length
      ? `<div class="pkg-grid">${pkgs
          .map((p) => {
            const used = state.data.orders.filter((o) => o.packageId === p.id).length;
            return `<article class="pkg-card${p.active ? '' : ' inactive'}">
              <div class="pkg-top"><span class="pkg-status${p.active ? ' on' : ''}">${p.active ? '启用中' : '已停用'}</span>
                <div class="pkg-actions"><button type="button" class="icon-btn sm" data-action="edit-package" data-id="${p.id}" aria-label="${isMakeup ? '编辑项目' : '编辑套餐'}">${icon('edit')}</button><button type="button" class="icon-btn sm danger-hover" data-action="delete-package" data-id="${p.id}" aria-label="${isMakeup ? '删除项目' : '删除套餐'}">${icon('trash')}</button></div>
              </div>
              <h3 class="pkg-name">${esc(p.name)}</h3>
              <div class="pkg-price"><span>¥</span><strong>${fmtMoney(p.priceCents)}</strong><em>/ 场</em></div>
              <p class="pkg-desc">${esc(p.description || '暂无说明')}</p>
              <div class="pkg-foot"><span>${icon('clock')}${fmtDuration(p.durationMin)}</span><span>${icon('book')}${used} 场排单使用</span></div>
            </article>`;
          })
          .join('')}</div>`
      : `<div class="empty-state big">
          <span class="empty-ico">${icon('tag')}</span>
          <h3>${isMakeup ? '还没有妆造项目' : '还没有套餐'}</h3>
          <p>${isMakeup ? '添加日常妆、COS 妆或跟妆等常用服务。' : '添加常用套餐（比如个人写真、Cos 正片），排单时就能一键带入价格与时长。'}</p>
          <button type="button" class="btn primary" data-action="new-package">${icon('plus')}${isMakeup ? '新增项目' : '新增套餐'}</button>
        </div>`
  }`;
}

/* ------------------------------ 设置 ------------------------------ */

function mobileSettingsHTML() {
  const s = settings();
  const st = window.SG_MOBILE.getStatus();
  const info = state.data.info || {};
  const serverUrl = window.SG_MOBILE.getServer();
  const aiReady = aiConfigured();
  const chip = syncChipInfo();
  return `${pageHead({
    eyebrow: 'SETTINGS',
    title: '设置',
    sub: '数据只保存在本机，应用更新通过云端发布。',
  })}
  <div class="settings-grid">
    ${themeGuideCardHTML()}
    <section class="set-card" id="mobile-backup">
      <div class="set-head">
        <span class="set-icon">${icon('download')}</span>
        <div><h2>本机备份</h2><p>摄影和妆娘两个板块的预约、收款、项目与图片会一起导出。换机时可从这里恢复。</p></div>
      </div>
      <div class="set-form">
        <input type="file" id="mobileBackupInput" class="visually-hidden-file" accept=".zip,application/zip" tabindex="-1" aria-hidden="true">
        <div class="sync-actions">
          <button type="button" class="btn primary sm" data-action="mobile-backup-export" id="mobileBackupExport">${icon('download')}导出本地备份</button>
          <button type="button" class="btn ghost sm" data-action="mobile-backup-import" id="mobileBackupImport">${icon('upload')}导入备份恢复</button>
        </div>
        <p class="hint">新版备份保留两个板块的归属。旧版备份仅恢复到摄影板块。请妥善保管备份文件。</p>
        <p class="hint">恢复会替换手机本地数据；换机时可以在新手机先恢复备份。数据只保存在本机，请定期导出备份。</p>
      </div>
    </section>

    ${isMakeup ? '' : `<section class="set-card" id="offline-ai-info">
      <div class="set-head">
        <span class="set-icon">${icon('sparkles')}</span>
        <div><h2>离线 AI 标签</h2><p>轻量模型已内置（MobileCLIP-S0，约 22MB；运行库约 15MB），不联网、不上传图片；用于动作/作品查看页的「离线 AI 识别」，自动给出标签和标题建议。</p></div>
        <span class="set-state on">已内置 · 离线可用</span>
      </div>
      <p class="hint" style="margin-top:0">打开动作或作品，点「离线 AI 识别」即可；首次使用会加载模型（约 1–3 秒），之后更快。只补充标签、不覆盖已有标签和手写口令；角色识别与动作口令暂不支持，动作口令可手写或用「本地姿态分析」。</p>
    </section>`}

    <section class="set-card" id="mobile-update">
      <div class="set-head">
        <span class="set-icon">${icon('refresh')}</span>
        <div><h2>应用更新</h2><p>界面支持热更新（不用重装）；安装包有新版本时再下载安装。更新来自云端（GitHub Releases），不需要连电脑。</p></div>
        <span class="set-state" id="updateStatePill">${esc(updateStateText())}</span>
      </div>
      <div class="set-form" id="mobileUpdateBody">${updateCardBodyHTML()}</div>
      <div class="set-form" style="margin-top:10px">
        <div class="sync-actions">
          <button type="button" class="btn ghost sm" data-action="mobile-check-update" id="mobileCheckUpdateBtn">${icon('refresh')}检查更新</button>
        </div>
        <p class="hint">启动 App 时会自动检查更新：有新版会弹窗提示，可选择立即更新或暂不更新；下载时会显示进度。也可以点上面的「检查更新」手动检查。更新来自云端，不需要连电脑。</p>
      </div>
    </section>

    <section class="set-card">
      <div class="set-head"><span class="set-icon">${icon('aperture')}</span><div><h2>工作室</h2><p>显示在工作台问候语里的名字，保存在本机。</p></div></div>
      <form data-form="studio" class="set-form">
        <label class="field"><span>工作室名称</span><div class="inline-field"><input id="studioName" name="studioName" value="${esc(s.studio_name || 'Gato')}" maxlength="40" autocomplete="off"><button class="btn primary sm" type="submit">保存</button></div></label>
      </form>
    </section>

    <section class="set-card about-card">
      <div class="about-brand"><span class="brand-mark sm">${icon('aperture')}</span><div><strong>Gato · 手机单机版</strong><span>v${esc(info.version || '2.0.3')} · 数据只保存在本机</span></div></div>
      <p class="hint">排单、客户、套餐、收款、动作与作品都保存在手机本地（IndexedDB + 动作图片），不会自动上传到云端。请定期在「本机备份」里导出整包 zip。</p>
      <p class="hint">打开 App 有更新时会弹窗提示，可选择立即更新或暂不更新；以后共享动作库/角色库会单独接入云端，排单/客户/套餐等基本数据仍只留在本机。</p>
    </section>
  </div>`;
}

function settingsHTML() {
  if (IS_MOBILE_APP) return mobileSettingsHTML();
  if (isMakeup) return `${pageHead({eyebrow:'', title:'设置'})}<div class="settings-grid">${themeGuideCardHTML()}
    <section class="set-card"><h2>本机备份</h2><p>一次导出摄影和妆娘两个板块的资料与图片。</p><a class="btn primary" href="/api/backup" download>导出整机备份</a></section></div>`;
  const s = settings();
  const info = state.data.info || {};
  const lanUrls = info.lanUrls || [];
  const aiReady = aiConfigured();
  const presets = Object.entries(AI_PRESETS)
    .map(([key, p]) => `<button type="button" class="preset-chip" data-action="ai-preset" data-preset="${key}">${esc(p.label)}</button>`)
    .join('');

  return `${pageHead({
    eyebrow: 'SETTINGS',
    title: '设置',
    sub: '工作室名称、AI 识别、手机访问与数据备份。',
  })}
  <div class="settings-grid">
    ${themeGuideCardHTML()}
    <section class="set-card">
      <div class="set-head"><span class="set-icon">${icon('aperture')}</span><div><h2>工作室</h2><p>显示在工作台问候语里的名字。</p></div></div>
      <form data-form="studio" class="set-form">
        <label class="field"><span>工作室名称</span><div class="inline-field"><input id="studioName" name="studioName" value="${esc(s.studio_name || 'Gato')}" maxlength="40" autocomplete="off"><button class="btn primary sm" type="submit">保存</button></div></label>
      </form>
    </section>

    <section class="set-card" id="ai-settings">
      <div class="set-head">
        <span class="set-icon">${icon('sparkles')}</span>
        <div><h2>AI 自动打标签</h2><p>接入支持图片输入的 OpenAI 兼容视觉模型，上传动作后自动生成标题、分类、姿态、标签与动作口令（体态 / 手部道具 / 视线 / 机位建议）。</p></div>
        <span class="set-state${aiReady ? ' on' : ''}">${aiReady ? '已配置' : '未配置'}</span>
      </div>
      <form data-form="ai" class="set-form">
        <div class="preset-row"><span class="field-label">快速填入</span><div class="chip-wrap">${presets}</div></div>
        <div class="form-grid two stack-mobile">
          <label class="field"><span>接口地址 Base URL</span><input id="aiBaseUrl" name="aiBaseUrl" value="${esc(s.ai_base_url || '')}" placeholder="https://…/v1" autocomplete="off" spellcheck="false"></label>
          <label class="field"><span>模型名称</span><input id="aiModel" name="aiModel" value="${esc(s.ai_model || '')}" placeholder="例如 qwen-vl-max-latest" autocomplete="off" spellcheck="false"></label>
        </div>
        <label class="field"><span>API Key ${s.ai_key_set ? `<em class="key-hint">已保存 ${esc(s.ai_key_hint)}</em>` : ''}</span><input id="aiKey" name="aiKey" type="password" placeholder="${s.ai_key_set ? '留空表示不修改已保存的 Key' : '粘贴 API Key（只保存在这台电脑上）'}" autocomplete="new-password"></label>
        <label class="check-row"><input type="checkbox" id="aiEnabled" name="aiEnabled" ${s.ai_enabled ? 'checked' : ''}><span>上传动作时默认自动识别（每次上传时也可以临时切换）</span></label>
        <div class="ai-test-row">
          <button type="button" class="btn ghost sm" data-action="ai-test">${icon('refresh')}测试连接</button>
          <div id="aiTestResult" class="test-result"></div>
          ${s.ai_key_set ? `<button type="button" class="link-danger sm-link" data-action="ai-clear-key">清除已保存的 Key</button>` : ''}
        </div>
        <div class="set-form-foot"><button type="submit" class="btn primary">保存 AI 设置</button></div>
        <details class="help-details">
          <summary>不知道选哪个模型？点这里看说明</summary>
          <div class="help-body">
            <p>只要接口兼容 OpenAI 的 <code>/chat/completions</code> 并支持图片输入即可。先点「测试连接」确认接口和 Key 可用，再保存。</p>
            <ul>
              <li><b>智谱 GLM</b>：在智谱开放平台创建 API Key，模型填 <code>glm-4v-flash</code>，可以先用它试起来。</li>
              <li><b>通义千问</b>：阿里云百炼的 OpenAI 兼容接口，模型填 <code>qwen-vl-max-latest</code>。</li>
              <li><b>豆包方舟</b>：模型一栏要填你在方舟控制台创建的推理接入点 ID（<code>ep-</code> 开头）。</li>
              <li><b>OpenRouter</b>：一个 Key 可用多家模型，默认填入 <code>google/gemini-2.5-flash</code>。</li>
              <li><b>Ollama 本地</b>：电脑上装好 Ollama 并拉取视觉模型（如 <code>qwen2.5vl</code>）后，不需要 API Key。</li>
            </ul>
            <p>模型名称与计费以各平台实际为准。AI 识别需要电脑能访问对应接口；识别失败不影响动作上传，可以之后在动作详情里重试或手动打标签。</p>
          </div>
        </details>
      </form>
    </section>

    <section class="set-card" id="phone-access">
      <div class="set-head"><span class="set-icon">${icon('smartphone')}</span><div><h2>手机访问</h2><p>安卓手机推荐安装离线 App（数据存在手机里，连上电脑自动同步）；也可以直接用手机浏览器打开同一份数据。</p></div></div>
      <div class="phone-grid">
        <div class="phone-info">
          ${lanUrls.length
            ? `<div class="url-list">${lanUrls
                .map(
                  (u, i) => `<div class="url-row"><span class="url-tag">${i === 0 ? '推荐' : '其他'}</span><code>${esc(maskUrl(u))}</code><button type="button" class="icon-btn sm" data-action="copy" data-value="${esc(u)}" aria-label="复制地址">${icon('copy')}</button></div>`,
                )
                .join('')}</div>`
            : `<p class="muted">没有检测到局域网地址。请确认电脑已经连接 Wi-Fi 或网线，然后重新启动Gato。</p>`}
          ${lanUrls.length ? `<div class="apk-row"><a class="btn ghost sm" href="/download/gato.apk">${icon('download')}下载安卓离线 App</a><span class="apk-link">手机浏览器打开：<code>${esc(maskUrl(lanUrls[0]))}/download/gato.apk</code><button type="button" class="icon-btn xs" data-action="copy" data-value="${esc(lanUrls[0])}/download/gato.apk" aria-label="复制 App 下载地址">${icon('copy')}</button></span></div>` : ''}
          <p class="hint">电脑端地址：<code>${esc(maskUrl(info.localUrl || ''))}</code></p>
          <div class="steps">
            <p><b>1.</b> 安卓：在手机浏览器打开上面的「App 下载地址」下载并安装 APK（允许安装未知来源应用）；装好后打开「Gato」，在 App 的「设置 → 电脑同步」里确认地址（默认已填好当前这台电脑的地址）。</p>
            <p><b>2.</b> 不装 App 也可以：手机扫码或在浏览器输入上面的推荐地址，打开后可以「添加到主屏幕」。</p>
            <p><b>3.</b> 如果打不开：确认手机和电脑在同一个 Wi-Fi；再双击软件文件夹里的「允许手机访问.bat」放行防火墙（或在 Windows 防火墙弹窗里选择「允许访问」）。</p>
          </div>
        </div>
        <div class="qr-card" id="lanQr"><span class="hint">二维码生成中…</span></div>
      </div>
    </section>

    <section class="set-card" id="backup">
      <div class="set-head"><span class="set-icon">${icon('download')}</span><div><h2>数据备份</h2><p>排单、收款、动作标签和动作图片都在本机。建议偶尔导出一次完整备份。</p></div></div>
      <div class="backup-row">
        <a class="btn primary" href="/api/backup">${icon('download')}导出完整备份（.zip）</a>
        <span class="hint">备份包含数据库与全部动作图片，不会上传到任何服务器。</span>
      </div>
      <details class="help-details">
        <summary>怎么恢复备份？</summary>
        <div class="help-body">
          <p>1. 关闭Gato（关掉正在运行的启动窗口）。<br>2. 解压备份文件，得到 <code>studio.db</code> 和 <code>uploads</code> 文件夹。<br>3. 打开软件目录下的 <code>data</code> 文件夹，把旧文件（包括 <code>studio.db-wal</code>、<code>studio.db-shm</code>）全部移走或删除。<br>4. 把解压出的 <code>studio.db</code> 和 <code>uploads</code> 复制进去，重新启动Gato即可。</p>
        </div>
      </details>
    </section>

    <section class="set-card about-card">
      <div class="about-brand"><span class="brand-mark sm">${icon('aperture')}</span><div><strong>Gato · 摄影工作台</strong><span>v${esc(info.version || '1.0.0')} · 本地运行，数据只属于你</span></div></div>
      <p class="hint">数据目录：<code>${esc(maskPath(info.dataDir || ''))}</code></p>
      <p class="hint">关闭启动窗口即停止服务；重启后数据都还在。手机访问仅在电脑开机且Gato运行时可用。</p>
    </section>
  </div>`;
}

function renderQR() {
  const el = $('#lanQr');
  if (!el) return;
  if (state.privacy) {
    el.innerHTML = `<div class="qr-masked">${icon('eye')}<strong>二维码已脱敏隐藏</strong><span>关闭顶部「已脱敏」后即可扫码</span></div>`;
    return;
  }
  const url = (state.data.info.lanUrls || [])[0];
  if (!url || typeof window.qrcode !== 'function') {
    el.innerHTML = `<span class="hint">${url ? '二维码组件没加载出来，可以直接复制左边地址' : '暂无局域网地址'}</span>`;
    return;
  }
  try {
    const qr = window.qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    const img = new Image();
    img.className = 'qr-img';
    img.alt = '手机访问二维码';
    img.src = qr.createDataURL(6, 2);
    el.innerHTML = '';
    el.appendChild(img);
    const cap = document.createElement('span');
    cap.className = 'qr-cap';
    cap.textContent = '手机扫码打开';
    el.appendChild(cap);
  } catch {
    el.innerHTML = '<span class="hint">二维码生成失败，可以直接复制左边的地址</span>';
  }
}

/* ------------------------------ 更多 ------------------------------ */

function moreHTML() {
  const d = state.data;
  const s = settings();
  const aiReady = aiConfigured();
  const groups = [
    {
      idx: '01',
      label: '日程与经营',
      tiles: [
        { icon: 'calendar', title: '档期日历', meta: '月历与周视图排期', action: 'nav', route: 'calendar' },
        { icon: 'users', title: '客户档案', meta: `${clientProfiles().length} 位客户 · 场次与尾款汇总`, action: 'nav', route: 'clients' },
        { icon: 'tag', title: '套餐价目', meta: `${d.packages.length} 个套餐 · ${d.packages.filter((p) => p.active).length} 个启用`, action: 'nav', route: 'packages' },
        { icon: 'eye', title: '交付复盘', meta: '已交付场次与收入统计', action: 'nav', route: 'recap' },
        { icon: 'trash', title: '排单回收站', meta: `${cancelledOrders().length} 场已取消排单`, action: 'order-trash-open' },
      ],
    },
    {
      idx: '02',
      label: '视觉与创作资产',
      tiles: [
        { icon: 'folder', title: '动作集', meta: `${d.collections.length} 个动作集分类`, action: 'nav', route: 'poses' },
        { icon: 'search', title: '随机动作', meta: '组合搜索词找抖音 / 小红书灵感', action: 'nav', route: 'online' },
        { icon: 'users', title: '角色库', meta: `${roleStats().length} 个角色 · 自动汇总`, action: 'nav', route: 'roles' },
        { icon: 'works', title: '个人作品', meta: `${activeWorks().length} 张作品 · EXIF 归档`, action: 'nav', route: 'works' },
        { icon: 'aperture', title: '样片 / 海报工坊', meta: '无水印拼图与接单海报', action: 'nav', route: 'studio' },
        { icon: 'aperture', title: '悬浮窗与截屏收集', meta: '手机 App 专属 · 刷图随手截', action: 'open-overlay-collect' },
      ],
    },
    {
      idx: '03',
      label: '系统与外观',
      tiles: IS_MOBILE_APP
        ? [
            { icon: state.theme === 'dark' ? 'sun' : 'moon', title: '外观主题', meta: state.theme === 'dark' ? 'macOS 深色外观 · 点此切换浅色' : 'macOS 浅色外观 · 点此切换深色', action: 'toggle-theme' },
            { icon: 'info', title: '使用帮助', meta: '三分钟上手指南', action: 'open-help' },
            { icon: 'settings', title: '设置与备份', meta: '工作室名称、本机 zip 备份', action: 'nav', route: 'settings' },
          ]
        : [
            { icon: 'sparkles', title: 'AI 与设置', meta: aiReady ? `AI ${s.ai_enabled ? '已开启自动识别' : '已配置'}` : 'AI 未配置 · 工作室名称', action: 'nav', route: 'settings' },
            { icon: 'smartphone', title: '手机访问', meta: '局域网扫码在手机打开', action: 'goto-settings', section: 'phone-access' },
            { icon: 'download', title: '数据备份', meta: '一键导出完整 zip 数据包', action: 'goto-settings', section: 'backup' },
            { icon: state.theme === 'dark' ? 'sun' : 'moon', title: '外观主题', meta: state.theme === 'dark' ? 'macOS 深色外观 · 点此切换浅色' : 'macOS 浅色外观 · 点此切换深色', action: 'toggle-theme' },
            { icon: 'info', title: '使用帮助', meta: '三分钟上手指南', action: 'open-help' },
          ],
    },
  ];
  return `${pageHead({ eyebrow: 'TOOLS & DIRECTORY', title: '更多工具', sub: IS_MOBILE_APP ? '日程经营、创作资产、本机备份与偏好设置。' : '全部功能入口、数据备份与工作室偏好设置。' })}
  <div class="more-sections">
    ${groups
      .map(
        (g) => `<section class="more-section">
          <div class="more-sec-head"><span class="more-sec-idx">${g.idx}</span><h2>${g.label}</h2></div>
          <div class="more-grid">
            ${g.tiles
              .map(
                (t) => `<button type="button" class="more-tile" data-action="${t.action}" ${t.route ? `data-route="${t.route}"` : ''} ${t.section ? `data-section="${t.section}"` : ''}>
                  <span class="more-ico">${icon(t.icon)}</span>
                  <span class="more-text"><strong>${esc(t.title)}</strong><em>${esc(t.meta)}</em></span>
                  ${icon('chevron-right', 'more-arrow')}
                </button>`,
              )
              .join('')}
          </div>
        </section>`,
      )
      .join('')}
  </div>
  <div class="more-foot">
    <span class="brand-mark sm">${icon('aperture')}<i class="brand-dawn-dot"></i></span>
    <p>Gato · 摄影工作台<br><em>把每一次快门，都安排得明明白白。</em></p>
  </div>`;
}

/* ------------------------------ 弹层：全局命令面板 (⌘K) ------------------------------ */

function commandCandidates(query) {
  const q = String(query || '').trim().toLowerCase();
  const dark = state.theme === 'dark';
  const items = [];

  const quickActions = isMakeup ? [
    {group:'快捷操作', icon:'plus', title:'新增约妆', sub:'预约妆造服务', kind:'action', action:'new-order'},
    {group:'快捷操作', icon:'upload', title:'添加妆面参考', sub:'从相册选择图片', kind:'action', action:'open-upload'},
    {group:'快捷操作', icon:'works', title:'添加妆造案例', sub:'记录已完成的造型', kind:'action', action:'open-work-upload'},
  ] : [
    { group: '快捷操作', icon: 'plus', title: '新增排单', sub: '创建一场新的拍摄预约', kind: 'action', action: 'new-order', kbd: 'N' },
    { group: '快捷操作', icon: 'upload', title: '上传动作参考图', sub: '批量导入姿势参考并打标签', kind: 'action', action: 'open-upload' },
    { group: '快捷操作', icon: 'works', title: '上传个人作品', sub: '自动解析相机 EXIF 参数', kind: 'action', action: 'open-work-upload' },
    { group: '快捷操作', icon: 'mic', title: '语音排单', sub: '口述约拍信息快速拆单', kind: 'action', action: 'open-voice' },
    { group: '快捷操作', icon: 'book', title: '批量拆单', sub: '粘贴聊天记录一次生成多场排单', kind: 'action', action: 'open-batch-import' },
    { group: '快捷操作', icon: dark ? 'sun' : 'moon', title: dark ? '切换到 macOS 浅色外观' : '切换到 macOS 深色外观', sub: '立即切换明暗主题外观', kind: 'action', action: 'toggle-theme' },
    { group: '快捷操作', icon: 'eye', title: state.privacy ? '关闭全局数据脱敏（显示明文）' : '开启全局数据脱敏保护', sub: '自动隐藏姓名、联系方式、金额、地点与路径', kind: 'action', action: 'toggle-privacy' },
    { group: '快捷操作', icon: 'info', title: '使用帮助', sub: '查看三分钟快速上手指南', kind: 'action', action: 'open-help' },
  ];

  const routeItems = (isMakeup ? Object.entries(MAKEUP_PAGES).map(([route,title]) => ({route, title, sub:'', icon:'arrow-right'})) : [
    { route: 'dashboard', title: '工作台', sub: '日程概览、KPI 与回款进度', icon: 'home' },
    { route: 'orders', title: '排单', sub: '全部拍摄预约与收款状态', icon: 'book' },
    { route: 'calendar', title: '日历', sub: '月历与周视图档期总览', icon: 'calendar' },
    { route: 'poses', title: '动作库', sub: '动作参考图与动作集整理', icon: 'image' },
    { route: 'online', title: '随机动作', sub: '组合标签跳转抖音 / 小红书找灵感', icon: 'search' },
    { route: 'roles', title: '角色库', sub: '按角色自动汇总排单、动作与作品', icon: 'users' },
    { route: 'works', title: '个人作品', sub: '作品展示墙与 EXIF 参数管理', icon: 'works' },
    { route: 'studio', title: '样片 / 海报工坊', sub: '拼图与接单海报本地导出', icon: 'aperture' },
    { route: 'recap', title: '交付复盘', sub: '已交付场次、收入与角色分布', icon: 'eye' },
    { route: 'clients', title: '客户档案', sub: '按单主汇总拍摄场次与尾款', icon: 'users' },
    { route: 'packages', title: '套餐价目', sub: '维护常用拍摄套餐与定价', icon: 'tag' },
    { route: 'more', title: '更多工具', sub: '全部功能入口与回收站', icon: 'more' },
    { route: 'settings', title: '设置', sub: '工作室名称、AI 配置、扫码与备份', icon: 'settings' },
  ]).map((r) => ({ group: '页面导航', icon: r.icon, title: r.title, sub: r.sub, kind: 'route', route: r.route }));

  for (const a of quickActions) {
    if (!q || `${a.title} ${a.sub}`.toLowerCase().includes(q)) items.push(a);
  }
  for (const r of routeItems) {
    if (!q || `${r.title} ${r.sub} ${r.route}`.toLowerCase().includes(q)) items.push(r);
  }

  if (q && state.data) {
    const matchedOrders = sortOrdersDesc(state.data.orders)
      .filter((o) => [o.clientName, ...orderRoles(o), o.activity, o.location, o.packageName, o.date].join(' ').toLowerCase().includes(q))
      .slice(0, 6);
    for (const o of matchedOrders) {
      items.push({
        group: '排单记录',
        icon: 'calendar',
        title: `${maskName(o.clientName)}${orderRoles(o).length ? ` · ${orderRoles(o).slice(0, 2).join(' / ')}` : ''}`,
        sub: `${fmtDateCN(o.date)} ${o.startTime} · ${o.location ? maskLocation(o.location) : '地点待定'} · ${STATUS[o.status]?.label || ''}`,
        kind: 'order',
        id: o.id,
      });
    }

    const matchedClients = clientProfiles()
      .filter((c) => [c.name, c.wechat, ...c.roles].join(' ').toLowerCase().includes(q))
      .slice(0, 4);
    for (const c of matchedClients) {
      items.push({
        group: '客户档案',
        icon: 'users',
        title: maskName(c.name),
        sub: `${c.shootCount} ${isMakeup ? '份约妆' : '场拍摄'} · 累计 ${money(c.totalCents)}`,
        kind: 'client',
        name: c.name,
      });
    }

    const matchedPoses = (state.data.poses || [])
      .filter((p) => !p.deleted && [p.title, p.category, p.poseType, ...(p.tags || []), ...(p.roles || [])].join(' ').toLowerCase().includes(q))
      .slice(0, 5);
    for (const p of matchedPoses) {
      items.push({
        group: isWork(p) ? PAGE_TITLES.works : PAGE_TITLES.poses,
        icon: isWork(p) ? 'works' : 'image',
        title: p.title || (isMakeup ? '未命名妆图' : isWork(p) ? '未命名作品' : '未命名动作'),
        sub: `${p.category || ''}${p.tags?.length ? ' · #' + p.tags.slice(0, 3).join(' #') : ''}`,
        kind: 'pose',
        id: p.id,
      });
    }
  }
  return items;
}

function commandListHTML(m) {
  const items = commandCandidates(m.q || '');
  m.items = items;
  if (!items.length) {
    return `<div class="cmd-empty">${icon('search')}<p>没有找到与「${esc(m.q)}」相关的页面、排单或动作</p></div>`;
  }
  if (m.index >= items.length) m.index = 0;
  if (m.index < 0) m.index = items.length - 1;
  let lastGroup = '';
  return items
    .map((it, i) => {
      const head = it.group !== lastGroup ? `<div class="cmd-group">${esc(it.group)}</div>` : '';
      lastGroup = it.group;
      return `${head}<button type="button" class="cmd-item${i === m.index ? ' on' : ''}" data-action="cmd-run" data-index="${i}">
        <span class="cmd-item-ico">${icon(it.icon)}</span>
        <span class="cmd-item-text"><strong>${esc(it.title)}</strong><em>${esc(it.sub)}</em></span>
        ${it.kbd ? `<kbd class="cmd-kbd">${esc(it.kbd)}</kbd>` : `<span class="cmd-enter">↵</span>`}
      </button>`;
    })
    .join('');
}

function commandModalHTML(m) {
  return `<div class="overlay cmd-overlay" data-action="backdrop-close">
    <div class="cmd-panel" role="dialog" aria-modal="true" aria-label="全局命令面板">
      <div class="cmd-head">
        <span class="cmd-search-ico">${icon('search')}</span>
        <input id="commandInput" type="search" value="${esc(m.q || '')}" placeholder="输入页面名、客户、角色、动作或快捷操作…" autocomplete="off" spellcheck="false">
        <kbd class="cmd-esc">ESC</kbd>
      </div>
      <div class="cmd-body" id="commandList">${commandListHTML(m)}</div>
      <div class="cmd-foot">
        <span><kbd>↑</kbd><kbd>↓</kbd> 选择</span>
        <span><kbd>↵</kbd> 确认</span>
        <span><kbd>ESC</kbd> 关闭</span>
      </div>
    </div>
  </div>`;
}

function paintCommandList() {
  const m = state.modal;
  if (!m || m.type !== 'command') return;
  const el = $('#commandList');
  if (el) {
    el.innerHTML = commandListHTML(m);
    const active = el.querySelector('.cmd-item.on');
    if (active) active.scrollIntoView({ block: 'nearest' });
  }
}

function openCommandPalette() {
  state.modal = { type: 'command', q: '', index: 0, items: [] };
  renderModal();
  setTimeout(() => {
    const input = $('#commandInput');
    if (input) input.focus();
  }, 20);
}

function runCommandItem(index) {
  const m = state.modal;
  if (!m || m.type !== 'command') return;
  const it = (m.items || [])[index];
  if (!it) return;
  state.modal = null;
  renderModal();
  if (it.kind === 'route') {
    navigate(it.route);
  } else if (it.kind === 'order') {
    state.modal = { type: 'order', id: it.id };
    renderModal();
  } else if (it.kind === 'client') {
    state.orderUI = { status: 'all', q: it.name, activity: 'all', type: 'all', date: 'all' };
    navigate('orders');
  } else if (it.kind === 'pose') {
    openPoseViewer(it.id, [it.id]);
  } else if (it.kind === 'action' && ACTIONS[it.action]) {
    ACTIONS[it.action](document.createElement('button'));
  }
}

/* ------------------------------ 弹层：通用 ------------------------------ */

function modalWrap(inner, size = 'md', cls = '') {
  return `<div class="overlay" data-action="backdrop-close"><div class="modal ${size}${cls ? ' ' + cls : ''}" role="dialog" aria-modal="true">${inner}</div></div>`;
}

function renderModal() {
  const root = $('#overlayRoot');
  if (!root) return;
  const m = state.modal;
  if (!m) {
    root.innerHTML = '';
    document.body.classList.remove('modal-open');
    return;
  }
  let html = '';
  switch (m.type) {
    case 'command':
      html = commandModalHTML(m);
      break;
    case 'order':
      html = orderDetailHTML(m);
      break;
    case 'bookingCalendar':
      html = bookingCalendarHTML(m);
      break;
    case 'orderForm':
      html = isMakeup ? makeup.form(m) : orderFormHTML(m);
      break;
    case 'batchImport':
      html = batchImportHTML(m);
      break;
    case 'voice':
      html = voiceModalHTML(m);
      break;
    case 'archiveImport':
      html = archiveImportHTML(m);
      break;
    case 'overlayCollect':
      html = overlayCollectHTML(m);
      break;
    case 'workTrash':
      html = workTrashModalHTML(m);
      break;
    case 'orderTrash':
      html = orderTrashHTML(m);
      break;
    case 'orderRecap':
      html = orderRecapModalHTML(m);
      break;
    case 'onboarding':
      html = isMakeup ? makeup.help(true) : onboardingHTML(m);
      break;
    case 'changelog':
      html = changelogHTML();
      break;
    case 'day':
      html = dayModalHTML(m);
      break;
    case 'posePicker':
      html = posePickerHTML(m);
      break;
    case 'pose':
      html = isMakeup ? makeup.viewer(m) : poseViewerHTML(m);
      break;
    case 'shoot':
      html = isMakeup ? makeup.onsite(m) : shootHTML(m);
      break;
    case 'upload':
      html = uploadModalHTML(m);
      break;
    case 'collections':
      html = collectionsModalHTML(m);
      break;
    case 'packageForm':
      html = packageFormHTML(m);
      break;
    case 'help':
      html = isMakeup ? makeup.help(false) : helpModalHTML(m);
      break;
    case 'updatePrompt':
      html = updatePromptModalHTML(m);
      break;
    default:
      break;
  }
  if (!html) {
    state.modal = null;
    root.innerHTML = '';
    document.body.classList.remove('modal-open');
    return;
  }
  root.innerHTML = html;
  document.body.classList.add('modal-open');
  if (m.type === 'shoot' && !isMakeup) bindShootSwipe();
}

function orderTypeLabel(type) {
  if (isMakeup) return '约妆';
  return type === 'event' ? '场照' : '正片';
}

function orderTypeBadge(type) {
  if (isMakeup) return '';
  const t = type === 'event' ? 'event' : 'portrait';
  return `<span class="order-type-badge ${t}">${t === 'event' ? '场照' : '正片'}</span>`;
}

/** 正片 / 场照 两种排单模式：切换字段标签与布局（不重绘表单，保留已填内容）。 */
function applyOrderTypeUI(type) {
  const form = $('form[data-form="order"]');
  if (!form) return;
  const t = type === 'event' ? 'event' : 'portrait';
  form.classList.toggle('order-type-event', t === 'event');
  form.classList.toggle('order-type-portrait', t === 'portrait');
  const hidden = $('#orderType');
  if (hidden) hidden.value = t;
  $$('form[data-form="order"] .order-type-btn').forEach((b) => b.classList.toggle('on', b.dataset.type === t));
  const label = $('#orderLocLabel');
  if (label) label.textContent = t === 'event' ? '活动 / 漫展 / 拍摄地点' : '拍摄地点 / 场景';
  const locInput = $('#orderActivityLocation');
  if (locInput) locInput.placeholder = t === 'event' ? '如：CP31 / 西湖边 · 柳浪闻莺（用 / 分隔活动与地点）' : '如：西湖边 · 柳浪闻莺';
  const pkgField = $('#orderPackageField');
  const totalField = $('#orderTotalField');
  const balField = $('#orderBalanceField');
  const moreField = $('#orderMoreField');
  const statusRow = $('#orderRowStatus');
  const payRow = $('#orderRowPay');
  const moreRow = $('#orderRowMore');
  const depField = $('#orderDeposit')?.closest('.field');
  if (!pkgField || !totalField || !balField || !moreField || !statusRow || !payRow || !moreRow || !depField) return;
  const pkgSel = $('#orderPackage');
  if (t === 'event') {
    pkgField.hidden = true;
    if (pkgSel) pkgSel.value = '';
    if (totalField.parentElement !== statusRow) statusRow.appendChild(totalField);
    if (balField.parentElement !== payRow) payRow.appendChild(balField);
  } else {
    pkgField.hidden = false;
    if (totalField.parentElement !== payRow) payRow.insertBefore(totalField, depField);
    if (balField.parentElement !== moreRow) moreRow.insertBefore(balField, moreField);
  }
}

function openOrderForm(id = null, defaults = {}) {
  state.modal = { type: 'orderForm', id: id || null, defaults };
  renderModal();
  if (!id) $('#orderFormTitle')?.focus({ preventScroll: true });
  const opened = state.modal;
  api('/api/other-busy').then(slots => {
    if (state.modal === opened && Array.isArray(slots)) {
      state.data.otherBusySlots = slots;
      syncOrderConflict();
    }
  }).catch(() => {}); // The last bootstrap already supplied a list for this session.
  setTimeout(() => {
    syncOrderConflict();
    if (!isMakeup) applyOrderTypeUI($('#orderType')?.value || 'portrait');
    updateOrderTimeDisplay();
  }, 50);
}

function closeModal() {
  const m = state.modal;
  if (!m) return;
  if (m.type === 'upload') {
    if (state.upload.busy) {
      toast('正在上传，请稍等一下', 'info');
      return;
    }
    resetUploadState();
  }
  if (m.type === 'batchImport' && m.busy) {
    toast('正在解析/导入，请稍等一下', 'info');
    return;
  }
  if (m.type === 'onboarding') onboardingDone();
  state.modal = null;
  renderModal();
  // 在动作查看器里可能改了动作集归属，关闭后同步刷新主页面
  if (m.type === 'pose') {
    refresh().catch(() => {});
  }
  // 手机 App：弹窗关闭后，之前被推迟的「拉取电脑端最新数据」可以继续了
  if (IS_MOBILE_APP && window.SG_MOBILE) window.SG_MOBILE.kick();
}

function modalBack() {
  const m = state.modal;
  if (!m) return;
  if (m.type === 'voice') stopVoiceInput();
  if (m.type === 'updatePrompt') {
    dismissUpdatePrompt();
    return;
  }
  if (m.type === 'archiveImport' && m.busy) return;
  if (m.type === 'upload') {
    closeModal();
    return;
  }
  if (m.type === 'pose' && m.backTo) {
    state.modal = m.backTo;
    renderModal();
    return;
  }
  if (m.type === 'posePicker') {
    state.modal = m.fromShoot
      ? { type: 'shoot', orderId: m.orderId, index: m.shootIndex || 0 }
      : { type: 'order', id: m.orderId, paymentOpen: false };
    renderModal();
    return;
  }
  closeModal();
}

/* ------------------------------ 现在拍（现场拍摄模式） ------------------------------ */

function pickShootOrder() {
  const orders = state.data?.orders || [];
  const today = todayStr();
  const nowHM = `${pad2(new Date().getHours())}:${pad2(new Date().getMinutes())}`;
  const candidates = sortOrdersAsc(orders.filter((o) => o.status !== 'cancelled' && o.status !== 'delivered' && o.date >= today));
  const todays = candidates.filter((o) => o.date === today);
  return todays.find((o) => orderSlots(o).some(slot => slot.startTime <= nowHM && slot.endTime > nowHM)) || todays[0] || candidates[0] || null;
}

function openShoot(orderId) {
  let order = orderId ? getOrderById(Number(orderId)) : null;
  if (!order) order = pickShootOrder();
  if (!order) {
    toast('还没有待拍的排单，先去排单页创建一场吧', 'info');
    return;
  }
  state.modal = { type: 'shoot', orderId: order.id, index: 0 };
  renderModal();
}

function shootNav(dir) {
  const m = state.modal;
  if (!m || m.type !== 'shoot') return;
  const order = getOrderById(m.orderId);
  if (!order) return;
  const poses = (order.poseIds || []).map(getPose).filter(Boolean);
  if (!poses.length) return;
  const cur = Math.min(Math.max(0, m.index || 0), poses.length - 1);
  m.index = ((cur + dir) % poses.length + poses.length) % poses.length;
  renderModal();
}

function shootGoto(index) {
  const m = state.modal;
  if (!m || m.type !== 'shoot') return;
  m.index = Math.max(0, Number(index) || 0);
  renderModal();
}

function shootToOrder() {
  const m = state.modal;
  if (!m || m.type !== 'shoot') return;
  state.modal = { type: 'order', id: m.orderId, paymentOpen: false };
  renderModal();
}

function shootOpenPicker() {
  const m = state.modal;
  if (!m || m.type !== 'shoot') return;
  const order = getOrderById(m.orderId);
  if (!order) return;
  const stateIndex = Math.min(Math.max(0, m.index || 0), Math.max(0, (order.poseIds || []).length - 1));
  state.modal = { type: 'posePicker', orderId: order.id, selected: new Set(order.poseIds || []), q: '', fromShoot: true, shootIndex: stateIndex };
  renderModal();
  setTimeout(() => {
    const input = $('#pickerSearch');
    if (input) input.focus();
  }, 50);
}

function bindShootSwipe() {
  const el = $('#overlayRoot .shoot');
  if (!el || el.dataset.swipeBound) return;
  el.dataset.swipeBound = '1';
  let sx = 0;
  let sy = 0;
  let st = 0;
  el.addEventListener(
    'touchstart',
    (e) => {
      if (!e.touches || e.touches.length !== 1) return;
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
      st = Date.now();
    },
    { passive: true },
  );
  el.addEventListener(
    'touchend',
    (e) => {
      if (!e.changedTouches || !e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - sx;
      const dy = e.changedTouches[0].clientY - sy;
      if (Date.now() - st > 800) return;
      if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.6) shootNav(dx < 0 ? 1 : -1);
    },
    { passive: true },
  );
}

function shootHTML(m) {
  const order = getOrderById(m.orderId);
  if (!order) {
    return `<div class="overlay shoot-overlay" data-action="backdrop-close"><div class="shoot" role="dialog" aria-modal="true"><header class="shoot-head"><div class="shoot-head-main"><p class="eyebrow">SHOOT MODE</p><h2>排单不存在</h2><p class="shoot-meta">这场排单可能已经被删除了。</p></div><button type="button" class="icon-btn shoot-close" data-action="close-modal" aria-label="退出拍摄模式">${icon('x')}</button></header><div class="shoot-empty"><span class="shoot-empty-ico">${icon('calendar')}</span><h3>找不到这场排单</h3><p>回到排单页重新打开一场拍摄吧。</p><button type="button" class="btn light" data-action="close-modal">${icon('x')}退出拍摄模式</button></div></div></div>`;
  }
  const posesAll = (order.poseIds || []).map(getPose).filter(Boolean);
  const idx = Math.min(Math.max(0, Number(m.index) || 0), Math.max(0, posesAll.length - 1));
  if (Number(m.index) !== idx) m.index = idx;
  const p = posesAll[idx] || null;
  const cue = p ? poseCue(p) : EMPTY_CUE;
  const cueRows = CUE_FIELDS.map((f) => ({ label: f.label, value: String(cue[f.key] || '').trim() })).filter((x) => x.value);
  const isToday = order.date === todayStr();
  const head = `<header class="shoot-head">
      <div class="shoot-head-main">
        <p class="eyebrow">SHOOT MODE · ${esc(fmtDateCN(order.date))}${isToday ? ' · 今天' : ''}</p>
        <h2>${esc(maskName(order.clientName))} ${statusPill(order.status)}</h2>
        <p class="shoot-meta"><span>${icon('clock')}${esc(order.startTime)} – ${esc(order.endTime)}</span><span>${icon('pin')}${esc(order.location ? maskLocation(order.location) : '地点待定')}</span>${order.packageName ? `<span>${esc(order.packageName)}</span>` : ''}</p>
      </div>
      <div class="shoot-head-actions">
        <button type="button" class="shoot-tool" data-action="shoot-to-order">${icon('book')}<span>排单</span></button>
        <button type="button" class="shoot-tool" data-action="shoot-pick">${icon('image')}<span>换动作</span></button>
        <button type="button" class="icon-btn shoot-close" data-action="close-modal" aria-label="退出拍摄模式">${icon('x')}</button>
      </div>
    </header>`;

  if (!posesAll.length) {
    return `<div class="overlay shoot-overlay" data-action="backdrop-close"><div class="shoot" role="dialog" aria-modal="true">
      ${head}
      <div class="shoot-empty">
        <span class="shoot-empty-ico">${icon('image')}</span>
        <h3>这场拍摄还没有关联动作</h3>
        <p>从动作库里挑几张参考图，现场就能按「体态 / 手部道具 / 视线 / 机位」一条条照着拍。</p>
        <div class="shoot-empty-actions">
          <button type="button" class="btn light" data-action="shoot-pick">${icon('plus')}选择动作</button>
          <button type="button" class="btn outline-light" data-action="shoot-to-order">查看排单</button>
        </div>
      </div>
    </div></div>`;
  }

  const cueHTML = cueRows.length
    ? `<div class="shoot-cue">${cueRows
        .map(
          (row) => `<div class="cue-line"><span class="cue-label">${esc(row.label)}</span><p>${esc(row.value)}</p></div>`,
        )
        .join('')}</div>`
    : `<div class="cue-empty">${icon('edit')}<p>这个动作还没有口令。回到动作库打开它，可以手动填写，或让 AI 自动补全「体态 / 手部道具 / 视线 / 机位」。</p></div>`;

  return `<div class="overlay shoot-overlay" data-action="backdrop-close"><div class="shoot" role="dialog" aria-modal="true">
    ${head}
    <div class="shoot-body">
      <div class="shoot-stage">
        <button type="button" class="shoot-arrow prev" data-action="shoot-prev" aria-label="上一个动作">${icon('chevron-left')}</button>
        <figure class="shoot-photo">
          <img src="${esc(p.url)}" alt="${esc(p.title)}">
          <span class="shoot-photo-count">${idx + 1} / ${posesAll.length}</span>
          <span class="shoot-photo-meta">${esc(p.category)} · ${esc(p.poseType)}${p.favorite ? ' · 已收藏' : ''}</span>
        </figure>
        <button type="button" class="shoot-arrow next" data-action="shoot-next" aria-label="下一个动作">${icon('chevron-right')}</button>
      </div>
      <aside class="shoot-info">
        <div class="shoot-info-head">
          <div>
            <p class="eyebrow">POSE ${String(idx + 1).padStart(2, '0')} / ${String(posesAll.length).padStart(2, '0')}</p>
            <h3 class="shoot-pose-title">${esc(p.title)}</h3>
          </div>
          <button type="button" class="shoot-open-pose" data-action="open-pose-from-shoot" data-pose-id="${p.id}" data-order-id="${order.id}" data-index="${idx}" aria-label="查看动作大图">${icon('eye')}<span>大图</span></button>
        </div>
        ${p.tags && p.tags.length ? `<div class="shoot-tags">${p.tags.slice(0, 8).map((t) => `<span class="shoot-tag">#${esc(t)}</span>`).join('')}</div>` : ''}
        ${p.note ? `<div class="shoot-note"><span class="cue-label">备注</span><p>${esc(maskNote(p.note))}</p></div>` : ''}
        ${cueHTML}
        <div class="shoot-thumbs">${posesAll
          .map(
            (x, i) => `<button type="button" class="shoot-thumb${i === idx ? ' on' : ''}" data-action="shoot-goto" data-index="${i}" aria-label="第 ${i + 1} 个动作：${esc(x.title)}"><img src="${esc(x.thumbUrl)}" alt="${esc(x.title)}" loading="lazy"><span>${i + 1}</span></button>`,
          )
          .join('')}</div>
        <p class="shoot-swipe-hint">${IS_MOBILE_APP ? '左右滑切换动作 · 点「换动作」调整这场参考' : '← → 键切换动作 · 点「换动作」调整这场参考'}</p>
      </aside>
    </div>
  </div></div>`;
}

/* ------------------------------ 弹层：排单详情 ------------------------------ */

function orderDetailHTML(m) {
  const o = getOrderById(m.id);
  if (!o) {
    return modalWrap(`<div class="modal-head"><div><p class="eyebrow">ORDER</p><h2>排单不存在</h2></div><button type="button" class="icon-btn" data-action="close-modal">${icon('x')}</button></div><div class="modal-body"><p class="muted">这场排单可能已经被删除了。</p></div>`, 'md');
  }
  const cancelled = o.status === 'cancelled';
  const currentIdx = STATUS_ORDER.indexOf(o.status);
  const total = o.totalCents;
  const paid = o.paidCents;
  const balance = o.balanceCents;
  const pct = total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : paid > 0 ? 100 : 0;
  const balanceLabel = balance < 0 ? `多收 ${money(Math.abs(balance))}` : `待收 ${money(balance)}`;
  const poseList = o.poseIds.map(getPose).filter(Boolean);
  const payTypeDefault = paid === 0 ? 'deposit' : 'balance';
  const payAmountDefault = balance > 0 ? centsToInput(balance) : '';
  const defaultType = m.payType || payTypeDefault;

  const pipeline = `<div class="pipeline${cancelled ? ' is-cancelled' : ''}">
    ${STATUS_ORDER.map((s, i) => {
      const isCurrent = o.status === s;
      const isDone = !cancelled && i < currentIdx;
      return `<button type="button" class="pipe-step${isCurrent ? ' current' : ''}${isDone ? ' done' : ''}" data-action="set-order-status" data-status="${s}" data-order-id="${o.id}">
        <span class="pipe-dot">${isDone ? icon('check') : i + 1}</span><span class="pipe-label">${STATUS[s].label}</span>
      </button>`;
    }).join('')}
  </div>
  ${cancelled ? `<div class="cancel-note">${icon('alert')}<span>${isMakeup ? '这份约妆已取消。' : '这场拍摄已取消。'}</span><button type="button" class="link" data-action="set-order-status" data-status="confirmed" data-order-id="${o.id}">${isMakeup ? '恢复预约' : '恢复为已定档'}</button></div>` : `<button type="button" class="link-quiet cancel-link" data-action="cancel-order" data-order-id="${o.id}">${isMakeup ? '取消约妆' : '取消这场拍摄'}</button>`}`;

  const paymentsHTML = o.payments.length
    ? o.payments
        .map(
          (p) => `<div class="pay-row">
            <span class="pay-type ${p.type}">${PAY_LABEL[p.type] || '收款'}</span>
            <div class="pay-row-main"><strong>${money(p.amountCents)}</strong><span>${fmtDateCN(p.paidAt)}${p.note ? ' · ' + esc(maskNote(p.note)) : ''}</span></div>
            <button type="button" class="icon-btn sm danger-hover" data-action="delete-payment" data-payment-id="${p.id}" aria-label="删除这笔收款">${icon('trash')}</button>
          </div>`,
        )
        .join('')
    : '<p class="muted pay-empty">还没有收款记录。</p>';

  const payForm = m.paymentOpen
    ? `<form class="pay-form" data-form="payment" data-order-id="${o.id}">
        <div class="pay-form-title">记录一笔收款</div>
        <input type="hidden" name="type" value="${defaultType}">
        <div class="seg segmented sm">
          ${['deposit', 'balance', 'other'].map((t) => `<button type="button" class="${defaultType === t ? 'on' : ''}" data-action="set-pay-type" data-type="${t}">${PAY_LABEL[t]}</button>`).join('')}
        </div>
        <div class="form-grid two">
          <label class="field"><span>金额（元）</span><input name="amount" type="number" min="0.01" step="0.01" inputmode="decimal" value="${esc(payAmountDefault)}" required placeholder="0"></label>
          <label class="field"><span>收款日期</span><input name="paidAt" type="date" value="${todayStr()}" required></label>
        </div>
        <label class="field"><span>备注（可选）</span><input name="note" maxlength="100" placeholder="如：微信转账 / 尾款结清" autocomplete="off"></label>
        <div class="form-actions">
          <button type="button" class="btn ghost sm" data-action="toggle-payment">收起</button>
          <button type="submit" class="btn primary sm">${icon('check')}确认收款</button>
        </div>
      </form>`
    : '';

  const contactHTML = [];
  if (o.wechat) {
    contactHTML.push(`<span class="contact-line"><span class="contact-text">${icon('chat')}${esc(maskContact(o.wechat))}</span><button type="button" class="icon-btn xs" data-action="copy" data-value="${esc(o.wechat)}" aria-label="复制 QQ/微信">${icon('copy')}</button></span>`);
  }

  const inner = `<div class="modal-head">
      <div><p class="eyebrow">ORDER #${String(o.id).padStart(3, '0')} · ${orderTypeLabel(o.orderType)}</p><h2>${esc(maskName(o.clientName))} ${statusPill(o.status)} ${orderTypeBadge(o.orderType)}</h2></div>
      <button type="button" class="icon-btn" data-action="close-modal" aria-label="关闭">${icon('x')}</button>
    </div>
    <div class="modal-body">
      ${pipeline}
      <div class="detail-grid">
        <div class="detail-item"><span class="detail-label">${icon('calendar')}${isMakeup ? '开妆 / 完妆时间' : '拍摄时间'}</span><strong>${fmtDateFull(o.date)}</strong><span>${esc(orderTimeRangeText(o))}</span></div>
        <div class="detail-item"><span class="detail-label">${icon('pin')}${isMakeup ? '化妆地点' : '拍摄地点'}</span><strong>${esc(o.location ? maskLocation(o.location) : '地点待定')}</strong>${o.location ? `<button type="button" class="link-quiet detail-copy" data-action="copy" data-value="${esc(o.location)}">复制地址</button>` : ''}</div>
        <div class="detail-item"><span class="detail-label">${icon('phone')}联系方式</span>${contactHTML.length ? `<div class="contact-list">${contactHTML.join('')}</div>` : '<span class="muted">未填写联系方式</span>'}</div>
        <div class="detail-item"><span class="detail-label">${icon('tag')}${isMakeup ? '妆造项目' : '拍摄套餐'}</span><strong>${esc(o.packageName || '未选择套餐')}</strong></div>
        <div class="detail-item"><span class="detail-label">${icon('users')}角色 / CN</span>${orderRoles(o).length ? `<div class="role-chip-row">${orderRoles(o).map((r) => `<span class="role-chip">${esc(r)}</span>`).join('')}</div>` : '<span class="muted">未填写角色</span>'}</div>
        <div class="detail-item"><span class="detail-label">${icon('book')}${isMakeup ? '妆面类型' : '活动 / 漫展'}</span><strong>${esc(o.activity || '未填写')}</strong></div>
      </div>
      ${o.notes ? `<div class="notes-box"><span class="detail-label">${isMakeup ? '妆造要求' : '备注'}</span><p>${esc(maskNote(o.notes))}</p></div>` : ''}

      <div class="money-card">
        <div class="money-head"><div><span class="detail-label">订单金额</span><strong class="money-total">${money(total)}</strong></div><span class="money-state${balance <= 0 && total > 0 ? ' clear' : ''}">${total === 0 ? '未填写金额' : balance <= 0 ? '已收清' : `已收 ${pct}%`}</span></div>
        <div class="bar"><span style="width:${pct}%"></span></div>
        <div class="money-stats"><div><span>已收</span><strong>${money(paid)}</strong></div><div><span>${balance < 0 ? '多收' : isMakeup ? '待收尾款' : '待收'}</span><strong${balance > 0 ? ' class="warn"' : ''}>${money(Math.abs(balance))}</strong></div></div>
        <div class="pay-list">${paymentsHTML}</div>
        <button type="button" class="btn ghost sm" data-action="toggle-payment">${icon('plus')}记录收款</button>
        ${payForm}
      </div>

      <div class="detail-section">
        <div class="section-head">
          <div><h3 class="detail-title">${isMakeup ? '本单妆面参考' : '动作参考'}</h3><p class="hint" style="margin:3px 0 0">${isMakeup ? '选择这位客户本次要做的造型。' : '把这场要拍的姿势放在一起，现场不慌。'}</p></div>
          <div class="ref-actions">
            <button type="button" class="btn ghost sm" data-action="open-shoot" data-id="${o.id}">${icon('aperture')}${isMakeup ? '开始化妆' : '现在拍'}</button>
            <button type="button" class="btn ghost sm" data-action="open-pose-picker" data-order-id="${o.id}">${icon('plus')}${isMakeup ? '选择参考图' : '选择动作'}</button>
          </div>
        </div>
        ${
          poseList.length
            ? `<div class="ref-grid">${poseList
                .map((p) => `<button type="button" class="ref-card" data-action="open-pose-ref" data-id="${p.id}" data-order-id="${o.id}"><img src="${esc(p.thumbUrl)}" alt="${esc(p.title)}" loading="lazy"><span>${esc(p.title)}</span></button>`)
                .join('')}</div>`
            : `<div class="ref-empty">${isMakeup ? '还没有关联的妆面参考。' : '还没有关联动作，点右上角去动作库挑几张。'}</div>`
        }
      </div>
    </div>
    <div class="modal-foot between">
      <button type="button" class="link-danger" data-action="delete-order" data-order-id="${o.id}">${icon('trash')}${isMakeup ? '删除约妆' : '删除排单'}</button>
      <div class="foot-actions">${!isMakeup && o.status === 'delivered' ? `<button type="button" class="btn ghost" data-action="order-recap" data-id="${o.id}">${icon('eye')}交付复盘</button>` : ''}<button type="button" class="btn ghost" data-action="close-modal">关闭</button><button type="button" class="btn primary" data-action="edit-order" data-id="${o.id}">${icon('edit')}${isMakeup ? '编辑约妆' : '编辑排单'}</button></div>
    </div>`;
  return modalWrap(inner, 'lg');
}

/* ------------------------------ 弹层：排单表单 ------------------------------ */

const ORDER_TIME_PRESETS = [
  { key: 'morning', label: '上午', hint: '09:00–12:00', start: '09:00', end: '12:00' },
  { key: 'noon', label: '中午', hint: '12:00–14:00', start: '12:00', end: '14:00' },
  { key: 'afternoon', label: '下午', hint: '14:00–18:00', start: '14:00', end: '18:00' },
  { key: 'evening', label: '晚上', hint: '18:00–21:00', start: '18:00', end: '21:00' },
  { key: 'allday', label: '全天', hint: '09:00–18:00', start: '09:00', end: '18:00' },
];

const timeSheetState = { open: false, tab: 'fuzzy', fuzzyKey: '', mode: 'portrait', fuzzySlot: '', startH: '09', startM: '00', endH: '', endM: '' };

function normalizeDashText(value) {
  return String(value || '').replace(/-/g, '–').trim();
}

/** 场照时段：10:00–17:00，每 25 分钟一段（最后一段 16:40–17:00 收口）。 */
function eventTimeSlots() {
  const slots = [];
  const endMin = 17 * 60;
  for (let m = 10 * 60; m < endMin; m += 25) {
    const e = Math.min(m + 25, endMin);
    const start = `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`;
    const end = `${pad2(Math.floor(e / 60))}:${pad2(e % 60)}`;
    slots.push({ start, end, label: `${start}–${end}` });
  }
  return slots;
}

function currentOrderType() {
  return $('#orderType')?.value === 'event' ? 'event' : 'portrait';
}

/** 场照时段是否已被占用（同一天、未取消、时间有重叠；编辑当前排单时排除自己）。 */
function eventSlotTaken(slot, date, selfId) {
  const orders = state.data?.orders || [];
  const overlaps = s => s.startTime < slot.end && s.endTime > slot.start;
  return orders.some(o => o.id !== selfId && o.status !== 'cancelled' && o.date === date && orderSlots(o).some(overlaps))
    || (state.data.otherBusySlots || []).some(s => s.date === date && overlaps(s));
}

function timeSummaryText(start, end) {
  const s = String(start || '');
  const e = String(end || '');
  if (!s) return '请选择时间';
  if (!e) return `${s} 起`;
  return `${s}–${e}`;
}

function timeSummaryHTML(start, end) {
  return esc(timeSummaryText(start, end));
}

function combinedTimeSummaryText(fuzzy, start, end) {
  return `${fuzzy || '未选'} · ${timeSummaryText(start, end)}`;
}

function combinedTimeSummaryHTML(fuzzy, start, end) {
  return esc(combinedTimeSummaryText(fuzzy, start, end));
}

function updateOrderTimeDisplay() {
  const fuzzyRaw = $('#orderTimeFuzzy')?.value || '';
  const s = $('#orderStartTime')?.value || '';
  const e = $('#orderEndTime')?.value || '';
  const fuzzyEl = $('#orderTimeFuzzyMini');
  if (fuzzyEl) {
    const sameAsRange = !!fuzzyRaw && normalizeDashText(fuzzyRaw) === `${s}–${e}`;
    fuzzyEl.textContent = sameAsRange ? '' : fuzzyRaw || '未选';
  }
  const el = $('#orderTimeSummary');
  if (!el) return;
  el.textContent = timeSummaryText(s, e);
}

function syncOrderPayFromTotal() {
  const totalEl = $('#orderTotal');
  const depEl = $('#orderDeposit');
  const balEl = $('#orderBalance');
  if (!totalEl || !depEl || !balEl) return;
  if (totalEl.value === '') {
    balEl.value = '';
    return;
  }
  const totalCents = toCents(totalEl.value || '0');
  const depCents = toCents(depEl.value || '0');
  balEl.value = centsToInput(Math.max(0, totalCents - depCents));
}

function timeSheetWheelHTML(field, values, selected) {
  return `<div class="time-wheel" data-wheel="${field}" aria-label="${field}">
    <div class="wheel-track">${values
      .map((it) => `<button type="button" class="wheel-item${it.value === selected ? ' on' : ''}" data-action="time-wheel-pick" data-wheel="${field}" data-value="${esc(it.value)}">${esc(it.label)}</button>`)
      .join('')}</div>
  </div>`;
}

function timeSheetHTML(date) {
  const st = timeSheetState;
  const hourItems = ORDER_HOURS.map((h) => ({ value: h, label: `${Number(h)}时` }));
  const minuteItems = ORDER_MINUTES.map((m) => ({ value: m, label: `${m}分` }));
  const endHourItems = [{ value: '', label: '--' }, ...hourItems];
  const endMinuteItems = [{ value: '', label: '--' }, ...minuteItems];
  const isEvent = st.mode === 'event';
  const slots = eventTimeSlots();
  const selfId = state.modal?.type === 'orderForm' && state.modal.id ? Number(state.modal.id) : null;
  const fuzzyHTML = isEvent
    ? `<div class="time-fuzzy-grid event-slots">${slots
        .map((sl) => {
          const taken = eventSlotTaken(sl, date, selfId);
          return `<button type="button" class="time-fuzzy-opt event-slot${st.chosen.includes(sl.label) ? ' on' : ''}${taken ? ' taken' : ''}" data-action="time-sheet-slot" data-start="${sl.start}" data-end="${sl.end}" data-label="${sl.label}"${taken ? ' title="该时段已被占用（仍可选择）"' : ''}><strong>${sl.label}</strong></button>`;
        })
        .join('')}</div><div class="time-fuzzy-foot">${st.chosen.length ? '<button type="button" class="link" data-action="time-sheet-fuzzy-clear">清空时段</button>' : ''}<span class="hint">可多选同一天的拍摄时段，再点一次取消。灰色划线表示撞期。</span></div>`
    : `<div class="time-fuzzy-grid">${ORDER_TIME_PRESETS.map(
        (p) => `<button type="button" class="time-fuzzy-opt${st.fuzzyKey === p.key ? ' on' : ''}" data-action="time-sheet-fuzzy" data-key="${p.key}"><strong>${p.label}</strong><em>${p.hint}</em></button>`,
      ).join('')}</div><div class="time-fuzzy-foot">${st.fuzzyKey ? '<button type="button" class="link" data-action="time-sheet-fuzzy-clear">清空模糊时间</button>' : ''}<span class="hint">模糊时间与准确时间是两个独立字段，分别保存；这里选模糊时段不会改动准确时间。</span></div>`;
  const preciseHTML = `<div class="time-precise-pair">
      <div class="time-precise-col">
        <div class="time-precise-title">开始时间</div>
        <div class="time-wheel-group">
          ${timeSheetWheelHTML('startH', hourItems, st.startH)}
          <span class="wheel-colon">:</span>
          ${timeSheetWheelHTML('startM', minuteItems, st.startM)}
        </div>
      </div>
      <span class="time-precise-sep">至</span>
      <div class="time-precise-col">
        <div class="time-precise-title">截止时间（可不选）</div>
        <div class="time-wheel-group">
          ${timeSheetWheelHTML('endH', endHourItems, st.endH)}
          <span class="wheel-colon">:</span>
          ${timeSheetWheelHTML('endM', endMinuteItems, st.endM)}
        </div>
      </div>
    </div>
    ${isEvent ? '' : `<div class="time-precise-presets"><span class="field-label">预设时间（只改准确时间）</span>${ORDER_TIME_PRESETS.map(
      (p) => `<button type="button" class="time-mini-preset" data-action="time-sheet-preset" data-start="${p.start}" data-end="${p.end}">${p.label} ${p.hint}</button>`,
    ).join('')}</div>`}`;
  return `<div class="time-sheet-overlay" data-time-sheet-backdrop>
    <div class="time-sheet" role="dialog" aria-modal="true" aria-label="选择拍摄时间">
      <div class="time-sheet-head">
        <strong>选择 ${esc(date)} 时间</strong>
        <button type="button" class="btn xhs-btn sm" data-action="time-sheet-confirm">确认</button>
      </div>
      <div class="time-tabs" role="tablist">
        <button type="button" class="time-tab${st.tab === 'fuzzy' ? ' on' : ''}" data-action="time-sheet-tab" data-tab="fuzzy">${st.mode === 'event' ? '场照多选' : '模糊'}</button>
        <button type="button" class="time-tab${st.tab === 'precise' ? ' on' : ''}" data-action="time-sheet-tab" data-tab="precise">精准</button>
      </div>
      <div class="time-sheet-body">${st.tab === 'fuzzy' ? fuzzyHTML : preciseHTML}</div>
    </div>
  </div>`;
}

function initTimeWheels() {
  $$('#orderTimeSheet .time-wheel').forEach((wheel) => {
    if (wheel.dataset.inited === '1') return;
    wheel.dataset.inited = '1';
    const items = Array.from(wheel.querySelectorAll('.wheel-item'));
    const active = wheel.querySelector('.wheel-item.on');
    const idx = Math.max(0, items.indexOf(active));
    wheel.scrollTop = idx * 36;
    let timer = null;
    wheel.addEventListener('scroll', () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const i = Math.max(0, Math.min(items.length - 1, Math.round(wheel.scrollTop / 36)));
        const item = items[i];
        if (!item) return;
        items.forEach((x) => x.classList.toggle('on', x === item));
        const field = wheel.dataset.wheel;
        if (field) {
          timeSheetState[field] = item.dataset.value;
          if (timeSheetState.mode === 'event') timeSheetState.fuzzySlot = '';
        }
      }, 90);
    });
  });
}

function renderTimeSheet() {
  const root = $('#orderTimeSheet');
  if (!root || !timeSheetState.open) return;
  const date = $('#orderDate')?.value || todayStr();
  root.innerHTML = timeSheetHTML(date);
  const overlay = root.querySelector('.time-sheet-overlay');
  if (overlay) {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeTimeSheet();
    });
  }
  requestAnimationFrame(() => initTimeWheels());
}

function openTimeSheet(preferredTab = '') {
  const start = $('#orderStartTime')?.value || '10:00';
  const end = $('#orderEndTime')?.value || '';
  const sp = parseHmTime(start);
  const ep = end ? parseHmTime(end) : { h: '', m: '' };
  const fuzzyLabel = $('#orderTimeFuzzy')?.value || '';
  const mode = currentOrderType();
  const fuzzyPreset = ORDER_TIME_PRESETS.find((p) => p.label === fuzzyLabel);
  const eventSlots = mode === 'event' ? eventTimeSlots() : [];
  const slot =
    eventSlots.find((sl) => sl.label === normalizeDashText(fuzzyLabel)) ||
    eventSlots.find((sl) => sl.start === start && sl.end === end);
  const tab =
    preferredTab === 'fuzzy' || preferredTab === 'precise' ? preferredTab : mode === 'event' ? 'fuzzy' : 'precise';
  Object.assign(timeSheetState, {
    open: true,
    tab,
    mode,
    chosen: [slot?.label || (extraSlotValues().length ? `${start}–${end}` : ''), ...extraSlotValues().map(s => `${s.startTime}–${s.endTime}`)].filter(Boolean),
    slotsChanged: false,
    fuzzyKey: mode === 'event' ? '' : fuzzyPreset ? fuzzyPreset.key : '',
    fuzzySlot: mode === 'event' && slot ? slot.label : '',
    startH: sp.h,
    startM: sp.m,
    endH: end ? ep.h : '',
    endM: end ? ep.m : '',
  });
  const root = $('#orderTimeSheet');
  if (!root) return;
  root.hidden = false;
  document.body.classList.add('time-sheet-open');
  renderTimeSheet();
  setTimeout(() => {
    const first = $('#orderTimeSheet .time-tab');
    if (first) first.focus();
  }, 60);
}

function closeTimeSheet() {
  const root = $('#orderTimeSheet');
  if (root) {
    root.hidden = true;
    root.innerHTML = '';
  }
  timeSheetState.open = false;
  document.body.classList.remove('time-sheet-open');
}

function applyTimeSheet() {
  const st = timeSheetState;
  const fuzzyPreset = ORDER_TIME_PRESETS.find((x) => x.key === st.fuzzyKey);
  const fuzzyLabel = st.mode === 'event' ? st.fuzzySlot || '' : fuzzyPreset ? fuzzyPreset.label : '';
  let start = `${st.startH || '09'}:${st.startM || '00'}`;
  let end = st.endH ? `${st.endH}:${st.endM || '00'}` : addMinutes(start, 90);
  if (end <= start) end = addMinutes(start, 90);
  const hs = $('#orderStartTime');
  const he = $('#orderEndTime');
  const hf = $('#orderTimeFuzzy');
  if (st.mode === 'event' && st.tab === 'fuzzy' && st.slotsChanged) {
    const slots = [...new Set(st.chosen)].sort().map(label => {
      const [startTime,endTime] = label.split('–');
      return {startTime,endTime};
    });
    if (!slots.length) return toast('请选择至少一个时段，或切换到准确时间', 'info');
    let schedule;
    try { schedule = normalizeSchedule(slots[0].startTime, slots[0].endTime, slots.slice(1)); }
    catch (err) { return toast(err.message, 'error'); }
    start = schedule.startTime;
    end = schedule.endTime;
    $('#extraSlots').innerHTML = schedule.extraSlots.map(slotField).join('');
  }
  if (hs) hs.value = start;
  if (he) he.value = end;
  if (hf) hf.value = extraSlotValues().length ? '' : fuzzyLabel;
  updateOrderTimeDisplay();
  closeTimeSheet();
  syncOrderConflict();
}

const ORDER_HOURS = Array.from({ length: 24 }, (_, i) => pad2(i));
const ORDER_MINUTES = Array.from({ length: 60 }, (_, i) => pad2(i));

function parseHmTime(value) {
  const m = String(value || '').match(/^(\d{1,2}):(\d{2})/);
  if (!m) return { h: '10', m: '00' };
  return { h: pad2(Math.max(0, Math.min(23, Number(m[1])))), m: pad2(Math.max(0, Math.min(59, Number(m[2])))) };
}

function orderHourOptionsHTML(selected) {
  const cur = parseHmTime(selected).h;
  return ORDER_HOURS.map((v) => `<option value="${v}"${v === cur ? ' selected' : ''}>${v}</option>`).join('');
}

function orderMinuteOptionsHTML(selected) {
  const cur = parseHmTime(selected).m;
  return ORDER_MINUTES.map((v) => `<option value="${v}"${v === cur ? ' selected' : ''}>${v}</option>`).join('');
}

function setPreciseTime(which, value) {
  const hm = parseHmTime(value);
  const time = `${hm.h}:${hm.m}`;
  const hidden = $(`#order${which}Time`);
  const hSel = $(`#order${which}Hour`);
  const mSel = $(`#order${which}Minute`);
  if (hSel) hSel.value = hm.h;
  if (mSel) mSel.value = hm.m;
  if (hidden) hidden.value = time;
  return time;
}

function syncPreciseFromSelects(which) {
  const h = $(`#order${which}Hour`)?.value;
  const m = $(`#order${which}Minute`)?.value;
  if (!h || !m) return '';
  const time = `${h}:${m}`;
  const hidden = $(`#order${which}Time`);
  if (hidden) hidden.value = time;
  return time;
}

function updateOrderTimePresets() {
  const start = $('#orderStartTime')?.value || '';
  const end = $('#orderEndTime')?.value || '';
  const matched = ORDER_TIME_PRESETS.find((p) => p.start === start && p.end === end);
  $$('#orderTimePresets .time-preset').forEach((btn) => {
    btn.classList.toggle('on', !!matched && btn.dataset.slot === matched.key);
  });
}

function roleField(value = '') {
  return `<div class="booking-extra-row"><input aria-label="角色名称" name="extraRole" maxlength="30" value="${esc(value)}" placeholder="角色 / CN"><button type="button" class="btn ghost sm" data-action="booking-remove" aria-label="移除角色">移除</button></div>`;
}

function slotField(slot = {}) {
  return `<div class="booking-extra-row booking-slot"><input type="time" aria-label="额外开始时间" name="extraStart" value="${esc(slot.startTime || '')}" required><span>至</span><input type="time" aria-label="额外结束时间" name="extraEnd" value="${esc(slot.endTime || '')}" required><button type="button" class="btn ghost sm" data-action="booking-remove" aria-label="移除时段">移除</button></div>`;
}

function extraSlotValues() {
  return $$('.booking-slot').map(row => ({startTime:row.querySelector('[name=extraStart]').value, endTime:row.querySelector('[name=extraEnd]').value}));
}

function orderFormHTML(m) {
  const o = m.id ? getOrderById(m.id) : null;
  const d = m.defaults || {};
  let rememberedType = 'portrait';
  try {
    rememberedType = localStorage.getItem('gato-order-type') === 'event' ? 'event' : 'portrait';
  } catch {
    rememberedType = 'portrait';
  }
  const v = o
    ? {
        clientName: o.clientName,
        phone: o.phone,
        wechat: o.wechat,
        date: o.date,
        startTime: o.startTime,
        endTime: o.endTime,
        timeFuzzy: o.timeFuzzy || '',
        orderType: o.orderType === 'event' ? 'event' : 'portrait',
        location: o.location,
        packageId: o.packageId,
        total: centsToInput(o.totalCents),
        deposit: centsToInput(o.paidCents),
        balance: centsToInput(Math.max(0, o.balanceCents)),
        status: o.status,
        notes: o.notes,
        roles: orderRoles(o).join('、'),
        activity: o.activity || '',
        clientRole: o.clientName,
        activityLocation: o.orderType === 'event' ? `${o.activity ? o.activity + ' / ' : ''}${o.location || ''}` : o.location || '',
      }
    : {
        clientName: '',
        phone: '',
        wechat: '',
        date: d.date || todayStr(),
        startTime: d.startTime || '10:00',
        endTime: d.endTime || '11:30',
        timeFuzzy: d.timeFuzzy || '',
        orderType: state.route === 'orders' && state.orderUI.type !== 'all' ? state.orderUI.type : rememberedType,
        location: '',
        packageId: '',
        total: '',
        deposit: d.deposit || '',
        balance: d.balance || '',
        status: 'pending',
        notes: '',
        roles: d.roles || '',
        activity: d.activity || '',
        clientRole: d.clientRole || '',
        activityLocation: d.activityLocation || '',
      };
  const pkgOptions = state.data.packages
    .map((p) => `<option value="${p.id}"${String(v.packageId) === String(p.id) ? ' selected' : ''}>${esc(p.name)} · ¥${fmtMoney(p.priceCents)}${p.active ? '' : '（已停用）'}</option>`)
    .join('');
  const statusOptions = [...STATUS_ORDER, 'cancelled'].map((s) => `<option value="${s}"${v.status === s ? ' selected' : ''}>${STATUS[s].label}</option>`).join('');
  const moreOpen = !!(o && (String(v.notes || '').trim() || String(v.wechat || '').trim()));
  const inner = `<form data-form="order" data-id="${o ? o.id : ''}">
    <div class="modal-head">
      <div><p class="eyebrow">${o ? 'EDIT BOOKING' : 'NEW BOOKING'}</p><h2 id="orderFormTitle" tabindex="-1">${o ? '编辑排单' : '新增排单'}</h2></div>
      <div class="order-head-actions">
        <div class="order-type-switch" role="group" aria-label="排单类型">
          <button type="button" class="order-type-btn${v.orderType === 'portrait' ? ' on' : ''}" data-action="order-type" data-type="portrait">正片</button>
          <button type="button" class="order-type-btn${v.orderType === 'event' ? ' on' : ''}" data-action="order-type" data-type="event">场照</button>
        </div>
        <button type="button" class="icon-btn" data-action="close-modal" aria-label="关闭">${icon('x')}</button>
      </div>
    </div>
    <div class="modal-body">
      <label class="field order-combined-field"><span>客户 / 角色 / CN <i>*</i></span><input id="orderClientRole" name="clientRole" value="${esc(v.clientRole)}" required maxlength="240" placeholder="如：小满 / 胡桃、芙宁娜（用 / 分隔客户与角色）" autocomplete="off"></label>
      <div id="bookingRoles">${(o ? orderRoles(o) : []).map(roleField).join('')}</div>
      <button type="button" class="btn ghost sm" data-action="booking-add-role">${icon('plus')}添加角色</button>
      <div class="form-grid two order-grid order-datetime-grid">
        <label class="field"><span>拍摄日期 <i>*</i></span><input id="orderDate" name="date" type="date" value="${esc(v.date)}" required></label>
        <div class="field order-time-compact">
          <span>拍摄时间</span>
          <button type="button" class="time-pick-row compact" data-action="open-time-sheet" aria-label="选择拍摄时间">
            <span class="time-mini-text">
              <span class="time-mini-fuzzy" id="orderTimeFuzzyMini">${esc(v.timeFuzzy || '未选')}</span>
              <span class="time-mini-precise" id="orderTimeSummary">${timeSummaryHTML(v.startTime, v.endTime)}</span>
            </span>
            <span class="time-pick-arrow">${icon('chevron-right')}</span>
          </button>
          <input type="hidden" id="orderTimeFuzzy" name="timeFuzzy" value="${esc(v.timeFuzzy || '')}">
          <input type="hidden" id="orderStartTime" name="startTime" value="${esc(v.startTime)}">
          <input type="hidden" id="orderEndTime" name="endTime" value="${esc(v.endTime)}">
          <input type="hidden" id="orderType" name="orderType" value="${esc(v.orderType)}">
        </div>
      </div>
      <div id="extraSlots">${(o?.extraSlots || []).map(slotField).join('')}</div>
      <button type="button" class="btn ghost sm" data-action="booking-add-slot">${icon('plus')}添加同日时段</button>
      <div id="orderConflict" class="conflict hidden"></div>
      <label class="field order-combined-field" id="orderLocField"><span id="orderLocLabel">${v.orderType === 'event' ? '活动 / 漫展 / 拍摄地点' : '拍摄地点 / 场景'}</span><input id="orderActivityLocation" name="activityLocation" value="${esc(v.activityLocation)}" maxlength="220" placeholder="${v.orderType === 'event' ? '如：CP31 / 西湖边 · 柳浪闻莺（用 / 分隔活动与地点）' : '如：西湖边 · 柳浪闻莺'}" autocomplete="off"></label>
      <div class="form-grid two order-grid" id="orderRowStatus">
        <label class="field"><span>状态</span><select name="status">${statusOptions}</select></label>
        <label class="field order-package-field" id="orderPackageField"><span>套餐</span><select id="orderPackage" name="packageId"><option value="">不选择套餐</option>${pkgOptions}</select></label>
      </div>
      <div class="form-grid two order-grid" id="orderRowPay">
        <label class="field" id="orderTotalField"><span>全款（元）</span><input id="orderTotal" name="total" type="number" min="0" step="0.01" inputmode="decimal" value="${esc(v.total)}" placeholder="如：899"></label>
        ${o
          ? `<label class="field"><span>定金（已收）</span><input id="orderDeposit" value="${esc(v.deposit)}" readonly tabindex="-1" aria-label="已收定金"></label>`
          : `<label class="field"><span>定金（元）</span><input id="orderDeposit" name="deposit" type="number" min="0" step="0.01" inputmode="decimal" value="${esc(v.deposit)}" placeholder="0"></label>`}
      </div>
      <div class="form-grid two order-grid" id="orderRowMore">
        <div class="field" id="orderBalanceField"><span>尾款（自动）</span><input id="orderBalance" class="order-auto-input" value="${esc(v.balance)}" readonly tabindex="-1" inputmode="decimal" placeholder="自动算" aria-label="尾款（自动计算）"></div>
        <div class="field order-more-field" id="orderMoreField">
          <span>更多（选填）</span>
          <button type="button" class="order-more-toggle compact${moreOpen ? ' open' : ''}" data-action="toggle-order-more" aria-expanded="${moreOpen ? 'true' : 'false'}">
            <span class="order-more-title">备注、QQ / 微信</span>
            ${icon('chevron-down')}
          </button>
        </div>
      </div>
      <div class="order-more-body" id="orderMoreBody"${moreOpen ? '' : ' hidden'}>
        <label class="field"><span>备注</span><textarea name="notes" rows="3" placeholder="服装、妆造、客户偏好、注意事项…">${esc(v.notes)}</textarea></label>
        <label class="field"><span>QQ / 微信</span><input name="wechat" value="${esc(v.wechat)}" maxlength="40" autocomplete="off" placeholder="如：QQ 123456 / 微信号（可留空）"></label>
        <p class="form-hint">选择套餐会自动带入全款与时长；如果时间和其他排单重叠，会给出提示，但仍然可以保存。</p>
      </div>
      <div id="orderTimeSheet" class="time-sheet-root" hidden></div>
    </div>
    <div class="modal-foot">
      <button type="button" class="btn ghost" data-action="close-modal">取消</button>
      <button type="submit" class="btn primary">${o ? '保存修改' : '创建排单'}</button>
    </div>
  </form>`;
  return modalWrap(inner, 'md');
}

function syncOrderConflict() {
  const box = $('#orderConflict');
  if (!box) return;
  const date = $('#orderDate')?.value;
  const start = $('#orderStartTime')?.value;
  const end = $('#orderEndTime')?.value;
  if (!date || !start || !end || end <= start) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return;
  }
  const selfId = state.modal?.type === 'orderForm' && state.modal.id ? Number(state.modal.id) : null;
  const slots = [{startTime:start,endTime:end}, ...extraSlotValues()].filter(s => s.startTime && s.endTime && s.endTime > s.startTime);
  const messages = [];
  for (const slot of slots) {
    const overlaps = s => s.startTime < slot.endTime && s.endTime > slot.startTime;
    const matches = state.data.orders.filter(o => o.id !== selfId && o.date === date && o.status !== 'cancelled' && orderSlots(o).some(overlaps));
    const range = `${slot.startTime}–${slot.endTime}`;
    if (matches.length) messages.push(`${range} 与「${[...new Set(matches.map(o => maskName(o.clientName)))].join('、')}」的预约重叠`);
    if ((state.data.otherBusySlots || []).some(s => s.date === date && overlaps(s))) messages.push(`${range} ${isMakeup ? '该时段已有摄影排单' : '该时段已有约妆'}`);
  }
  box.classList.toggle('hidden', !messages.length);
  box.innerHTML = messages.length ? `${icon('alert')}<span>${esc(messages.join('。'))}，仍可保存。</span>` : '';
}

/* ------------------------------ 弹层：某一天 ------------------------------ */

function dayModalHTML(m) {
  const list = ordersOnDate(m.date);
  const inner = `<div class="modal-head">
      <div><p class="eyebrow">DAY PLAN</p><h2>${fmtDateFull(m.date)}</h2><p class="modal-sub">${list.length ? `${list.length} ${isMakeup ? '份约妆' : '场拍摄'}` : (isMakeup ? '这一天还没有约妆' : '这一天还没有排单')}</p></div>
      <button type="button" class="icon-btn" data-action="close-modal" aria-label="关闭">${icon('x')}</button>
    </div>
    <div class="modal-body">
      ${list.length ? `<div class="order-list">${list.map(orderRowHTML).join('')}</div>` : `<div class="empty-state small"><span class="empty-ico">${icon('calendar')}</span><h3>这一天是空的</h3><p>${isMakeup ? '点下方按钮预约这一天。' : '给自己留个白，或者安排一场拍摄。'}</p></div>`}
    </div>
    <div class="modal-foot">
      <button type="button" class="btn ghost" data-action="close-modal">关闭</button>
      <button type="button" class="btn primary" data-action="new-order" data-date="${esc(m.date)}">${icon('plus')}${isMakeup ? '在这天新增约妆' : '在这天新增排单'}</button>
    </div>`;
  return modalWrap(inner, 'md');
}

/* ------------------------------ 弹层：选择动作 ------------------------------ */

function pickerGridHTML(selected, q, posesAll) {
  const query = String(q || '').trim().toLowerCase();
  const list = posesAll.filter((p) => {
    if (!query) return true;
    return [p.title, p.category, p.poseType, p.note, ...(p.roles || []), ...p.tags].join(' ').toLowerCase().includes(query);
  });
  if (!list.length) return `<div class="empty-state small"><h3>${isMakeup ? '没有匹配的妆面参考' : '没有匹配的动作'}</h3><p>换个关键词试试。</p></div>`;
  return list
    .map(
      (p) => `<button type="button" class="pick-card${selected.has(p.id) ? ' selected' : ''}" data-action="picker-toggle" data-id="${p.id}">
        <img src="${esc(p.thumbUrl)}" alt="${esc(p.title)}" loading="lazy">
        <span class="pick-shade"></span>
        <span class="pick-title">${esc(p.title)}</span>
        <span class="pick-check">${selected.has(p.id) ? icon('check') : ''}</span>
      </button>`,
    )
    .join('');
}

function posePickerHTML(m) {
  const order = getOrderById(m.orderId);
  if (!order) {
    return modalWrap(`<div class="modal-head"><div><p class="eyebrow">POSES</p><h2>排单不存在</h2></div><button type="button" class="icon-btn" data-action="close-modal">${icon('x')}</button></div><div class="modal-foot"><button type="button" class="btn ghost" data-action="close-modal">关闭</button></div>`, 'md');
  }
  if (!m.selected) m.selected = new Set(order.poseIds);
  const posesAll = poseLib();
  let grid;
  if (!posesAll.length) {
    grid = `<div class="empty-state small"><span class="empty-ico">${icon('image')}</span><h3>${isMakeup ? '妆面参考库是空的' : '动作库是空的'}</h3><p>${isMakeup ? '在妆面参考页添加图片后，就可以关联给这份约妆。' : '先上传一些动作参考图，再回来关联给这场拍摄。'}</p></div>`;
  } else {
    grid = pickerGridHTML(m.selected, m.q || '', posesAll);
  }
  const inner = `<div class="modal-head">
      <div><p class="eyebrow">POSE REFERENCES</p><h2>为「${esc(maskName(order.clientName))}」${isMakeup ? '选择妆面参考' : '选择动作'}</h2><p class="modal-sub">${fmtDateCN(order.date)} ${esc(order.startTime)} · ${isMakeup ? '参考图将出现在这份约妆里' : '选中的动作会出现在排单详情里'}</p></div>
      <button type="button" class="icon-btn" data-action="picker-cancel" aria-label="返回">${icon('x')}</button>
    </div>
    <div class="picker-toolbar">
      <div class="search-box">${icon('search')}<input id="pickerSearch" type="search" placeholder="${isMakeup ? '搜索妆面、角色或标签…' : '搜索动作或标签…'}" value="${esc(m.q || '')}" autocomplete="off"></div>
      <span class="picker-count" id="pickerCount">已选 ${m.selected.size} 个</span>
    </div>
    <div class="picker-body"><div class="picker-grid" id="pickerGrid">${grid}</div></div>
    <div class="modal-foot">
      <button type="button" class="btn ghost" data-action="picker-cancel">返回</button>
      <button type="button" class="btn primary" data-action="save-pose-picker">${icon('check')}完成</button>
    </div>`;
  return modalWrap(inner, 'xl');
}

function paintPickerGrid() {
  const m = state.modal;
  if (!m || m.type !== 'posePicker') return;
  const grid = $('#pickerGrid');
  if (grid) grid.innerHTML = pickerGridHTML(m.selected, m.q || '', poseLib());
}

function paintPickerCount() {
  const m = state.modal;
  if (!m || m.type !== 'posePicker') return;
  const el = $('#pickerCount');
  if (el) el.textContent = `已选 ${m.selected.size} 个`;
}

/* ------------------------------ 离线 AI 标签（MobileCLIP-S0，内置轻量模型） ------------------------------ */

const OFFLINE_AI_BASE = '/vendor/offline-ai/';
const offlineAI = { promise: null, session: null, tags: null };

function loadOfflineAIScript() {
  return new Promise((resolve, reject) => {
    if (window.ort) return resolve(window.ort);
    const s = document.createElement('script');
    s.src = OFFLINE_AI_BASE + 'ort.js';
    s.async = true;
    s.onload = () => (window.ort ? resolve(window.ort) : reject(new Error('离线 AI 运行库加载失败')));
    s.onerror = () => reject(new Error('离线 AI 运行库加载失败'));
    document.head.appendChild(s);
  });
}

function getOfflineAI() {
  if (!offlineAI.promise) {
    offlineAI.promise = (async () => {
      const ort = await loadOfflineAIScript();
      ort.env.wasm.wasmPaths = OFFLINE_AI_BASE;
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.proxy = false;
      ort.env.wasm.simd = true;
      const [tags, session] = await Promise.all([
        fetch(OFFLINE_AI_BASE + 'tags.json', { cache: 'force-cache' }).then((r) => {
          if (!r.ok) throw new Error('离线 AI 标签词表读取失败');
          return r.json();
        }),
        ort.InferenceSession.create(OFFLINE_AI_BASE + 'vision_model_fp16.onnx', { executionProviders: ['wasm'] }),
      ]);
      if (!tags || !Array.isArray(tags.tags) || !tags.tags.length) throw new Error('离线 AI 标签词表为空');
      offlineAI.tags = tags;
      offlineAI.session = session;
      return { ort, tags, session };
    })().catch((err) => {
      offlineAI.promise = null;
      throw err;
    });
  }
  return offlineAI.promise;
}

function loadOfflineAIImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片加载失败，无法使用离线 AI'));
    img.src = src;
  });
}

/** 用内置 MobileCLIP-S0 给图片打标签：返回按相似度排序的 [zh, score]。纯本机，不上传图片。 */
async function offlineAITagImage(src, topN = 6) {
  const { ort, tags, session } = await getOfflineAI();
  const img = await loadOfflineAIImage(src);
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法读取图片');
  const scale = size / Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
  const nw = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
  const nh = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
  ctx.drawImage(img, Math.round((size - nw) / 2), Math.round((size - nh) / 2), nw, nh);
  const data = ctx.getImageData(0, 0, size, size).data;
  const plane = size * size;
  const f = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i++) {
    f[i] = data[i * 4] / 255;
    f[plane + i] = data[i * 4 + 1] / 255;
    f[2 * plane + i] = data[i * 4 + 2] / 255;
  }
  const t0 = performance.now();
  const out = await session.run({ pixel_values: new ort.Tensor('float32', f, [1, 3, size, size]) });
  const ms = Math.round(performance.now() - t0);
  const spec = out.image_embeds || out[Object.keys(out)[0]];
  const emb = spec.data;
  let norm = 0;
  for (let i = 0; i < emb.length; i++) norm += emb[i] * emb[i];
  norm = Math.sqrt(norm) || 1;
  const dim = Math.min(emb.length, Number(tags.dim) || emb.length);
  const sims = tags.tags.map((t) => {
    let sum = 0;
    const vec = t.emb || [];
    for (let i = 0; i < dim; i++) sum += (emb[i] / norm) * vec[i];
    return { zh: String(t.zh || ''), score: sum };
  });
  sims.sort((a, b) => b.score - a.score);
  const picked = sims.filter((x) => x.zh);
  const strong = picked.filter((x) => x.score >= 0.16).slice(0, Math.max(1, topN));
  return { tags: strong.length >= 3 ? strong : picked.slice(0, Math.max(1, topN)), ms };
}

window.__offlineAITag = (src, n) => offlineAITagImage(src, n);

/* ------------------------------ 本地姿态分析（离线，Human / MoveNet） ------------------------------ */

let localHumanPromise = null;
async function getLocalPoseHuman() {
  if (localHumanPromise) return localHumanPromise;
  localHumanPromise = (async () => {
    const mod = await import('/vendor/human/human.esm.js');
    const Human = mod.Human || mod.default;
    if (typeof Human !== 'function') throw new Error('本地姿态模型没有加载出来');
    const human = new Human({
      backend: 'cpu',
      modelBasePath: '/vendor/human/models/',
      body: { enabled: true, modelPath: 'movenet-lightning.json' },
      face: { enabled: false },
      hand: { enabled: false },
      gesture: { enabled: false },
      object: { enabled: false },
      segmentation: { enabled: false },
      iris: { enabled: false },
    });
    if (typeof human.load === 'function') await human.load();
    return human;
  })().catch((err) => {
    localHumanPromise = null;
    throw err;
  });
  return localHumanPromise;
}

function localPosePart(kp, name) {
  if (!kp) return null;
  const p = kp[name];
  if (!p) return null;
  const raw = p.positionRaw || p.position || null;
  if (!raw) return null;
  const xy = Array.isArray(raw) ? { x: Number(raw[0]), y: Number(raw[1]) } : { x: Number(raw.x), y: Number(raw.y) };
  if (!Number.isFinite(xy.x) || !Number.isFinite(xy.y)) return null;
  return { x: xy.x, y: xy.y, score: Number(p.score || 0) };
}

function buildLocalPoseCues(kp, imgW, imgH) {
  const P = (name, threshold = 0.22) => {
    const p = localPosePart(kp, name);
    return p && p.score >= threshold ? p : null;
  };
  const visible = ['nose', 'leftEye', 'rightEye', 'leftEar', 'rightEar', 'leftShoulder', 'rightShoulder', 'leftElbow', 'rightElbow', 'leftWrist', 'rightWrist', 'leftHip', 'rightHip', 'leftKnee', 'rightKnee', 'leftAnkle', 'rightAnkle']
    .map((n) => P(n))
    .filter(Boolean);
  if (visible.length < 4) throw new Error('没有识别到足够的人物姿态，换一张更清晰、人物更完整的照片试试');
  const mid = (a, b, ay, by) => {
    const pts = [];
    if (a) pts.push(a[ay]);
    if (b) pts.push(b[by]);
    return pts.length ? pts.reduce((s, v) => s + v, 0) / pts.length : null;
  };
  const ls = P('leftShoulder');
  const rs = P('rightShoulder');
  const lh = P('leftHip');
  const rh = P('rightHip');
  const lk = P('leftKnee');
  const rk = P('rightKnee');
  const la = P('leftAnkle');
  const ra = P('rightAnkle');
  const le = P('leftElbow');
  const re = P('rightElbow');
  const lw = P('leftWrist');
  const rw = P('rightWrist');
  const nose = P('nose');
  const lEye = P('leftEye');
  const rEye = P('rightEye');
  const lEar = P('leftEar');
  const rEar = P('rightEar');

  const shoulderMid = ls && rs ? { x: (ls.x + rs.x) / 2, y: (ls.y + rs.y) / 2 } : ls || rs;
  const hipMid = lh && rh ? { x: (lh.x + rh.x) / 2, y: (lh.y + rh.y) / 2 } : lh || rh;
  const kneeMid = lk && rk ? { x: (lk.x + rk.x) / 2, y: (lk.y + rk.y) / 2 } : lk || rk;
  const ankleMid = la && ra ? { x: (la.x + ra.x) / 2, y: (la.y + ra.y) / 2 } : la || ra;

  const all = visible;
  const xs = all.map((p) => p.x);
  const ys = all.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const boxW = Math.max(0.01, maxX - minX);
  const boxH = Math.max(0.01, maxY - minY);
  const centerX = (minX + maxX) / 2;

  // 景别
  let framing = '半身';
  const ankles = (la ? 1 : 0) + (ra ? 1 : 0);
  const knees = (lk ? 1 : 0) + (rk ? 1 : 0);
  const hips = (lh ? 1 : 0) + (rh ? 1 : 0);
  if (ankles >= 1) framing = '全身';
  else if (knees >= 1) framing = '七分身';
  else if (hips >= 1) framing = '半身';

  // 站/坐/蹲/躺/站姿判断
  let posture = '站姿';
  if (shoulderMid && hipMid) {
    const dx = hipMid.x - shoulderMid.x;
    const dy = hipMid.y - shoulderMid.y;
    if (Math.abs(dx) > Math.abs(dy) * 1.1 && boxW > boxH * 1.1) posture = '躺姿';
    else if (kneeMid && hipMid) {
      const kneeRise = hipMid.y - kneeMid.y; // 膝盖比髋高多少（归一化）
      const ankleDrop = ankleMid && kneeMid ? ankleMid.y - kneeMid.y : 0.2;
      if (hipMid.y > 0.62 && kneeRise > -0.06 && ankles < 2) posture = '坐姿/蹲姿';
      else if (kneeRise > 0.08 && hipMid.y > 0.55) posture = '蹲姿';
      else if (ankles === 0 && kneeRise > -0.02) posture = '坐姿';
      else posture = '站姿';
      if (posture === '坐姿/蹲姿') posture = ankles >= 1 ? '坐姿' : '蹲姿';
    }
  }
  // 身体线条
  let body = '';
  if (posture === '躺姿') body = '身体横向舒展，侧躺/平躺，头与肩自然放松';
  else if (posture === '坐姿' || posture === '蹲姿') body = `${posture === '坐姿' ? '坐' : '蹲'}低身体，重心落在臀部/脚掌，${Math.abs(shoulderMid && hipMid ? hipMid.x - shoulderMid.x : 0) > 0.06 ? '上身略微前倾' : '上身保持直立'}`;
  else body = '身体直立，重心落在双脚';
  if (ls && rs) {
    const shoulderTilt = Math.abs(ls.y - rs.y);
    if (shoulderTilt > 0.055) body += '，肩膀一高一低，身体有侧倾';
    else if (Math.abs(rs.x - ls.x) < 0.12) body += '，双肩正对镜头';
    else body += '，肩线自然展开';
  }
  if (shoulderMid && hipMid && Math.abs(hipMid.x - shoulderMid.x) > 0.07) body += `，胯部向画面${hipMid.x > shoulderMid.x ? '右' : '左'}侧偏移`;
  if (le && lw && lw.y < le.y - 0.04) body += '，手肘抬起';
  if (re && rw && rw.y < re.y - 0.04) body += '，另一侧手肘也抬起';

  // 手部 / 道具
  let hand = '';
  const wrists = [];
  if (lw) wrists.push({ side: '左手', p: lw, sideSign: -1 });
  if (rw) wrists.push({ side: '右手', p: rw, sideSign: 1 });
  if (!wrists.length) hand = '双手未完整入镜，可让手自然放在身侧';
  else {
    const raise = wrists.some((w) => shoulderMid && w.p.y < shoulderMid.y - 0.02);
    const nearFace = wrists.some((w) => nose && Math.hypot(w.p.x - nose.x, (w.p.y - nose.y) * (imgW / Math.max(1, imgH) || 0.75)) < 0.16);
    const bothClose = lw && rw && Math.hypot(lw.x - rw.x, lw.y - rw.y) < 0.12;
    if (nearFace) hand = '一只手抬到脸/头侧，手指可以轻触发丝、脸颊或帽檐';
    else if (raise) hand = '手抬过肩膀，手臂线条打开，可以顺势做撩发、扶帽或比心';
    else if (bothClose) hand = '双手靠近在身前，可以轻轻交叠、比心或拿着小道具';
    else if (wrists.every((w) => hipMid && Math.abs(w.p.y - hipMid.y) < 0.12)) hand = '双手放在腰胯附近，可以插兜、扶腰或自然搭在衣摆';
    else if (wrists.every((w) => shoulderMid && w.p.y > shoulderMid.y)) hand = '双手自然垂在身侧，手臂放松不耸肩';
    else hand = '双手自然摆放，可以拿一个小道具（花、书、相机）让手有地方放';
  }

  // 视线 / 表情
  let gaze = '';
  if (nose && shoulderMid) {
    const faceDx = nose.x - shoulderMid.x;
    if (Math.abs(faceDx) < 0.07 && (!lEar || !rEar || Math.abs((lEar.score || 0) - (rEar.score || 0)) < 0.25)) {
      gaze = '正面看向镜头，表情放松自然';
    } else if (faceDx > 0.05) {
      gaze = '脸转向画面右侧，像侧脸或回眸，眼神可以落在镜头方向';
    } else if (faceDx < -0.05) {
      gaze = '脸转向画面左侧，像侧脸或回眸，眼神可以落在镜头方向';
    } else {
      gaze = '头部略有转动，视线看向镜头或镜头旁边';
    }
    if (lEye && rEye && nose.y < Math.min(lEye.y, rEye.y) - 0.02) gaze = '下巴微抬，视线看镜头或斜上方，神情自信';
    if (!lEye || !rEye) gaze += '；眼睛不明显，可尝试低头或闭眼营造氛围';
  } else gaze = '视线看向镜头或侧前方，表情保持放松';

  // 机位 / 构图
  let camera = '';
  const portrait = imgW < imgH;
  const where = centerX < 0.43 ? '人物偏左，右侧留白' : centerX > 0.57 ? '人物偏右，左侧留白' : '人物居中';
  if (framing === '全身') camera = `平视全身${portrait ? '竖构图' : '横构图'}，${where}，头顶和脚底各留一点空间`;
  else if (framing === '七分身') camera = `平视或略低机位七分身，${where}，画面切在大腿/膝盖附近`;
  else if (framing === '半身') camera = `平视半身${portrait ? '竖构图' : '横构图'}，${where}，注意背景干净不抢人物`;
  else camera = `中近景或特写，${where}，可以让背景更虚一点突出人物`;
  if (minY > 0.28) camera += '；人物头顶留白偏多，可裁掉一点';
  if (maxY > 0.94) camera += '；脚部接近画框底边，注意别切脚';

  const clip = (s, n = 90) => String(s).replace(/\s+/g, ' ').trim().slice(0, n);
  return {
    framing,
    posture,
    poseTypeGuess: posture === '坐姿/蹲姿' ? '坐姿' : posture === '躺姿' ? '躺姿' : posture === '蹲姿' ? '蹲姿' : framing === '全身' ? '全身' : framing === '半身' ? '半身' : '站姿',
    cues: { body: clip(body), hand: clip(hand), gaze: clip(gaze), camera: clip(camera) },
    score: visible.reduce((s, p) => s + p.score, 0) / visible.length,
  };
}

async function localPoseAnalyze(pose) {
  const human = await getLocalPoseHuman();
  let img;
  try {
    img = await loadStudioImage(pose.url);
  } catch {
    throw new Error('图片加载失败，无法分析');
  }
  let result;
  try {
    result = await human.detect(img);
  } catch (err) {
    throw new Error('本地姿态分析失败：' + (err?.message || '模型运行出错'));
  }
  const bodies = (result && result.body) || [];
  let best = null;
  for (const b of bodies) {
    const kps = Array.isArray(b.keypoints) ? b.keypoints : [];
    const kp = {};
    for (const k of kps) if (k && k.part) kp[k.part] = k;
    const vis = kps.filter((k) => k && (k.score || 0) >= 0.25).length;
    if (vis < 4) continue;
    if (!best || vis > best.vis) best = { kp, vis };
  }
  if (!best) throw new Error('没有识别到人物，换一张人物更完整的照片试试');
  const analysis = buildLocalPoseCues(best.kp, img.naturalWidth || img.width, img.naturalHeight || img.height);
  return analysis;
}

async function viewerLocalPose() {
  const m = state.modal;
  if (!m || m.type !== 'pose') return;
  const pose = getPose(m.poseId);
  if (!pose) return;
  const btn = document.querySelector('#overlayRoot [data-action="viewer-local-pose"]');
  const old = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> 分析中…';
  }
  try {
    const res = await localPoseAnalyze(pose);
    let filled = 0;
    for (const f of CUE_FIELDS) {
      const el = $(`#viewerCue-${f.key}`);
      if (el && !String(el.value || '').trim() && res.cues[f.key]) {
        el.value = res.cues[f.key];
        filled += 1;
      }
    }
    const sel = $('#viewerPoseType');
    if (sel && sel.value === '其他' && res.poseTypeGuess) {
      const has = Array.from(sel.options).some((o) => o.value === res.poseTypeGuess || o.textContent === res.poseTypeGuess);
      if (has) sel.value = res.poseTypeGuess;
    }
    const msg = filled
      ? `本地姿态分析完成（${res.framing}·${res.posture}），已补全 ${filled} 项空白口令，请检查后保存`
      : `本地姿态分析完成（${res.framing}·${res.posture}）；口令已有内容，未覆盖手写`;
    toast(msg, 'ok');
  } catch (err) {
    toast(err?.message || '本地姿态分析失败', 'error');
  } finally {
    if (btn && document.body.contains(btn)) {
      btn.disabled = false;
      btn.innerHTML = old;
    }
  }
}

/* ------------------------------ 弹层：动作查看 ------------------------------ */

function viewerTagsInnerHTML(tags) {
  return `${(tags || [])
    .map((t) => `<span class="tag-pill">${esc(t)}<button type="button" data-action="viewer-remove-tag" data-tag="${esc(t)}" aria-label="移除标签 ${esc(t)}">${icon('x')}</button></span>`)
    .join('')}<input id="viewerTagInput" placeholder="输入标签后回车" maxlength="16" autocomplete="off">`;
}

function paintViewerTags(focus = true) {
  const m = state.modal;
  if (!m || m.type !== 'pose') return;
  const el = $('#viewerTagEditor');
  if (!el) return;
  el.innerHTML = viewerTagsInnerHTML(m.tags);
  const input = $('#viewerTagInput');
  if (input && focus) input.focus();
}

function paintViewerCollections() {
  const m = state.modal;
  if (!m || m.type !== 'pose') return;
  const pose = getPose(m.poseId);
  const el = $('#viewerCollections');
  if (!pose || !el) return;
  el.innerHTML = state.data.collections.length
    ? state.data.collections
        .map((c) => `<button type="button" class="chip${pose.collectionIds.includes(c.id) ? ' on' : ''}" data-action="viewer-toggle-collection" data-id="${c.id}">${pose.collectionIds.includes(c.id) ? icon('check') : ''}${esc(c.name)}</button>`)
        .join('')
    : '<span class="hint">还没有动作集，在下面新建一个吧。</span>';
}

function viewerNav(dir) {
  const m = state.modal;
  if (!m || m.type !== 'pose') return;
  const list = m.list || [];
  if (!list.length) return;
  const idx = list.indexOf(m.poseId);
  let next = idx;
  for (let i = 1; i <= list.length; i++) {
    const j = idx + dir * i;
    const n = ((j % list.length) + list.length) % list.length;
    if (getPose(list[n])) {
      next = n;
      break;
    }
  }
  if (next === idx) return;
  const id = list[next];
  const p = getPose(id);
  if (!p) return;
  state.modal = { ...m, poseId: id, tags: [...p.tags] };
  renderModal();
}

function openPoseViewer(id, list, backTo = null) {
  const p = getPose(id);
  if (!p) return;
  const ids = (list && list.length ? list : [id]).filter((x) => getPose(x));
  if (!ids.includes(id)) ids.unshift(id);
  state.modal = { type: 'pose', poseId: id, tags: [...p.tags], list: ids, backTo };
  renderModal();
}

function poseViewerHTML(m) {
  const p = getPose(m.poseId);
  if (!p) {
    return modalWrap(`<div class="modal-head"><div><p class="eyebrow">POSE</p><h2>动作不存在</h2></div><button type="button" class="icon-btn" data-action="close-modal">${icon('x')}</button></div><div class="modal-body"><p class="muted">这张动作可能已经被删除了。</p></div>`, 'md');
  }
  if (!Array.isArray(m.tags)) m.tags = [...p.tags];
  const list = m.list || [p.id];
  const idx = Math.max(0, list.indexOf(p.id));
  const total = list.length;
  const cats = categories();
  const types = poseTypes();
  const selectedCols = p.collectionIds || [];
  const cue = poseCue(p);
  const isWorkView = isWork(p);
  const searchQuery = [p.title, ...(p.tags || []).slice(0, 2)].filter(Boolean).join(' ');
  const douyinSearch = `https://www.douyin.com/search/${encodeURIComponent(searchQuery)}`;
  const xhsSearch = `https://www.xiaohongshu.com/search_result?keyword=${encodeURIComponent(searchQuery)}`;
  const backLabel = m.backTo ? (m.backTo.type === 'shoot' ? '返回拍摄' : '返回排单') : isWorkView ? '返回作品' : '返回动作库';
  const inner = `<div class="viewer" role="dialog" aria-modal="true">
    <div class="viewer-bar">
      <button type="button" class="viewer-btn" data-action="viewer-back">${icon('chevron-left')}<span>${backLabel}</span></button>
      <span class="viewer-count">${idx + 1} / ${total}</span>
      <div class="viewer-bar-right">
        <button type="button" class="viewer-btn icon" data-action="viewer-prev" aria-label="上一个动作">${icon('chevron-left')}</button>
        <button type="button" class="viewer-btn icon" data-action="viewer-next" aria-label="下一个动作">${icon('chevron-right')}</button>
        <button type="button" class="viewer-btn icon" data-action="close-modal" aria-label="关闭">${icon('x')}</button>
      </div>
    </div>
    <div class="viewer-body">
      <div class="viewer-photo">
        <img src="${esc(p.url)}" alt="${esc(p.title)}">
        <button type="button" class="viewer-fav${p.favorite ? ' on' : ''}" data-action="viewer-fav" aria-label="${p.favorite ? '取消收藏' : '收藏'}">${icon('heart', p.favorite ? 'fill' : '')}</button>
      </div>
      <aside class="viewer-info">
        <p class="eyebrow">${isWorkView ? `作品${p.sample ? ' · 示例' : ''}` : `${esc(p.category)} · ${esc(p.poseType)}${p.sample ? ' · 示例' : ''}`}</p>
        <input id="viewerTitle" class="viewer-title" value="${esc(p.title)}" placeholder="${isWorkView ? '给这张作品起个名字' : '给这个动作起个名字'}" maxlength="60" autocomplete="off">
        ${
          isWorkView
            ? workExifHTML(p) || '<p class="hint" style="margin-top:0">这张照片没有读到 EXIF 拍摄参数（原图可能已被压缩，或不是相机直出）。</p>'
            : `<div class="form-grid two">
          <label class="field"><span>分类</span><select id="viewerCategory">${cats.map((c) => `<option${p.category === c ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
          <label class="field"><span>姿态</span><select id="viewerPoseType">${types.map((t) => `<option${p.poseType === t ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
        </div>`
        }
        <label class="field"><span>角色 / CN</span><input id="viewerRoles" value="${esc((p.roles || []).join('、'))}" placeholder="${IS_MOBILE_APP ? '多个用顿号/斜杠分隔' : '如：胡桃、芙宁娜（多个用顿号/斜杠分隔；AI 可自动识别）'}" maxlength="160" list="roleSuggestions" autocomplete="off"><datalist id="roleSuggestions">${allRoleNames().map((r) => `<option value="${esc(r)}"></option>`).join('')}</datalist></label>
        <div class="field">
          <span class="field-label">标签</span>
          <div class="tag-editor" id="viewerTagEditor">${viewerTagsInnerHTML(m.tags)}</div>
          <p class="hint">${IS_MOBILE_APP ? '回车或逗号添加标签；离线 AI 识别会自动补充标签，不会覆盖已有标签。' : '回车或逗号添加标签；AI 识别会自动补充标签。'}</p>
        </div>
        <div class="field cue-field">
          <span class="field-label">动作口令 <em class="cue-sub">体态 · 手部道具 · 视线 · 机位</em></span>
          <div class="cue-editor">
            ${CUE_FIELDS.map((f) => `<label class="cue-row"><span>${f.label}</span><input id="viewerCue-${f.key}" data-cue="${f.key}" value="${esc(cue[f.key])}" placeholder="${esc(f.placeholder)}" maxlength="90" autocomplete="off"></label>`).join('')}
          </div>
          <p class="hint">${IS_MOBILE_APP ? '动作口令可手写，或用「本地姿态分析」补全空白口令。' : 'AI 识别只补全空白口令，不会覆盖你手写的内容。'}</p>
        </div>
        <label class="field"><span>备注</span><textarea id="viewerNote" rows="3" placeholder="${isWorkView ? '拍摄想法、后期思路、发布文案…' : '拍摄要点、适用场景、道具…'}">${esc(p.note)}</textarea></label>
        ${
          isWorkView
            ? ''
            : `<div class="field">
          <span class="field-label">加入动作集</span>
          <div class="chip-wrap" id="viewerCollections">${paintCollectionsStatic(p, selectedCols)}</div>
          <form class="inline-add" data-form="new-collection-inline">
            <input id="viewerNewCollection" placeholder="新建动作集，比如「古风常用」…" maxlength="40" autocomplete="off">
            <button type="submit" class="btn ghost sm">${icon('plus')}新建并加入</button>
          </form>
        </div>`
        }
        <div class="viewer-actions">
          <button type="button" class="btn ghost" data-action="viewer-local-pose" title="离线在本机分析人物姿态，只补全空白口令">${icon('aperture')}本地姿态分析</button>
          ${IS_MOBILE_APP ? `<button type="button" class="btn ghost" data-action="viewer-offline-ai" title="用内置轻量模型在本机识别标签与标题建议，不联网">${icon('sparkles')}离线 AI 识别</button>` : `<button type="button" class="btn ghost" data-action="viewer-ai"${!aiConfigured() ? ' title="先到设置里配置 AI 接口"' : ''}>${icon('sparkles')}AI 识别标签</button>`}
          <button type="button" class="btn primary" data-action="viewer-save">${icon('check')}保存修改</button>
        </div>
        ${IS_MOBILE_APP ? '<p class="hint viewer-ai-hint" id="viewerOfflineAIHint">点「离线 AI 识别」只补充标签和标题建议，不覆盖已有标签；动作口令可手写或用「本地姿态分析」补全。</p>' : aiConfigured() ? '' : '<p class="hint viewer-ai-hint">还没有配置 AI 接口，可以到「设置」里接入；现在也可以手动打标签。</p>'}
        <div class="viewer-search">
          <span class="field-label">找同款灵感</span>
          <div class="viewer-search-links">
            <button type="button" class="btn ghost sm" data-action="open-inspiration" data-platform="douyin" data-query="${esc(searchQuery)}">${icon('search')}抖音搜动作</button>
            <button type="button" class="btn xhs-btn sm" data-action="open-inspiration" data-platform="xhs" data-query="${esc(searchQuery)}">${icon('search')}小红书搜动作</button>
          </div>
        </div>
        <div class="viewer-danger">
          <button type="button" class="link-danger" data-action="viewer-delete">${icon('trash')}${isWorkView ? '删除这张作品' : '删除这个动作'}</button>
          <span class="hint">${isWorkView ? '原图、标签与这条作品记录会一起删除' : '原图、标签和关联会一起删除'}</span>
        </div>
      </aside>
    </div>
  </div>`;
  return `<div class="overlay viewer-overlay" data-action="backdrop-close">${inner}</div>`;
}

function paintCollectionsStatic(p, selectedCols) {
  return state.data.collections.length
    ? state.data.collections
        .map((c) => `<button type="button" class="chip${selectedCols.includes(c.id) ? ' on' : ''}" data-action="viewer-toggle-collection" data-id="${c.id}">${selectedCols.includes(c.id) ? icon('check') : ''}${esc(c.name)}</button>`)
        .join('')
    : '<span class="hint">还没有动作集，在下面新建一个吧。</span>';
}

/* ------------------------------ 弹层：上传 ------------------------------ */

function uploadProgressHTML() {
  const p = state.upload.progress;
  if (!p) return '';
  const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
  return `<div class="progress"><span style="width:${pct}%"></span></div>
    <p class="progress-text">${esc(p.stage || `已完成 ${p.done} / ${p.total}`)}</p>
    ${p.errors && p.errors.length ? `<p class="progress-errors">${esc(p.errors[p.errors.length - 1])}</p>` : ''}`;
}

function uploadModalHTML(m) {
  const up = state.upload;
  const isWork = up.kind === 'work';
  const ready = aiConfigured();
  const hasFiles = up.files.length > 0;
  const inner = `<div class="modal-head">
      <div><p class="eyebrow">${isWork ? 'ADD WORKS' : 'ADD POSES'}</p><h2>${isMakeup ? (isWork ? '添加妆造案例' : '添加妆面参考') : (isWork ? '上传个人作品' : '上传动作参考图')}</h2><p class="modal-sub">${isMakeup ? '可选择多张图片，并设置妆风和色系。' : isWork ? '原图保存在本机；自动读取 EXIF 拍摄参数，上传后可修改标题、标签与备注。' : '原图保存在本机；上传后可以逐个修改标题、分类与标签。'}</p></div>
      <button type="button" class="icon-btn" data-action="close-modal" aria-label="关闭" ${up.busy ? 'disabled' : ''}>${icon('x')}</button>
    </div>
    <div class="modal-body">
      <div class="upload-drop${hasFiles ? ' compact' : ''}" data-action="choose-upload-files" role="button" tabindex="0">
        ${
          hasFiles
            ? `${icon('plus')}<span>继续添加图片（也可以把图片拖到这里）</span>`
            : `<span class="upload-drop-icon">${icon('upload')}</span><strong>点击选择图片，或把图片拖到这里</strong><span class="hint">支持 JPG / PNG / WebP / GIF / AVIF，单张不超过 30MB，可一次选多张</span>`
        }
      </div>
      ${hasFiles ? `<div class="upload-previews">${up.files.map((f) => `<div class="upload-thumb"><img src="${esc(f.preview)}" alt="${esc(f.name)}"><button type="button" class="thumb-x" data-action="remove-upload-file" data-id="${f.id}" aria-label="移除 ${esc(f.name)}" ${up.busy ? 'disabled' : ''}>${icon('x')}</button></div>`).join('')}</div>` : ''}
      <div class="upload-fields">
        ${
          isWork && !isMakeup
            ? `<div class="form-grid"><label class="field"><span>统一标签</span><input id="uploadTags" value="${esc(up.tags)}" placeholder="用逗号分隔，可留空，例如：人像, 外景, 逆光" ${up.busy ? 'disabled' : ''} autocomplete="off"></label></div>
               <p class="hint">会自动读取相机、镜头、焦距、光圈、快门、ISO 与拍摄时间（取决于原图 EXIF）。</p>`
            : `<div class="form-grid three">
          <label class="field"><span>${isMakeup ? '妆风' : '统一分类'}</span><select id="uploadCategory" ${up.busy ? 'disabled' : ''}>${categories().map((c) => `<option${up.category === c ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
          <label class="field"><span>${isMakeup ? '色系' : '统一姿态'}</span><select id="uploadPoseType" ${up.busy ? 'disabled' : ''}>${poseTypes().map((t) => `<option${up.poseType === t ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
          <label class="field"><span>补充标签</span><input id="uploadTags" value="${esc(up.tags)}" placeholder="用逗号分隔，可留空" ${up.busy ? 'disabled' : ''} autocomplete="off"></label>
        </div>
        ${IS_MOBILE_APP || isMakeup ? '' : `<label class="check-row ai-check-row">
          <input type="checkbox" id="uploadAutoAI" ${up.autoAI ? 'checked' : ''} ${up.busy || !ready ? 'disabled' : ''}>
          <span>上传后自动用 AI 识别标题、标签和动作口令${ready ? '' : '（尚未配置 AI 接口）'}</span>
        </label>
        ${ready ? '' : '<p class="hint">想自动打标的话，先到「设置」里填好 AI 接口再上传；现在也可以手动打标签。</p>'}`}`
        }
        <div class="upload-progress" id="uploadProgress">${up.busy || up.progress ? uploadProgressHTML() : ''}</div>
      </div>
    </div>
    <div class="modal-foot">
      <button type="button" class="btn ghost" data-action="close-modal" ${up.busy ? 'disabled' : ''}>取消</button>
      <button type="button" class="btn primary" data-action="start-upload" ${up.busy || !hasFiles ? 'disabled' : ''}>${up.busy ? '上传中…' : `开始上传${hasFiles ? `（${up.files.length}）` : ''}`}</button>
    </div>`;
  return modalWrap(inner, 'lg');
}

function resetUploadState() {
  const up = state.upload;
  for (const f of up.files) {
    try {
      URL.revokeObjectURL(f.preview);
    } catch {
      /* ignore */
    }
  }
  up.files = [];
  up.busy = false;
  up.progress = null;
  up.tags = '';
  up.category = '其它';
  up.poseType = '其他';
  up.autoAI = false;
  up.kind = 'pose';
}

function openUploadModal(files = [], kind = 'pose') {
  resetUploadState();
  const up = state.upload;
  const f = state.poseUI;
  up.kind = kind === 'work' ? 'work' : 'pose';
  if (up.kind !== 'work') {
    up.category = f.category !== '全部' && categories().includes(f.category) ? f.category : '其它';
    up.poseType = f.poseType || '其他';
    up.autoAI = !isMakeup && aiConfigured() && !!settings().ai_enabled;
  }
  if (files && files.length) addUploadFiles(files);
  state.modal = { type: 'upload' };
  renderModal();
}

const ALLOWED_UPLOAD_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];
const ALLOWED_UPLOAD_EXT = /\.(jpe?g|png|webp|gif|avif)$/i;

function addUploadFiles(fileList) {
  const up = state.upload;
  let skipped = 0;
  for (const file of Array.from(fileList || [])) {
    const typeOk = ALLOWED_UPLOAD_MIME.includes(file.type) || (!file.type && ALLOWED_UPLOAD_EXT.test(file.name));
    if (!typeOk || file.size > 30 * 1024 * 1024) {
      skipped++;
      continue;
    }
    if (up.files.length >= 40 || up.files.some((x) => x.file.name === file.name && x.file.size === file.size)) {
      if (up.files.length >= 40) skipped++;
      continue;
    }
    up.files.push({ id: 'f' + Math.random().toString(36).slice(2, 10), file, name: file.name, preview: URL.createObjectURL(file) });
  }
  if (skipped) toast(`已跳过 ${skipped} 个不支持或超过 30MB 的文件`, 'error');
  return up.files.length;
}

function paintUploadProgress() {
  const p = state.upload.progress;
  const el = $('#uploadProgress');
  if (el && p) el.innerHTML = uploadProgressHTML();
  const closeBtn = $('#overlayRoot .modal-head [data-action="close-modal"]');
  if (closeBtn) closeBtn.disabled = state.upload.busy;
  const cancelBtn = $('#overlayRoot .modal-foot [data-action="close-modal"]');
  if (cancelBtn) cancelBtn.disabled = state.upload.busy;
  const startBtn = $('#overlayRoot [data-action="start-upload"]');
  if (startBtn) {
    startBtn.disabled = state.upload.busy || !state.upload.files.length;
    startBtn.textContent = state.upload.busy ? '上传中…' : `开始上传（${state.upload.files.length}）`;
  }
  const drop = $('#uploadDrop');
  if (drop) {
    const iconEl = drop.querySelector('svg');
    if (iconEl) iconEl.style.pointerEvents = 'none';
  }
}

function titleFromFilename(name, kind = 'pose') {
  let base = String(name || '').replace(/\.[^.]+$/, '').replace(/[_\-]+/g, ' ').trim();
  if (!base || /^(IMG|DSC|DCIM|PXL|DSCF|DSCN|PANO|微信图片|wx_camera|mmexport|Screenshot)[\s_]?\d*/i.test(base)) return kind === 'work' ? '未命名作品' : '未命名动作';
  if (base.length > 30) base = base.slice(0, 30);
  return base;
}

async function extractExif(file) {
  if (!window.exifr || typeof window.exifr.parse !== 'function') return {};
  try {
    const raw = await window.exifr.parse(file, {
      pick: ['Make', 'Model', 'LensModel', 'FocalLength', 'FocalLengthIn35mmFilm', 'FNumber', 'ExposureTime', 'ISO', 'ISOSpeedRatings', 'DateTimeOriginal', 'CreateDate', 'ExifImageWidth', 'ExifImageHeight', 'ImageWidth', 'ImageHeight', 'Flash', 'WhiteBalance'],
      translateValues: false,
      reviveValues: false,
    });
    if (!raw || typeof raw !== 'object') return {};
    const out = {};
    const put = (key, value) => {
      if (value === undefined || value === null) return;
      if (value instanceof Date) {
        out[key] = Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 19).replace('T', ' ');
      } else if (typeof value === 'number' && Number.isFinite(value)) {
        out[key] = Math.round(value * 1000) / 1000;
      } else if (typeof value === 'string') {
        out[key] = value.slice(0, 100);
      }
    };
    put('make', raw.Make);
    put('model', raw.Model);
    put('lens', raw.LensModel);
    put('focalLength', raw.FocalLength !== undefined ? raw.FocalLength : raw.FocalLengthIn35mmFilm);
    put('fNumber', raw.FNumber);
    put('exposureTime', raw.ExposureTime);
    put('iso', raw.ISO !== undefined ? raw.ISO : raw.ISOSpeedRatings);
    put('dateTime', raw.DateTimeOriginal !== undefined ? raw.DateTimeOriginal : raw.CreateDate);
    put('width', raw.ExifImageWidth !== undefined ? raw.ExifImageWidth : raw.ImageWidth);
    put('height', raw.ExifImageHeight !== undefined ? raw.ExifImageHeight : raw.ImageHeight);
    put('flash', raw.Flash);
    put('whiteBalance', raw.WhiteBalance);
    return out;
  } catch {
    return {};
  }
}

async function makeThumb(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = url;
    });
    const max = 900;
    const w0 = img.naturalWidth || img.width;
    const h0 = img.naturalHeight || img.height;
    if (!w0 || !h0) return null;
    const scale = Math.min(1, max / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * scale));
    const h = Math.max(1, Math.round(h0 * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#f3eee5';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function startUpload() {
  const up = state.upload;
  if (up.busy || !up.files.length || state.modal?.type !== 'upload') return;
  const isWork = up.kind === 'work';
  const useAI = !isMakeup && !isWork && up.autoAI && aiConfigured();
  const items = [...up.files];
  up.busy = true;
  up.progress = { done: 0, total: items.length, stage: `准备上传 ${items.length} 张图片…`, errors: [] };
  paintUploadProgress();
  let okCount = 0;
  let failCount = 0;
  let aiOk = 0;
  let aiFail = 0;
  const errors = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    up.progress.stage = `正在上传 ${i + 1} / ${items.length} · ${item.name}`;
    paintUploadProgress();
    try {
      const exif = isWork && !isMakeup ? await extractExif(item.file) : {};
      const q = new URLSearchParams({
        title: titleFromFilename(item.name, up.kind),
        category: up.category,
        poseType: up.poseType,
        tags: up.tags,
        kind: up.kind,
      });
      if (isWork && Object.keys(exif).length) q.set('exif', JSON.stringify(exif));
      const uploaded = await api(`/api/poses/upload?${q}`, {
        method: 'POST',
        body: item.file,
      });
      const pose = uploaded.pose;
      okCount++;
      try {
        const thumb = await makeThumb(item.file);
        if (thumb) {
          await api(`/api/poses/${pose.id}/thumb`, {
            method: 'POST',
            body: thumb,
          });
        }
      } catch {
        /* 缩略图失败不影响上传，前端会回退到原图 */
      }
      if (useAI) {
        up.progress.stage = `AI 识别中 ${i + 1} / ${items.length} · ${item.name}`;
        paintUploadProgress();
        try {
          await api(`/api/poses/${pose.id}/ai-tag`, { method: 'POST' });
          aiOk++;
        } catch (err) {
          aiFail++;
          errors.push(`${item.name}：${err.message}`);
        }
      }
    } catch (err) {
      failCount++;
      errors.push(`${item.name}：${err.message}`);
    }
    up.progress.done = i + 1;
    paintUploadProgress();
  }

  up.progress.stage = '整理完成';
  paintUploadProgress();
  up.busy = false;
  resetUploadState();
  state.modal = null;
  try {
    await refresh();
  } catch {
    /* ignore */
  }
  if (okCount > 0) {
    let msg = isWork ? `已上传 ${okCount} 张作品` : `已上传 ${okCount} 个动作`;
    if (useAI) msg += `，AI 识别成功 ${aiOk} 个${aiFail ? `、失败 ${aiFail} 个` : ''}`;
    toast(msg, 'ok');
  }
  if (failCount > 0) toast(`有 ${failCount} 张上传失败：${errors.find((e) => !e.includes('AI')) || errors[0] || '请重试'}`, 'error');
  else if (aiFail > 0) toast(`有 ${aiFail} 个动作的 AI 识别失败：${errors[0] || ''}`, 'error');
}

/* ------------------------------ 弹层：动作集管理 ------------------------------ */

function collectionsModalHTML() {
  const cols = state.data.collections;
  const inner = `<div class="modal-head">
      <div><p class="eyebrow">COLLECTIONS</p><h2>动作集</h2><p class="modal-sub">把常用动作归类，排单时更快找到。这里的整理不会删除动作本身。</p></div>
      <button type="button" class="icon-btn" data-action="close-modal" aria-label="关闭">${icon('x')}</button>
    </div>
    <div class="modal-body">
      ${
        cols.length
          ? `<div class="collection-manage">${cols
              .map(
                (c) => `<div class="collection-manage-row"><div><strong>${esc(c.name)}</strong><span>${c.poseIds.length} 个动作</span></div><div class="row-actions"><button type="button" class="icon-btn sm" data-action="rename-collection" data-id="${c.id}" aria-label="重命名 ${esc(c.name)}">${icon('edit')}</button><button type="button" class="icon-btn sm danger-hover" data-action="delete-collection" data-id="${c.id}" aria-label="删除 ${esc(c.name)}">${icon('trash')}</button></div></div>`,
              )
              .join('')}</div>`
          : '<p class="muted">还没有动作集。新建一个，比如「古风常用」「街拍松弛感」，然后把动作放进去。</p>'
      }
    </div>
    <div class="modal-foot">
      <form class="inline-add grow" data-form="new-collection">
        <input id="newCollectionName" placeholder="新建动作集名称…" maxlength="40" autocomplete="off" required>
        <button type="submit" class="btn primary" >${icon('plus')}新建</button>
      </form>
    </div>`;
  return modalWrap(inner, 'md');
}

/* ------------------------------ 弹层：套餐表单 ------------------------------ */

function packageFormHTML(m) {
  const p = m.id ? getPackage(m.id) : null;
  const inner = `<form data-form="package" data-id="${p ? p.id : ''}">
    <div class="modal-head">
      <div><p class="eyebrow">${p ? 'EDIT PACKAGE' : 'NEW PACKAGE'}</p><h2>${isMakeup ? (p ? '编辑项目' : '新增项目') : (p ? '编辑套餐' : '新增套餐')}</h2></div>
      <button type="button" class="icon-btn" data-action="close-modal" aria-label="关闭">${icon('x')}</button>
    </div>
    <div class="modal-body">
      <label class="field"><span>${isMakeup ? '项目名称' : '套餐名称'} <i>*</i></span><input id="pkgName" name="name" value="${esc(p?.name || '')}" required maxlength="60" placeholder="${isMakeup ? '如：COS 妆造' : '如：个人写真 · 轻写真'}" autocomplete="off"></label>
      <div class="form-grid two">
        <label class="field"><span>价格（元）</span><input name="price" type="number" min="0" step="0.01" inputmode="decimal" value="${p ? centsToInput(p.priceCents) : ''}" placeholder="0"></label>
        <label class="field"><span>${isMakeup ? '化妆时长（分钟）' : '拍摄时长（分钟）'}</span><input name="duration" type="number" min="5" step="5" inputmode="numeric" value="${p ? p.durationMin : 90}"></label>
      </div>
      <label class="field"><span>${isMakeup ? '服务内容' : '套餐说明'}</span><textarea name="description" rows="3" placeholder="${isMakeup ? '妆面、发型、是否含上门或跟妆…' : '包含的服装、精修张数、交付内容…'}">${esc(p?.description || '')}</textarea></label>
      <label class="check-row"><input type="checkbox" name="active" ${p ? (p.active ? 'checked' : '') : 'checked'}><span>${isMakeup ? '启用，可在约妆中选择' : '启用（排单时可以选择这个套餐）'}</span></label>
    </div>
    <div class="modal-foot">
      <button type="button" class="btn ghost" data-action="close-modal">取消</button>
      <button type="submit" class="btn primary">${p ? '保存修改' : (isMakeup ? '创建项目' : '创建套餐')}</button>
    </div>
  </form>`;
  return modalWrap(inner, 'sm');
}

/* ------------------------------ 弹层：帮助 ------------------------------ */

function mobileHelpModalHTML() {
  const inner = `<div class="modal-head">
      <div><p class="eyebrow">QUICK GUIDE</p><h2>三分钟上手</h2><p class="modal-sub">这是纯手机版：数据只保存在你的手机里，更新从云端获取；共享动作库/角色库后续上线。</p></div>
      <button type="button" class="icon-btn" data-action="close-modal" aria-label="关闭">${icon('x')}</button>
    </div>
    <div class="modal-body">
      <div class="help-steps">
        <div class="help-step"><span class="help-num">01</span><div><h3>数据只在本机</h3><p>排单、客户、套餐、收款、动作、个人作品、动作集和设置都保存在手机本地，不会自动上传到云端，也不需要连接电脑。卸载或换机前请先导出本机备份。</p></div></div>
        <div class="help-step"><span class="help-num">02</span><div><h3>排单与收款</h3><p>新增排单填客户、角色、日期、地点和套餐；可以切换正片/场照模式，记录定金与尾款。点开排单可推进状态、选择动作、查看交付复盘。</p></div></div>
        <div class="help-step"><span class="help-num">03</span><div><h3>动作、口令与现在拍</h3><p>动作库支持上传相册图片，按分类、姿态、标签、动作集筛选；打开动作填写「体态 / 手部道具 / 视线 / 机位」动作口令，没有网络时可以用「本地姿态分析」离线补全。点「现在拍」按口令拍摄。</p></div></div>
        <div class="help-step"><span class="help-num">04</span><div><h3>更新与备份</h3><p>打开 App 有更新时会弹窗提示，可选择「立即更新」或「暂不更新」；下载时显示进度。设置 → 本机备份可以导出/导入整包 zip（包含图片），换机或误删时用它恢复。</p></div></div>
        <div class="help-step"><span class="help-num">05</span><div><h3>共享动作库与角色库（后续）</h3><p>以后动作库和角色库会接入云端共享：大家上传的动作图、角色图可以互相看到。排单、客户、套餐、收款等基本数据仍然只保存在各自手机里，不会上传。</p></div></div>
      </div>
    </div>
    <div class="modal-foot">
      <button type="button" class="btn primary" data-action="close-modal">知道了</button>
    </div>`;
  return modalWrap(inner, 'lg');
}

const ONBOARDING_STEPS_MOBILE = [
  {
    icon: 'book',
    title: '排单、客户与收款，一处搞定',
    text: '新增排单时可以填写角色 / CN 和活动 / 漫展；支持一次粘贴多场约拍文案批量拆单，也可以直接说一句「语音排单」。客户档案会自动按单主汇总场次、金额与下一场约拍；取消的排单会进入回收站，随时可以恢复。',
  },
  {
    icon: 'image',
    title: '动作库 + 个人作品，随身携带',
    text: '动作库可以上传或从 ZIP / RAR / 7z 压缩包导入；没有网络时也可以点「本地姿态分析」离线生成动作口令。个人作品会自动读取相机 EXIF，支持多选收藏、回收站、样片拼图与接单海报。',
  },
  {
    icon: 'refresh',
    title: '数据只在你的手机里，更新走云端',
    text: '排单、客户、套餐、收款、动作、作品都保存在本机，不会自动上传到云端；打开 App 有更新时会弹窗提示，可自行选择更新或暂不更新。以后共享动作库/角色库会单独接入云端。',
  },
];

const ONBOARDING_STEPS = [
  {
    icon: 'book',
    title: '排单、客户与收款，一处搞定',
    text: '新增排单时可以填写角色 / CN 和活动 / 漫展；支持一次粘贴多场约拍文案批量拆单，也可以直接说一句「语音排单」。客户档案会自动按单主汇总场次、金额与下一场约拍；取消的排单会进入回收站，随时可以恢复。',
  },
  {
    icon: 'image',
    title: '动作库 + 个人作品，随身携带',
    text: '动作库可以上传或从 ZIP / RAR / 7z 压缩包导入。AI 识别会补全标题、标签、角色和四项动作口令；没有网络或 Key 时，也可以点「本地姿态分析」离线生成口令。个人作品会自动读取相机 EXIF，支持多选收藏、回收站、样片拼图与接单海报。',
  },
  {
    icon: 'refresh',
    title: '离线可用，能连上电脑就自动同步',
    text: '手机没有网络也能排单、看动作、写作品、做海报；只要和电脑连在同一个 Wi-Fi，改动会排好队自动同步到电脑。所有数据都存在你自己的设备里，设置里可以导出完整备份，新版本也可以从电脑端更新。',
  },
];

function onboardingHTML(m) {
  const steps = IS_MOBILE_APP ? ONBOARDING_STEPS_MOBILE : ONBOARDING_STEPS;
  const idx = Math.max(0, Math.min(steps.length - 1, Number(m.step) || 0));
  const s = steps[idx];
  const last = idx === steps.length - 1;
  const inner = `<div class="onboarding">
      <div class="ob-visual"><span class="ob-ico">${icon(s.icon)}</span><span class="ob-brand">${icon('aperture')} Gato · 摄影工作台</span></div>
      <div class="ob-body">
        <p class="eyebrow">QUICK TOUR · ${String(idx + 1).padStart(2, '0')} / ${String(steps.length).padStart(2, '0')}</p>
        <h2>${esc(s.title)}</h2>
        <p class="ob-text">${esc(s.text)}</p>
        <div class="ob-dots">${steps.map((_, i) => `<button type="button" class="ob-dot${i === idx ? ' on' : ''}" data-action="onboarding-goto" data-step="${i}" aria-label="第 ${i + 1} 页"></button>`).join('')}</div>
      </div>
    </div>
    <div class="modal-foot between">
      <button type="button" class="link-quiet" data-action="onboarding-skip">跳过导览</button>
      <div class="foot-actions">
        ${idx > 0 ? `<button type="button" class="btn ghost" data-action="onboarding-goto" data-step="${idx - 1}">上一步</button>` : ''}
        <button type="button" class="btn primary" data-action="${last ? 'onboarding-skip' : 'onboarding-next'}">${last ? `${icon('check')}开始使用` : `${icon('chevron-right')}下一步`}</button>
      </div>
    </div>`;
  return modalWrap(inner, 'md', 'onboarding-wrap');
}

function changelogHTML() {
  const items = [
    {
      v: 'v2.12.0',
      tag: '有单日历与多时段',
      notes: ['约妆可按日期查看当天总数和未开妆数。两个工作台的日期箭头跳到有单日，月历标出每天的单数。','摄影排单可添加同日多个时段和多个角色。各时段分别检查撞期，整单共用一套收款。'],
    },
    {
      v: 'v2.11.0',
      tag: '按日期查看排单',
      notes: ['摄影排单默认显示今天，可切换日期或按天查看全部排单。顶部显示所选类型的当日总单数和剩余待拍数。'],
    },
    {
      v: 'v2.10.3',
      tag: '拍后处理列表',
      notes: ['退回已定档后停留在拍后处理列表。点撤销可恢复已拍摄状态。'],
    },
    {
      v: 'v2.10.2',
      tag: '待拍摄列表',
      notes: ['在待拍摄列表标记已拍摄后，可继续处理下一单。已拍的排单可在拍后处理中查看。'],
    },
    {
      v: 'v2.10.1',
      tag: '拍摄进度与收入',
      notes: ['排单卡片逐级前进或退回，列表跟随当前排单。', '确认交付记收尾款，收入按每笔实际收款日期归月。'],
    },
    {
      v: 'v2.10.0',
      tag: '摄影排单',
      notes: ['按正片和场照切换，直接查看待拍摄、拍后处理和已交付排单。','卡片上可推进或退回拍摄状态，确认交付可记入剩余尾款，退回时可保留或撤销该笔收款。'],
    },
    {
      v: 'v2.9.1',
      tag: '约妆尾款',
      notes: ['妆娘板块统一使用「约妆」。新增约妆时自动计算待收尾款，编辑时按累计已收金额重算。'],
    },
    {
      v: 'v2.9.0',
      tag: '双工作台',
      notes: ['在 Gato 右侧切换摄影接单与妆娘接单，App 记住上次选择。', '两边分别管理预约、收款、客户、服务项目和图片。约妆可记录开妆、完妆时间和妆造要求，现场查看参考图。', '跨板块撞期时提醒。新版手机备份同时保存两个板块，旧备份只恢复摄影。'],
    },
    {
      v: 'v2.8.1',
      tag: '排单输入',
      notes: ['打开「新增排单」时可以先浏览表单，点输入框时才弹出键盘。'],
    },
    {
      v: 'v2.8.0',
      tag: 'macOS 风格 UI',
      notes: [
        '全新 macOS 风格界面：程序坞/手机流体底栏、桌面顶栏、侧边栏分组导航、卡片化工作台、品牌图标与明暗外观',
        '全局命令面板（桌面 Ctrl/⌘+K、手机顶部搜索）：可搜页面、排单、客户、角色、动作和快捷操作',
        '全局数据脱敏（默认开启）：自动隐藏客户姓名、联系方式、金额、地点、备注、地址/路径；顶部「已脱敏」/设置里的眼睛按钮可切换明文（只影响显示，不改数据）',
        '保留：纯手机单机版、离线 AI 标签、离线语音、云端更新弹窗与下载进度；去掉在线字体依赖，离线可用',
      ],
    },
    {
      v: 'v2.7.0',
      tag: '离线 AI 标签',
      notes: [
        '内置轻量离线 AI 模型（MobileCLIP-S0，约 22MB；运行库约 15MB），不联网、不上传图片、不需要电脑或 API Key',
        '动作/作品查看页新增「离线 AI 识别」：本机识别后自动补充标签，标题为空时给标题建议；不会覆盖已有标签和手写口令，确认后点保存生效',
        '只做标签与标题建议；角色识别、动作口令暂不生成（动作口令继续手动或本地姿态分析）；首次识别加载模型约 1–3 秒',
      ],
    },
    {
      v: 'v2.6.1',
      tag: '云端清单缓存修复',
      notes: [
        '更新清单请求加时间戳，避免云端清单被缓存导致错过新版本；修复上传同名更新包后的下载链接缓存问题',
        '纯手机单机版内容与 v2.6.0 相同：移除电脑同步、在线/离线/待同步显示和手机端 AI 走电脑入口；数据只在本机',
      ],
    },
    {
      v: 'v2.6.0',
      tag: '纯手机单机版',
      notes: [
        '手机版移除电脑同步入口：主页顶部不再显示在线/离线、待同步、电脑地址；设置里移除「电脑同步」；数据只保存在本机',
        '移除手机端「AI 自动打标签」的电脑接口入口（下一步接入离线 AI 标签模型）；手机端其他功能不变',
        '保留本机备份、云端更新（弹窗选择更新/暂不更新）和以后共享动作库/角色库的云端入口；本版本不连接任何电脑',
      ],
    },
    {
      v: 'v2.5.0',
      tag: '更新推送弹窗',
      notes: [
        '打开 App 时如果有新版本，会弹出更新提示：显示版本号、更新说明和更新包大小，可选择「立即更新」或「暂不更新」',
        '「暂不更新」本次打开期间不再重复弹窗，下次重新打开 App 会再次检查并提示；设置 → 应用更新 里仍可手动更新',
        '点「立即更新」：有新版 App 时下载并打开系统安装器；只有界面更新时下载并应用热更新；下载过程显示进度框',
      ],
    },
    {
      v: 'v2.4.0',
      tag: '更新下载进度界面',
      notes: [
        '界面热更新和 App 更新下载时显示下载进度框：标题、进度条、已下载 MB / 总大小 / 百分比',
        '热更新下载完成后显示「正在校验并应用新界面」；APK 下载完成后显示「正在打开系统安装器」',
        '下载框不会自动消失；下载出错会关闭并提示原因；不影响离线数据',
      ],
    },
    {
      v: 'v2.3.1',
      tag: '点标签不弹输入法',
      notes: [
        '随机动作页：点击搜索标签、清空、角色库的「搜动作」不再自动聚焦搜索框，不再主动弹出输入法',
        '只有点击搜索框本身才弹出输入法；语音/切换分类等也不会聚焦搜索框',
      ],
    },
    {
      v: 'v2.3.0',
      tag: '隐私保护与分享版',
      notes: [
        'APK 不再内置任何电脑 IP 或局域网地址：新安装默认电脑地址为空，不会自动连接或同步任何电脑；需要同步时由用户自己填写',
        '界面里的 IP 示例改为「电脑IP」，更新日志和个人 GitHub 账号文案已清理；更新仍从云端 GitHub Releases 获取（公开仓库只放安装包/界面包/更新清单，不含排单等数据）',
        '朋友安装这个 APK 后是干净的单机 App，可离线使用、可从云端更新；不会自动拉取你的数据',
      ],
    },
    {
      v: 'v2.2.2',
      tag: '应用更新只走云端',
      notes: [
        '应用更新页只显示云端更新（GitHub Releases）：去掉云端地址输入框、去掉「需要连电脑」的提示和电脑端来源显示',
        '电脑端更新仍保留为内置兜底，界面不再展示；电脑同步、AI、本机备份等其它功能不变',
      ],
    },
    {
      v: 'v2.2.1',
      tag: '内置云端更新地址',
      notes: [
        '内置 GitHub Releases 云端更新地址，安装后默认从云端检查更新，无需再手动填地址',
        '云端地址仍可在 设置 → 应用更新 修改；未配置或不可用时回退电脑端',
      ],
    },
    {
      v: 'v2.2.0',
      tag: '云端更新（GitHub Releases）',
      notes: [
        'App 更新支持云端地址：设置 → 应用更新 可填 GitHub Releases 的固定地址，优先云端、无需连电脑 Wi-Fi；没填云端地址时回退电脑端',
        '原生 fetchText 读取更新清单（绕过 WebView 跨域，跟随 GitHub 跳转）；界面热更新和 APK 下载都支持云端绝对地址',
        '新增云端发布：publish-update.mjs --github 用户名/仓库 生成 release-cloud 目录，upload-github-release.mjs 可用 GITHUB_TOKEN 一键上传',
      ],
    },
    {
      v: 'v2.1.27',
      tag: '随机动作入口',
      notes: [
        '手机底栏的「动作」按钮现在直接进入随机动作（原在线图源）；本地动作库从页面顶部的「动作库」标签进入',
        '「在线图源」改名为「随机动作」：页面标题、顶部标签、侧边栏、更多入口都改了，底部按钮仍叫「动作」',
      ],
    },
    {
      v: 'v2.1.26',
      tag: '在线图源新版',
      notes: [
        '在线图源按参考样式重排：搜索框（清空 + 麦克风）、拍照姿势/漫展场照/角色立绘三类切换、搜抖音/搜小红书大按钮',
        '搜索标签分 角色/作品/姿态/动作/道具/气质/构图/互动 分组，「换一批角色 / IP」轮换；点标签追加搜索词、再点取消',
        '角色标签优先用你的角色库/排单角色，再补通用角色；搜索框麦克风在 App 里复用离线语音，说一句直接填搜索词',
      ],
    },
    {
      v: 'v2.1.25',
      tag: '防复制修正',
      notes: [
        '修正：输入框聚焦时复制页面其他文字也会被拦下（只允许输入框内的选择复制）',
        '页面「复制」按钮的非安全上下文降级方案仍然可用（复制地址、QQ/微信等不受影响）',
      ],
    },
    {
      v: 'v2.1.24',
      tag: '禁止页面复制',
      notes: [
        '全站除输入框、文本域、可编辑区域外，禁止选择文字、复制、剪切、拖拽和长按菜单',
        '输入框内仍可正常选择、复制、粘贴；页面上的「复制」按钮（如复制地址、复制 QQ/微信）照常可用',
      ],
    },
    {
      v: 'v2.1.23',
      tag: '占用时段仍可选',
      notes: [
        '场照模糊时段里被占用的时段只做「变暗 + 划线」视觉提示，仍然可以点选；不再禁用',
        '选中被占用时段后会正常高亮并带入准确时间；底部提示改为「灰色划线表示已被占用（仍可选择）」',
      ],
    },
    {
      v: 'v2.1.22',
      tag: '场照占用时段标记',
      notes: [
        '场照模糊时段里，当天已被其他排单占用的时段会变暗 + 划掉，且不能点选',
        '按同一天、未取消、时间有重叠判断；已取消的排单不占时段；编辑当前排单时排除自己',
        '编辑时若准确时间正好对应某个场照时段，会自动高亮该时段',
      ],
    },
    {
      v: 'v2.1.21',
      tag: '场照时段',
      notes: [
        '场照模式的模糊时间改为 10:00–17:00 的 25 分钟时段（10:00–10:25、10:25–10:50 … 16:40–17:00，共 17 段）',
        '点选场照时段会同时带入模糊时间和准确开始/截止时间；手动改精准时间后时段自动取消',
        '场照的精准标签里去掉「预设时间」按钮；正片模式保持原来的上午/中午/下午/晚上/全天与预设时间',
      ],
    },
    {
      v: 'v2.1.20',
      tag: '正片 / 场照 两种排单模式',
      notes: [
        '新增排单右上角加「正片 | 场照」两个按钮，切换两种排单模式；保存时记录类型',
        '正片：拍摄地点 / 场景、状态｜套餐、全款｜定金、尾款｜更多；场照：活动 / 漫展 / 拍摄地点、状态｜全款（隐藏套餐）、定金｜尾款、更多',
        '排单列表、详情、复盘显示正片/场照标签，排单页可按全部/正片/场照筛选；旧排单默认正片；会记住上次选的类型',
      ],
    },
    {
      v: 'v2.1.19',
      tag: '客户/角色、活动/地点合并',
      notes: [
        '客户称呼与角色 / CN 合并为一行「客户 / 角色 / CN」，占满整行；用「/」分隔客户与角色（如：小满 / 胡桃、芙宁娜）',
        '活动 / 漫展 与 拍摄地点 合并为一行「活动 / 漫展 / 拍摄地点」，占满整行；用「/」分隔活动与地点（如：CP31 / 西湖边 · 柳浪闻莺）',
        '不写斜杠时整段分别作为客户称呼 / 拍摄地点保存；编辑旧排单会自动拼回一行，保存后仍分别写入原字段，角色/活动/地点列表和详情功能不受影响',
      ],
    },
    {
      v: 'v2.1.18',
      tag: '新增排单方案 A',
      notes: [
        '客户称呼 与 角色 / CN 并排；拍摄日期 与 拍摄时间并排，时间格用两行小字显示模糊时段 + 准确时间',
        '手机窄屏也强制保持两列：客户/角色、日期/时间、活动/地点、状态/套餐、全款/定金、尾款/更多',
        '「更多（备注、QQ / 微信）」移到尾款右边，点开后备注和 QQ/微信在下面整行显示；表单仍可上下滑动',
      ],
    },
    {
      v: 'v2.1.17',
      tag: '全款 / 定金 / 尾款自动算',
      notes: [
        '新增排单的「订单金额」改成可输入的「全款」：自己填全款和定金，尾款自动 = 全款 − 定金',
        '选套餐时自动把套餐价带入全款并按定金算尾款；编辑排单时同样可改全款，尾款会自动重算',
        '布局保持 套餐｜全款 一行、定金（左）｜尾款（自动，右）一行',
      ],
    },
    {
      v: 'v2.1.16',
      tag: '排单字段再合并',
      notes: [
        '活动 / 漫展 与 拍摄地点 并排；角色 / CN 与 状态 并排',
        '新增排单不再单独填写订单金额：只留 定金（左）｜尾款（右），订单金额自动 = 定金 + 尾款；选择套餐时按套餐价自动带出尾款',
        '编辑排单仍可修改订单金额（定金 / 尾款以只读显示，改总额会自动更新待收尾款）',
      ],
    },
    {
      v: 'v2.1.15',
      tag: '新增排单折叠精简',
      notes: [
        '新增排单把「备注」和「QQ / 微信」收进底部「更多（备注、QQ / 微信）」折叠区，默认收起；点一下展开',
        '编辑已有排单时，如果原本填过备注或 QQ/微信，折叠区会自动展开；收起来保存也不会丢内容',
      ],
    },
    {
      v: 'v2.1.14',
      tag: '定金尾款并排与表单滚动',
      notes: [
        '新增排单的「定金」「尾款」并排显示：定金在左、尾款在右；定金 + 尾款 = 订单金额，改任意两个会自动算第三个',
        '修复新增/编辑排单弹层无法上下滑动的问题：整张表单可滚动，底部按钮固定可见',
      ],
    },
    {
      v: 'v2.1.13',
      tag: '排单表单精简',
      notes: [
        '去掉手机号字段；微信改为「QQ / 微信」并移到表单最下面（备注之后）',
        '拍摄时间两个入口合并为一行，点开底部面板后用「模糊 / 精准」标签选择，模糊时间与准确时间仍分别保存',
        '排单列表、详情继续同时显示模糊时间与准确时间',
      ],
    },
    {
      v: 'v2.1.12',
      tag: '模糊时间与准确时间分开保存',
      notes: [
        '模糊时间与准确时间改为两个独立字段：点「模糊时间」选上午/中午/下午/晚上/全天，点「准确时间」选时:分滚轮，互不覆盖',
        '底部面板仍保留模糊 / 精确标签；「确认」会把两个字段分别保存；截止时间不选时准确时间默认 +90 分钟',
        '排单列表、详情、交付复盘和手机同步都会同时显示/保存模糊时间与准确时间',
      ],
    },
    {
      v: 'v2.1.11',
      tag: '整合安装包',
      notes: [
        '把最新界面（底部时间面板、模糊/精确时间等）与离线语音模型一起打进安装包',
        '不再内置电脑地址；需要和电脑同步时，请自行填写自己的电脑地址',
        '已安装旧版时覆盖安装会保留数据；旧的电脑地址需要到「设置 → 电脑同步」里改成当前 IP',
      ],
    },
    {
      v: 'v2.1.10',
      tag: '时间选择底部面板',
      notes: [
        '拍摄时间改成一行入口，点开底部面板：「模糊 | 精确」两个标签',
        '模糊：上午 / 中午 / 下午 / 晚上 / 全天；精确：开始时间与截止时间（可不选）的 时:分 滚轮，支持预设时间',
        '点「确认」才会带入表单；截止时间不选时默认按开始时间 +90 分钟；修改精准时间后模糊选中自动取消',
      ],
    },
    {
      v: 'v2.1.9',
      tag: '精准时间上移',
      notes: [
        '排单表单把「精准时间」移到「模糊时间」上方，两个小模块紧挨在一起，打开时间区域先看到小时/分钟下拉框',
        '模糊时间保留在下方，点一下仍会带入精准时间',
      ],
    },
    {
      v: 'v2.1.8',
      tag: '精准时间支持任意分钟',
      notes: [
        '精准时间改为「小时 : 分钟」四个下拉框：开始小时 / 开始分钟 / 结束小时 / 结束分钟，小时 00–23、分钟 00–59 任意选',
        '模糊时间（上午 / 中午 / 下午 / 全天）保留，点一下仍会自动带入精准时间；手动改精准时间后模糊时段自动取消选中',
        '套餐自动计算结束时间仍支持任意分钟；状态仍在拍摄地点同一行',
      ],
    },
    {
      v: 'v2.1.7',
      tag: '模糊时间 / 精准时间双模块',
      notes: [
        '排单表单把时间拆成两个独立小模块：上方「模糊时间」选上午 / 中午 / 下午 / 全天，下方「精准时间」用开始 / 结束下拉框',
        '精准时间始终可见可改；点击模糊时段会带入精准时间，手动改精准时间后模糊时段自动取消；状态移到拍摄地点同一行',
      ],
    },
    {
      v: 'v2.1.6',
      tag: '离线语音与时间选择简化',
      notes: [
        '手机 App 内置离线中文语音模型（Vosk 小模型）：不需要联网、不需要 API，首次加载约几秒；离线模型不可用时自动退回系统语音',
        '排单时间选择简化：新增 上午 / 中午 / 下午 / 全天 模糊时段一键带入，开始/结束时间改为精简下拉框，不再弹出系统时钟',
      ],
    },
    {
      v: 'v2.1.5',
      tag: '排单与日历合并',
      notes: [
        '排单与日历融合成一个工作区：两个页面顶部都有「排单 | 日历」切换标签',
        '手机底栏合并为一个「排单」入口；进入日历时底栏仍高亮「排单」',
        '「作品」从手机底栏移入「更多」；底栏变为 工作台 / 排单 / 动作 / 更多',
      ],
    },
    {
      v: 'v2.1.4',
      tag: '底栏合并与清空按钮优化',
      notes: [
        '手机底栏的「动作 / 在线 / 角色」合并成一个「动作」入口，在线图源和角色库从页面顶部的标签切换进入；「作品」回到手机底栏',
        '在线图源的「清空」按钮改为浅底深字，在深色搜索区域中更醒目',
      ],
    },
    {
      v: 'v2.1.3',
      tag: '找动作三合一',
      notes: [
        '动作库、在线图源、角色库放进同一组：侧边栏 / 手机底栏相邻，并在三个页面顶部提供切换标签',
        '角色库点击角色名或「搜动作」会把角色加入在线搜索词',
        '在线搜索支持多个标签：灵感标签与角色可连续点选追加，可一键清空；搜索词实时显示为已选组合',
      ],
    },
    {
      v: 'v2.1.2',
      tag: '搜索直达修复与小红书配色',
      notes: [
        '修复 Android 11+ 包可见性导致的搜索直达失败：现在能识别并打开已安装的抖音 / 小红书',
        '抖音 / 小红书搜索会优先进入 App 内搜索；找不到搜索入口时打开 App 并复制搜索词',
        '小红书搜索按钮改为红底白字的小红书配色',
      ],
    },
    {
      v: 'v2.1.1',
      tag: '搜索直达与示例清理',
      notes: [
        '动作库不再内置示例动作；升级时已移除旧示例（你上传的动作不受影响）',
        '手机 App 的抖音 / 小红书搜索按钮优先直达已安装 App 的搜索页；失败时打开 App 并复制搜索词，再退回浏览器',
      ],
    },
    {
      v: 'v2.1.0',
      tag: '全功能增强',
      notes: [
        '排单：角色 / CN、活动 / 漫展、客户 / Coser 档案、活动筛选与角色搜索、批量拆单、语音排单、排单回收站、交付复盘',
        '动作与作品：个人作品库（EXIF）、作品多选与回收站、ZIP/RAR/7z 压缩包导入、样片拼图与接单海报工坊',
        'AI：多平台 OpenAI 兼容接口、角色识别、导演级四项动作口令；本地姿态分析可离线使用',
        '在线图源：抖音 / 小红书搜索、近期角色与灵感标签；浅色 / 深色主题与首次导览',
      ],
    },
    { v: 'v2.0.3', tag: '应用内更新', notes: ['支持界面热更新与 APK 内下载安装，自动检查更新；手机端离线本地备份。'] },
    { v: 'v2.0.0', tag: '手机离线版', notes: ['Gato 品牌发布；手机与电脑自动同步；套餐、动作库、排单与收款。'] },
  ];
  const inner = `<div class="modal-head">
      <div><p class="eyebrow">CHANGELOG</p><h2>更新日志</h2><p class="modal-sub">Gato 的版本变化；当前界面版本以「设置 → 应用更新」为准。</p></div>
      <button type="button" class="icon-btn" data-action="close-modal" aria-label="关闭">${icon('x')}</button>
    </div>
    <div class="modal-body">
      <div class="changelog-list">${items
        .map(
          (it) => `<div class="changelog-item"><div class="changelog-head"><strong>${esc(it.v)}</strong><em>${esc(it.tag)}</em></div><ul>${it.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>`,
        )
        .join('')}</div>
    </div>
    <div class="modal-foot"><button type="button" class="btn primary" data-action="close-modal">知道了</button></div>`;
  return modalWrap(inner, 'md');
}

function maybeShowOnboarding() {
  try {
    if (localStorage.getItem('gato-onboarding-v1') === '1') return;
  } catch {
    return;
  }
  if (state.modal) return;
  state.modal = { type: 'onboarding', step: 0 };
  renderModal();
}

function helpModalHTML() {
  if (IS_MOBILE_APP) return mobileHelpModalHTML();
  const inner = `<div class="modal-head">
      <div><p class="eyebrow">QUICK GUIDE</p><h2>三分钟上手</h2><p class="modal-sub">Gato就是你的排单本 + 动作参考库，电脑和手机共用同一份数据。</p></div>
      <button type="button" class="icon-btn" data-action="close-modal" aria-label="关闭">${icon('x')}</button>
    </div>
    <div class="modal-body">
      <div class="help-steps">
        <div class="help-step"><span class="help-num">01</span><div><h3>先把套餐定好</h3><p>在「套餐价目」里维护常用套餐和价格。排单时选套餐会自动带入金额与时长，之后也能手动改。</p></div></div>
        <div class="help-step"><span class="help-num">02</span><div><h3>排单与收款</h3><p>点「新增排单」，填客户、日期时间、地点与套餐。点开任意排单可以推进状态（待确认 → 已定档 → 已拍摄 → 修图中 → 已交付）、记录定金和尾款，还能看到待收金额。时间冲突会提示，但不会阻止保存。</p></div></div>
        <div class="help-step"><span class="help-num">03</span><div><h3>动作库与动作集</h3><p>在「动作库」上传参考图，按分类、姿态、标签筛选，点 ♥ 收藏；在动作详情里可以修改标题/标签、加入动作集。排单详情里的「选择动作」可以把动作关联给某一场拍摄。</p></div></div>
        <div class="help-step"><span class="help-num">04</span><div><h3>AI 自动打标签与动作口令</h3><p>到「设置 → AI 自动打标签」填入一个支持图片输入的 OpenAI 兼容接口（地址、模型、API Key），点「测试连接」通过后保存。上传动作时勾选自动识别，或点开某个动作单独识别，会自动生成标题、标签和「体态 / 手部道具 / 视线 / 机位」动作口令（只补全空白口令，不覆盖手写内容）。不配置 AI 也能正常使用，手动填写即可。</p></div></div>
        <div class="help-step"><span class="help-num">05</span><div><h3>手机怎么用</h3><p>手机和电脑连同一个 Wi-Fi。在「设置 → 手机访问」扫码，或输入显示给你的局域网地址。如果打不开，双击软件文件夹里的「允许手机访问.bat」放行防火墙，然后重新打开手机上的地址。</p></div></div>
        <div class="help-step"><span class="help-num">06</span><div><h3>数据与备份</h3><p>所有数据都在软件目录的 <code>data</code> 文件夹里，不上云。在「设置 → 数据备份」可以一键导出 zip；恢复方法见那里。关闭启动窗口服务就停了，数据不会丢。</p></div></div>
        <div class="help-step"><span class="help-num">07</span><div><h3>个人作品、工坊与压缩包</h3><p>在「个人作品」上传照片会自动读取 EXIF；也支持从 ZIP / RAR / 7z 导入。作品可以多选收藏、移入回收站，或在「样片工坊」套用拼图和接单海报模板，导出 PNG。动作库同样支持压缩包导入。</p></div></div>
        <div class="help-step"><span class="help-num">08</span><div><h3>语音、本地姿态与随机动作</h3><p>排单页的「语音排单」把语音变成约拍文字，再拆成多场排单；没有网络时可在动作/作品查看页点「本地姿态分析」，离线补全动作口令。想要更多灵感，去「随机动作」用抖音 / 小红书搜索角色和动作，可以在「更多 → 外观主题」切换深色模式，或重看首次导览。</p></div></div>
      </div>
    </div>
    <div class="modal-foot">
      <button type="button" class="btn primary" data-action="close-modal">知道了</button>
    </div>`;
  return modalWrap(inner, 'lg');
}

/* ------------------------------ 动作事件 ------------------------------ */

async function togglePoseFavorite(id, btnEl) {
  const pose = getPose(id);
  if (!pose) return;
  const next = !pose.favorite;
  try {
    await api(`/api/poses/${id}`, { method: 'PUT', body: { favorite: next } });
  } catch (err) {
    toast(err.message, 'error');
    return;
  }
  pose.favorite = next;
  if ((state.poseUI.favorite && !next && state.route === 'poses') || (state.workUI.favorite && !next && state.route === 'works')) {
    try {
      await refresh();
    } catch {
      /* ignore */
    }
    toast('已取消收藏');
    return;
  }
  if (btnEl) {
    btnEl.classList.toggle('on', next);
    btnEl.innerHTML = icon('heart', next ? 'fill' : '');
    btnEl.setAttribute('aria-label', next ? '取消收藏' : '收藏');
  }
  toast(next ? '已收藏' : '已取消收藏');
}

async function photoStatusOptions(order, status, total, paid) {
  if (isMakeup) return {};
  if (!IS_MOBILE_APP && !state.data.info?.photoWorkflow) {
    toast('请重启桌面服务以加载新版排单功能', 'error');
    return null;
  }
  const opts = { expectedStatus: order?.status ?? null };
  if (order?.status === status) return opts;
  if (status === 'delivered') {
    opts.collectCents = Math.max(0, total - paid);
    const ok = await confirmDialog({ title:'确认交付？', message: opts.collectCents
      ? `本次尾款 ¥${fmtMoney(opts.collectCents)} 将计入本月收入。请确认款项已到账。` : '此单没有待收尾款。',
      amountCents: opts.collectCents || null, confirmText: opts.collectCents ? '确认交付并记收' : '确认交付' });
    if (!ok) return null;
  } else if (order?.status === 'delivered') {
    const payment = order.payments.find(p => p.id === order.workflow?.receiptId);
    if (payment) {
      const result = await confirmDialog({ title:`退回到「${STATUS[status].label}」？`,
        message:'默认保留收入。勾选撤销后，将从这笔尾款原来的收款月份扣回。', amountCents: payment.amountCents, option:`撤销交付时记入的尾款 ¥${fmtMoney(payment.amountCents)}`, confirmText:'确认更改' });
      if (!result) return null;
      opts.removeReceiptId = result.checked ? payment.id : null;
    }
  }
  return opts;
}

async function changeOrderStatus(orderId, status) {
  const order = getOrderById(orderId);
  if (!order || order.status === status || state.confirmOpen) return;
  if (status === 'cancelled') {
    const ok = await confirmDialog({ title: isMakeup ? '取消这份约妆？' : '取消这场拍摄？', message: isMakeup ? '取消后仍可在约妆列表中找到并恢复。' : '取消后可在排单回收站找到并恢复。', confirmText: isMakeup ? '取消约妆' : '取消拍摄', cancelText: '再想想', danger: true });
    if (!ok) return;
  }
  const keepQueue =
    (state.orderUI.status === 'before' && order.status === 'confirmed' && status === 'shot') ||
    (state.orderUI.status === 'after' && order.status === 'shot' && status === 'confirmed');
  const followCard = !isMakeup && state.route === 'orders' && !state.modal && !keepQueue;
  const options = await photoStatusOptions(order, status, order.totalCents, order.paidCents);
  if (!options) return;
  try {
    await api(`/api/orders/${orderId}/status`, { method: 'PATCH', body: { status, ...options } });
  } catch (err) {
    toast(err.message, 'error');
    return;
  }
  if (state.modal?.type === 'order') state.modal.paymentOpen = false;
  if (isMakeup && state.modal?.type === 'shoot' && status === 'delivered') state.modal = { type: 'order', id: orderId, paymentOpen: false };
  const targetGroup = PHOTO_GROUPS.find(([, , stages]) => stages.includes(status));
  const follow = followCard && state.route === 'orders' && !state.modal && targetGroup;
  if (follow) state.orderUI.status = targetGroup[0];
  await refresh();
  if (follow && state.route === 'orders' && !state.modal) {
    const selector = `#orderResults .order-row[data-id="${orderId}"]`;
    if (!$(selector) && state.orderUI.q) {
      state.orderUI.q = '';
      render();
    }
    const row = $(selector);
    const button = row?.querySelector('.photo-card-actions .primary, .photo-card-actions .btn:only-child');
    button?.focus({ preventScroll:true });
    row?.scrollIntoView({ block:'nearest', inline:'nearest' });
  }
  const undo = !isMakeup && status !== 'cancelled' && !state.modal ? async () => {
    if (getOrderById(orderId)?.status === status) await changeOrderStatus(orderId, order.status);
  } : null;
  toast(status === 'cancelled' ? (isMakeup ? '约妆已取消' : '已取消这场拍摄') : `状态已改为「${STATUS[status].label}」`, 'ok', undo);
}

async function deleteOrder(orderId) {
  const o = getOrderById(orderId);
  if (!o) return;
  const ok = await confirmDialog({ title: isMakeup ? '删除这份约妆？' : '删除这条排单？', message: `「${o.clientName}」${fmtDateCN(o.date)} 的${isMakeup ? '约妆，以及它的收款记录和参考图关联' : '排单，以及它的收款记录和动作关联'}都会一并删除，无法恢复。`, confirmText: isMakeup ? '删除约妆' : '删除排单', danger: true });
  if (!ok) return;
  try {
    await api(`/api/orders/${orderId}`, { method: 'DELETE' });
  } catch (err) {
    toast(err.message, 'error');
    return;
  }
  state.modal = null;
  await refresh();
  toast(isMakeup ? '约妆已删除' : '排单已删除');
}

async function savePayment(form) {
  const orderId = Number(form.dataset.orderId);
  const fd = new FormData(form);
  const payload = {
    type: fd.get('type') || 'deposit',
    amountCents: toCents(fd.get('amount')),
    paidAt: fd.get('paidAt') || todayStr(),
    note: fd.get('note') || '',
  };
  if (payload.amountCents <= 0) {
    toast('收款金额需要大于 0', 'error');
    return;
  }
  await api(`/api/orders/${orderId}/payments`, { method: 'POST', body: payload });
  state.modal = { type: 'order', id: orderId, paymentOpen: false };
  await refresh();
  toast('收款已记录');
}

async function deletePayment(paymentId) {
  const m = state.modal;
  if (!m || m.type !== 'order') return;
  const ok = await confirmDialog({ title: '删除这笔收款记录？', message: '删除后「已收 / 待收」会重新计算，可以再重新记录。', confirmText: '删除收款', danger: true });
  if (!ok) return;
  try {
    await api(`/api/orders/${m.id}/payments/${paymentId}`, { method: 'DELETE' });
  } catch (err) {
    toast(err.message, 'error');
    return;
  }
  await refresh();
  toast('收款记录已删除');
}

function splitCombinedField(value, wholeToSecond = false) {
  const raw = String(value || '').trim();
  if (!raw) return ['', ''];
  const m = raw.match(/^([^/／|｜]*)[/／|｜]([\s\S]*)$/);
  if (!m) return wholeToSecond ? ['', raw] : [raw, ''];
  return [m[1].trim(), m[2].trim()];
}

async function saveOrderForm(form) {
  const id = form.dataset.id ? Number(form.dataset.id) : null;
  const fd = new FormData(form);
  const vals = Object.fromEntries(fd.entries());
  const existing = id ? getOrderById(id) : null;
  const packageId = vals.packageId ? Number(vals.packageId) : null;
  const pkg = packageId ? getPackage(packageId) : null;
  const rawClientRole = String(vals.clientRole || '').trim();
  const [clientNamePart, rolesPart] = splitCombinedField(rawClientRole, false);
  const clientNameValue = clientNamePart || rawClientRole;
  const rolesText = [clientNamePart ? rolesPart : '', ...new FormData(form).getAll('extraRole')].filter(Boolean).join('、');
  const rolesValue = splitRolesInput(rolesText, 9);
  if (rolesValue.length > 8) return toast('每单最多可填写 8 个角色', 'error');
  const orderType = vals.orderType === 'event' ? 'event' : 'portrait';
  let activityPart = '';
  let locationPart = '';
  if (orderType === 'event') {
    [activityPart, locationPart] = splitCombinedField(vals.activityLocation || '', true);
  } else {
    locationPart = String(vals.activityLocation || '').trim();
  }
  const payload = {
    clientName: clientNameValue,
    wechat: vals.wechat || '',
    date: vals.date || '',
    startTime: vals.startTime || '',
    endTime: vals.endTime || '',
    timeFuzzy: vals.timeFuzzy || '',
    orderType,
    location: locationPart,
    packageId: orderType === 'event' ? null : packageId,
    packageName: orderType === 'event' ? '' : pkg ? pkg.name : existing ? existing.packageName : '',
    status: vals.status || 'pending',
    totalCents: toCents(vals.total),
    notes: vals.notes || '',
    roles: rolesValue,
    activity: isMakeup ? String(vals.makeupStyle || '').trim() : activityPart,
  };
  if (!isMakeup) Object.assign(payload, normalizeSchedule(payload.startTime, payload.endTime, extraSlotValues()));
  if (!id) {
    const deposit = toCents(vals.deposit);
    if (deposit > 0) payload.depositCents = deposit;
  }
  const options = await photoStatusOptions(existing, payload.status, payload.totalCents, existing?.paidCents ?? payload.depositCents ?? 0);
  if (!options) return;
  Object.assign(payload, options);
  let res;
  try {
    res = await api(id ? `/api/orders/${id}` : '/api/orders', { method: id ? 'PUT' : 'POST', body: payload });
  } catch (err) {
    toast(err.message, 'error');
    return;
  }
  const saved = res.order;
  if (id) {
    state.modal = { type: 'order', id: saved.id, paymentOpen: false };
    await refresh();
    toast(isMakeup ? '约妆已更新' : '排单已更新');
  } else {
    state.modal = null;
    await refresh();
    toast(isMakeup ? '约妆已创建' : `已为「${maskName(saved.clientName)}」创建排单`);
  }
}

async function savePackageForm(form) {
  const id = form.dataset.id ? Number(form.dataset.id) : null;
  const fd = new FormData(form);
  const vals = Object.fromEntries(fd.entries());
  const payload = {
    name: vals.name || '',
    priceCents: toCents(vals.price),
    durationMin: Number(vals.duration) || 60,
    description: vals.description || '',
    active: fd.get('active') === 'on',
  };
  let res;
  try {
    res = await api(id ? `/api/packages/${id}` : '/api/packages', { method: id ? 'PUT' : 'POST', body: payload });
  } catch (err) {
    toast(err.message, 'error');
    return;
  }
  state.modal = null;
  await refresh();
  toast(id ? '套餐已更新' : `已新增套餐「${res.package.name}」`);
}

async function saveStudio(form) {
  const name = String(new FormData(form).get('studioName') || '').trim();
  if (!name) {
    toast('工作室名称不能为空', 'error');
    return;
  }
  await api('/api/settings', { method: 'PUT', body: { studio_name: name } });
  await refresh();
  toast('工作室名称已保存');
}

async function saveAISettings(form) {
  const fd = new FormData(form);
  const baseUrl = String(fd.get('aiBaseUrl') || '').trim();
  const model = String(fd.get('aiModel') || '').trim();
  const key = String(fd.get('aiKey') || '').trim();
  if ((baseUrl && !model) || (!baseUrl && model)) {
    toast('接口地址和模型名称需要一起填写', 'error');
    return;
  }
  const payload = {
    ai_base_url: baseUrl,
    ai_model: model,
    ai_enabled: fd.get('aiEnabled') === 'on',
  };
  if (key) payload.ai_api_key = key;
  try {
    await api('/api/settings', { method: 'PUT', body: payload });
  } catch (err) {
    toast(err.message, 'error');
    return;
  }
  await refresh();
  toast('AI 设置已保存');
}

function applyAIPreset(presetKey) {
  const preset = AI_PRESETS[presetKey];
  if (!preset) return;
  const base = $('#aiBaseUrl');
  const model = $('#aiModel');
  if (base) base.value = preset.baseUrl;
  if (model) model.value = preset.model;
  $$('.preset-chip').forEach((b) => b.classList.toggle('on', b.dataset.preset === presetKey));
  if (presetKey === 'custom') {
    if (base) base.focus();
  } else {
    toast(`已填入 ${preset.label} 的接口地址和模型，请补充 API Key`, 'info');
  }
}

async function runAITest() {
  const btn = document.querySelector('[data-action="ai-test"]');
  const out = $('#aiTestResult');
  if (!btn || !out) return;
  const baseUrl = String($('#aiBaseUrl')?.value || '').trim();
  const model = String($('#aiModel')?.value || '').trim();
  const key = String($('#aiKey')?.value || '').trim();
  out.className = 'test-result';
  out.textContent = '';
  if (!baseUrl || !model) {
    out.classList.add('error');
    out.textContent = '请先填写接口地址和模型名称';
    return;
  }
  const old = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> 测试中…';
  try {
    const res = await api('/api/ai/test', { method: 'POST', body: { baseUrl, model, apiKey: key || undefined } });
    out.classList.add('ok');
    out.textContent = `连接成功：${res.message || '接口可用'}`;
  } catch (err) {
    out.classList.add('error');
    out.textContent = err.message;
  } finally {
    btn.disabled = false;
    btn.innerHTML = old;
  }
}

async function clearAIKey() {
  const ok = await confirmDialog({ title: '清除已保存的 API Key？', message: '清除后需要重新填写 Key 才能使用 AI 自动打标签。', confirmText: '清除 Key', danger: true });
  if (!ok) return;
  try {
    await api('/api/settings', { method: 'PUT', body: { clear_ai_key: true } });
  } catch (err) {
    toast(err.message, 'error');
    return;
  }
  await refresh();
  toast('已清除保存的 Key');
}

async function saveViewer() {
  const m = state.modal;
  if (!m || m.type !== 'pose') return;
  const title = String($('#viewerTitle')?.value || '').trim() || '未命名动作';
  const curPose = getPose(m.poseId);
  const category = $('#viewerCategory')?.value || curPose?.category || '其它';
  const poseType = $('#viewerPoseType')?.value || curPose?.poseType || '其他';
  const note = String($('#viewerNote')?.value || '');
  const cue = { ...EMPTY_CUE };
  $$('#overlayRoot [data-cue]').forEach((el) => {
    const key = el.dataset.cue;
    if (key in cue) cue[key] = String(el.value || '').trim().slice(0, 90);
  });
  const pending = String($('#viewerTagInput')?.value || '').trim();
  if (pending) {
    const tag = pending.replace(/^#+/, '').trim();
    if (tag && !m.tags.includes(tag)) m.tags.push(tag);
  }
  const tags = isMakeup ? String($('#makeupTags')?.value || '').split(/[，,、；;\n]+/).map(v => v.trim()).filter(Boolean) : [...m.tags];
  const roles = splitRolesInput($('#viewerRoles')?.value || '');
  try {
    await api(`/api/poses/${m.poseId}`, { method: 'PUT', body: { title, category, poseType, note, tags, cue, roles } });
  } catch (err) {
    toast(err.message, 'error');
    return;
  }
  m.tags = tags;
  await refresh();
  toast(isMakeup ? '妆图已保存' : '动作已保存');
}

async function viewerOfflineAI() {
  const m = state.modal;
  if (!m || m.type !== 'pose') return;
  if (state.viewerBusy) return;
  const pose = getPose(m.poseId);
  if (!pose) return;
  state.viewerBusy = true;
  const btn = document.querySelector('[data-action="viewer-offline-ai"]');
  let old = '';
  if (btn) {
    old = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> 识别中…';
  }
  try {
    toast('正在加载离线 AI 模型（首次约 1–3 秒）…', 'info');
    const res = await offlineAITagImage(pose.url, 6);
    const picked = [...new Set(res.tags.map((t) => t.zh).filter(Boolean))];
    if (!picked.length) throw new Error('没有识别出合适的标签，可以手动填写');
    m.tags = [...new Set([...(m.tags || []), ...picked])];
    renderModal();
    const titleEl = $('#viewerTitle');
    if (titleEl && !String(titleEl.value || '').trim()) {
      titleEl.value = picked.slice(0, 3).join(' · ').slice(0, 60);
    }
    const hint = $('#viewerOfflineAIHint');
    if (hint) hint.textContent = `离线 AI 建议标签：${picked.join('、')}；确认后点「保存修改」。`;
    toast(`离线 AI 已填入标签建议（${res.ms}ms），确认后保存`, 'ok');
  } catch (err) {
    toast(err.message || '离线 AI 识别失败', 'error');
    if (btn && document.body.contains(btn)) {
      btn.disabled = false;
      btn.innerHTML = old;
    }
  } finally {
    state.viewerBusy = false;
  }
}

async function viewerAI() {
  const m = state.modal;
  if (!m || m.type !== 'pose') return;
  if (!aiConfigured()) {
    toast('还没有配置 AI 接口，请先到「设置」里填写', 'error');
    return;
  }
  if (state.viewerBusy) return;
  state.viewerBusy = true;
  const btn = document.querySelector('[data-action="viewer-ai"]');
  let old = '';
  if (btn) {
    old = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> 识别中…';
  }
  try {
    const res = await api(`/api/poses/${m.poseId}/ai-tag`, { method: 'POST' });
    m.tags = [...res.pose.tags];
    await refresh();
    toast('AI 已更新标题、标签、角色与动作口令');
  } catch (err) {
    toast(err.message, 'error');
    if (btn && document.body.contains(btn)) {
      btn.disabled = false;
      btn.innerHTML = old;
    }
  } finally {
    state.viewerBusy = false;
  }
}

async function viewerFav() {
  const m = state.modal;
  if (!m || m.type !== 'pose') return;
  const pose = getPose(m.poseId);
  if (!pose) return;
  const next = !pose.favorite;
  try {
    await api(`/api/poses/${pose.id}`, { method: 'PUT', body: { favorite: next } });
  } catch (err) {
    toast(err.message, 'error');
    return;
  }
  pose.favorite = next;
  const btn = document.querySelector('[data-action="viewer-fav"]');
  if (btn) {
    btn.classList.toggle('on', next);
    btn.innerHTML = icon('heart', next ? 'fill' : '');
    btn.setAttribute('aria-label', next ? '取消收藏' : '收藏');
  }
  toast(next ? '已收藏' : '已取消收藏');
}

async function viewerToggleCollection(cid) {
  const m = state.modal;
  if (!m || m.type !== 'pose') return;
  const pose = getPose(m.poseId);
  if (!pose) return;
  const id = Number(cid);
  const has = pose.collectionIds.includes(id);
  const ids = has ? pose.collectionIds.filter((x) => x !== id) : [...pose.collectionIds, id];
  try {
    await api(`/api/poses/${pose.id}/collections`, { method: 'PUT', body: { collectionIds: ids } });
  } catch (err) {
    toast(err.message, 'error');
    return;
  }
  pose.collectionIds = ids;
  for (const c of state.data.collections) {
    if (c.id === id) c.poseIds = has ? c.poseIds.filter((x) => x !== pose.id) : [...new Set([...c.poseIds, pose.id])];
  }
  paintViewerCollections();
}

async function viewerDelete() {
  const m = state.modal;
  if (!m || m.type !== 'pose') return;
  const pose = getPose(m.poseId);
  if (!pose) return;
  if (isWork(pose)) {
    const ok = await confirmDialog({ title: isMakeup ? '把这个妆造案例移入回收站？' : '把这张作品移入回收站？', message: `「${pose.title || '作品'}」会从${isMakeup ? '妆造案例' : '作品墙'}移出，原图和标签仍保留在回收站，之后可以恢复。`, confirmText: '移入回收站', danger: true });
    if (!ok) return;
    try {
      await api(`/api/poses/${pose.id}`, { method: 'PUT', body: { deleted: true } });
    } catch (err) {
      toast(err.message, 'error');
      return;
    }
    state.modal = null;
    await refresh();
    toast(isMakeup ? '已移入案例回收站' : '已移入作品回收站');
    return;
  }
  const ok = await confirmDialog({ title: isMakeup ? '删除这张妆面参考？' : '删除这个动作？', message: isMakeup ? '原图、标签和约妆中的关联会一起删除，无法恢复。' : `「${pose.title}」的原图、标签、动作集关联以及排单关联都会一起删除，无法恢复。`, confirmText: isMakeup ? '删除参考图' : '删除动作', danger: true });
  if (!ok) return;
  try {
    await api(`/api/poses/${pose.id}`, { method: 'DELETE' });
  } catch (err) {
    toast(err.message, 'error');
    return;
  }
  state.modal = null;
  await refresh();
  toast(isMakeup ? '参考图已删除' : '动作已删除');
}

async function createCollectionInline(form) {
  const m = state.modal;
  if (!m || m.type !== 'pose') return;
  const input = $('#viewerNewCollection');
  const name = String(input?.value || '').trim();
  if (!name) {
    toast('请填写动作集名称', 'error');
    return;
  }
  const pose = getPose(m.poseId);
  if (!pose) return;
  let created;
  try {
    created = (await api('/api/collections', { method: 'POST', body: { name } })).collection;
  } catch (err) {
    toast(err.message, 'error');
    return;
  }
  state.data.collections.push(created);
  if (state.data.collections.length === 1) state.data.collections.sort((a, b) => a.id - b.id);
  const ids = [...new Set([...pose.collectionIds, created.id])];
  try {
    await api(`/api/poses/${pose.id}/collections`, { method: 'PUT', body: { collectionIds: ids } });
  } catch (err) {
    toast(err.message, 'error');
    return;
  }
  pose.collectionIds = ids;
  created.poseIds = [pose.id];
  paintViewerCollections();
  if (input) input.value = '';
  toast(`已加入动作集「${created.name}」`);
}

async function createCollectionFromModal(form) {
  const input = $('#newCollectionName');
  const name = String(input?.value || '').trim();
  if (!name) return;
  try {
    await api('/api/collections', { method: 'POST', body: { name } });
  } catch (err) {
    toast(err.message, 'error');
    return;
  }
  await refresh();
  renderModal();
  toast(`已新建动作集「${name}」`);
}

async function renameCollection(id) {
  const col = state.data.collections.find((c) => c.id === id);
  if (!col) return;
  const name = typeof window.prompt === 'function' ? window.prompt('修改动作集名称', col.name) : null;
  if (name === null) return;
  const trimmed = name.trim();
  if (!trimmed || trimmed === col.name) return;
  try {
    await api(`/api/collections/${id}`, { method: 'PUT', body: { name: trimmed } });
  } catch (err) {
    toast(err.message, 'error');
    return;
  }
  await refresh();
  renderModal();
  toast('动作集已重命名');
}

async function deleteCollection(id) {
  const col = state.data.collections.find((c) => c.id === id);
  if (!col) return;
  const ok = await confirmDialog({ title: '删除这个动作集？', message: `「${col.name}」会被删除，里面的 ${col.poseIds.length} 个动作不会被删除。`, confirmText: '删除动作集', danger: true });
  if (!ok) return;
  try {
    await api(`/api/collections/${id}`, { method: 'DELETE' });
  } catch (err) {
    toast(err.message, 'error');
    return;
  }
  await refresh();
  renderModal();
  toast('动作集已删除');
}

async function deletePackage(id) {
  const pkg = getPackage(id);
  if (!pkg) return;
  const used = state.data.orders.filter((o) => o.packageId === id).length;
  const ok = await confirmDialog({
    title: '删除这个套餐？',
    message: used ? `有 ${used} 场排单正在使用「${pkg.name}」。删除后，这些排单仍会保留套餐名称和金额，只是不再关联到这个套餐。` : `「${pkg.name}」将被删除，已经创建的排单不受影响。`,
    confirmText: '删除套餐',
    danger: true,
  });
  if (!ok) return;
  try {
    await api(`/api/packages/${id}`, { method: 'DELETE' });
  } catch (err) {
    toast(err.message, 'error');
    return;
  }
  await refresh();
  toast('套餐已删除');
}

/* ------------------------------ 动作映射 ------------------------------ */

const ACTIONS = {
  nav: (el) => navigate(el.dataset.route),
  reload: () => location.reload(),
  'goto-settings': (el) => {
    const section = el.dataset.section || '';
    if (state.route === 'settings') {
      if (section) scrollToId(section);
    } else {
      state.pendingScroll = section;
      location.hash = '#/settings';
    }
  },
  'goto-pose-collection': (el) => {
    state.poseUI = { q: '', category: '全部', poseType: '', tag: '', favorite: false, collection: Number(el.dataset.id) };
    if (state.route === 'poses') {
      render();
    } else {
      location.hash = '#/poses';
    }
  },
  copy: (el) => copyText(el.dataset.value || ''),

  /* 排单 */
  'booking-calendar': () => {
    const day = bookingListDate();
    state.modal = { type:'bookingCalendar', month:(day === 'all' ? todayStr() : day).slice(0,7) };
    renderModal();
  },
  'booking-month': el => {
    const m = state.modal;
    if (m?.type !== 'bookingCalendar') return;
    const d = parseDate(m.month + '-01');
    d.setMonth(d.getMonth() + Number(el.dataset.step));
    m.month = ymd(d).slice(0,7);
    renderModal();
  },
  'booking-date': el => {
    const day = el.dataset.day;
    if (!['all','today'].includes(day) && !bookedDays().has(day)) return;
    state.orderUI.date = day === 'today' ? '' : day;
    if (state.modal?.type === 'bookingCalendar') state.modal = null;
    render();
  },
  'booking-add-role': () => {
    if ($$('[name=extraRole]').length >= 8) return toast('每单最多可填写 8 个角色', 'info');
    $('#bookingRoles').insertAdjacentHTML('beforeend', roleField());
    $('#bookingRoles .booking-extra-row:last-child input').focus();
  },
  'booking-add-slot': () => $('#extraSlots').insertAdjacentHTML('beforeend', slotField()),
  'booking-remove': el => { el.closest('.booking-extra-row')?.remove(); syncOrderConflict(); },
  'photo-list-type': el => {
    state.orderUI.type = el.dataset.type;
    localStorage.setItem('gato-photo-list-type', el.dataset.type);
    render();
  },
  'order-status': (el) => {
    state.orderUI.status = el.dataset.status || 'all';
    paintOrderResults();
  },
  'order-clear-filters': () => {
    state.orderUI = { status: 'all', q: '', activity: 'all', type: 'all' };
    render();
  },
  'client-orders': (el) => {
    const name = el.dataset.name || '';
    state.orderUI = { status: 'all', q: name, activity: 'all', type: 'all', date: 'all' };
    if (state.route === 'orders') {
      render();
    } else {
      navigate('orders');
    }
  },
  'switch-workspace': el => switchWorkspace(el.dataset.workspace),
  'makeup-inspect': el => {
    const id = Number(el.dataset.id);
    const orderId = Number(el.dataset.order);
    const back = orderId ? {type:'shoot', orderId, index:0} : null;
    openPoseViewer(id, back ? [id] : makeup.galleryItems().map(p => p.id), back);
  },
  'new-order': (el) => {
    const date = state.route === 'orders' && bookingListDate() !== 'all' ? bookingListDate() : '';
    openOrderForm(null, { date: el.dataset.date || date });
  },
  'toggle-theme': () => toggleTheme(),
  'set-theme': (el) => setTheme(el.dataset.theme === 'dark' ? 'dark' : 'light'),
  'toggle-privacy': () => togglePrivacy(),
  'open-command': () => openCommandPalette(),
  'cmd-run': (el) => runCommandItem(Number(el.dataset.index)),
  'open-onboarding': () => {
    state.modal = { type: 'onboarding', step: 0 };
    renderModal();
  },
  'onboarding-next': () => {
    const m = state.modal;
    if (!m || m.type !== 'onboarding') return;
    m.step = Math.min(ONBOARDING_STEPS.length - 1, (Number(m.step) || 0) + 1);
    renderModal();
  },
  'onboarding-goto': (el) => {
    const m = state.modal;
    if (!m || m.type !== 'onboarding') return;
    m.step = Math.max(0, Math.min(ONBOARDING_STEPS.length - 1, Number(el.dataset.step) || 0));
    renderModal();
  },
  'onboarding-skip': () => {
    onboardingDone();
    state.modal = null;
    renderModal();
  },
  'open-changelog': () => {
    state.modal = { type: 'changelog' };
    renderModal();
  },
  'open-overlay-collect': () => {
    state.modal = { type: 'overlayCollect', kind: 'work', items: [], busy: false, error: '', stage: '' };
    renderModal();
  },
  'overlay-start': () => {
    const m = state.modal;
    const n = window.GatoNative;
    if (!n || typeof n.startOverlay !== 'function') {
      toast('悬浮窗只在手机 App 里可用；电脑端请用「随机动作」搜索', 'info');
      return;
    }
    let res = { ok: true };
    try {
      res = JSON.parse(String(n.startOverlay() || ''));
    } catch {
      res = { ok: true };
    }
    if (res && res.ok === false) {
      if (m && m.type === 'overlayCollect') {
        m.error = res.error || '无法开启悬浮窗，请检查「显示在其他应用上层」权限';
        renderModal();
      } else toast(res.error || '无法开启悬浮窗', 'error');
      return;
    }
    toast('悬浮窗已开启；切到抖音 / 小红书时会一直显示，可在本页或通知里关闭', 'ok');
  },
  'overlay-stop': () => {
    try {
      if (window.GatoNative && typeof window.GatoNative.stopOverlay === 'function') window.GatoNative.stopOverlay();
    } catch {
      /* ignore */
    }
    toast('已关闭悬浮窗');
  },
  'overlay-scan': () => scanOverlayScreenshots(),
  'overlay-toggle': (el) => {
    const m = state.modal;
    if (!m || m.type !== 'overlayCollect' || m.busy) return;
    const i = Number(el.dataset.index);
    if (m.items && m.items[i]) {
      m.items[i].selected = m.items[i].selected === false;
      renderModal();
    }
  },
  'overlay-kind': (el) => {
    const m = state.modal;
    if (!m || m.type !== 'overlayCollect' || m.busy) return;
    m.kind = el.dataset.kind === 'pose' ? 'pose' : 'work';
    renderModal();
  },
  'overlay-import': () => importOverlayScreenshots(),
  'role-to-search': (el) => {
    const role = el.dataset.role || '';
    if (!role) return;
    addOnlineQueryTerm(role);
    navigate('online');
    toast(`已把「${role}」加入在线搜索词，可继续点标签组合`, 'ok');
  },
  'role-to-orders': (el) => {
    state.orderUI.date = 'all';
    state.orderUI.q = el.dataset.role || '';
    state.orderUI.status = 'all';
    state.orderUI.activity = 'all';
    state.orderUI.type = 'all';
    navigate('orders');
  },
  'role-to-poses': (el) => {
    state.poseUI.q = el.dataset.role || '';
    state.poseUI.category = '全部';
    state.poseUI.poseType = '';
    state.poseUI.tag = '';
    state.poseUI.collection = null;
    state.poseUI.favorite = false;
    navigate('poses');
  },
  'role-to-works': (el) => {
    state.workUI.q = el.dataset.role || '';
    state.workUI.favorite = false;
    navigate('works');
  },
  'order-trash-open': () => {
    state.modal = { type: 'orderTrash' };
    renderModal();
  },
  'order-trash-restore': async (el) => {
    const id = Number(el.dataset.id);
    try {
      await api(`/api/orders/${id}/status`, { method: 'PATCH', body: { status: 'pending' } });
    } catch (err) {
      toast(err.message, 'error');
      return;
    }
    await refresh();
    renderModal();
    toast('排单已恢复为「待确认」');
  },
  'order-trash-purge': async (el) => {
    const id = Number(el.dataset.id);
    const o = getOrderById(id);
    const ok = await confirmDialog({ title: '彻底删除这条排单？', message: `「${o?.clientName || '排单'}」的排单、收款记录和动作关联会被永久删除，无法恢复。`, confirmText: '彻底删除', danger: true });
    if (!ok) return;
    try {
      await api(`/api/orders/${id}`, { method: 'DELETE' });
    } catch (err) {
      toast(err.message, 'error');
      return;
    }
    await refresh();
    renderModal();
    toast('排单已彻底删除');
  },
  'order-trash-empty': async () => {
    const list = cancelledOrders();
    if (!list.length) return;
    const ok = await confirmDialog({ title: '清空排单回收站？', message: `回收站里的 ${list.length} 场已取消排单会被永久删除，收款记录和动作关联也会一起删除，无法恢复。`, confirmText: '清空回收站', danger: true });
    if (!ok) return;
    try {
      for (const o of list) await api(`/api/orders/${o.id}`, { method: 'DELETE' });
    } catch (err) {
      toast(err.message, 'error');
      return;
    }
    await refresh();
    renderModal();
    toast('排单回收站已清空');
  },
  'order-recap': (el) => {
    state.modal = { type: 'orderRecap', id: Number(el.dataset.id) };
    renderModal();
  },
  'recap-copy': async (el) => {
    const o = getOrderById(Number(el.dataset.id));
    if (!o) return;
    await copyText(orderRecapText(o));
  },
  'open-archive-import': (el) => {
    state.modal = { type: 'archiveImport', kind: el.dataset.kind === 'pose' ? 'pose' : 'work', file: null, busy: false, error: '', stage: '' };
    renderModal();
  },
  'archive-kind': (el) => {
    const m = state.modal;
    if (!m || m.type !== 'archiveImport' || m.busy) return;
    m.kind = el.dataset.kind === 'pose' ? 'pose' : 'work';
    renderModal();
  },
  'archive-pick': () => {
    const m = state.modal;
    if (!m || m.type !== 'archiveImport' || m.busy) return;
    const input = $('#archiveFileInput');
    if (input) input.click();
  },
  'archive-start': () => startArchiveImport(),
  'toggle-order-more': (el) => {
    const body = $('#orderMoreBody');
    if (!body) return;
    const open = body.hidden;
    body.hidden = !open;
    el.classList.toggle('open', open);
    el.setAttribute('aria-expanded', open ? 'true' : 'false');
  },
  'order-type': (el) => {
    const type = el.dataset.type === 'event' ? 'event' : 'portrait';
    applyOrderTypeUI(type);
    try {
      localStorage.setItem('gato-order-type', type);
    } catch {
      /* ignore */
    }
  },
  'open-time-sheet': (el) => openTimeSheet(el.dataset.tab || ''),
  'time-sheet-close': () => closeTimeSheet(),
  'time-sheet-tab': (el) => {
    timeSheetState.tab = el.dataset.tab === 'precise' ? 'precise' : 'fuzzy';
    renderTimeSheet();
  },
  'time-sheet-fuzzy': (el) => {
    const p = ORDER_TIME_PRESETS.find((x) => x.key === el.dataset.key);
    if (!p) return;
    timeSheetState.fuzzyKey = p.key;
    renderTimeSheet();
  },
  'time-sheet-slot': (el) => {
    const start = el.dataset.start || '';
    const end = el.dataset.end || '';
    if (!start || !end) return;
    const st = timeSheetState;
    const label = el.dataset.label;
    st.chosen = st.chosen.includes(label) ? st.chosen.filter(v => v !== label) : [...st.chosen, label];
    st.slotsChanged = true;
    st.fuzzySlot = st.chosen[0] || '';
    renderTimeSheet();
  },
  'time-sheet-fuzzy-clear': () => {
    timeSheetState.chosen = [];
    timeSheetState.slotsChanged = true;
    timeSheetState.fuzzyKey = '';
    timeSheetState.fuzzySlot = '';
    renderTimeSheet();
  },
  'time-sheet-preset': (el) => {
    const sp = parseHmTime(el.dataset.start || '09:00');
    const ep = parseHmTime(el.dataset.end || '12:00');
    Object.assign(timeSheetState, { startH: sp.h, startM: sp.m, endH: ep.h, endM: ep.m });
    renderTimeSheet();
  },
  'time-wheel-pick': (el) => {
    const field = el.dataset.wheel;
    const value = el.dataset.value ?? '';
    if (!field) return;
    timeSheetState[field] = value;
    if (timeSheetState.mode === 'event') timeSheetState.fuzzySlot = '';
    if (field === 'endH' && value === '') timeSheetState.endM = '';
    if (field === 'endH' && value && !timeSheetState.endM) timeSheetState.endM = '00';
    if (field === 'endM' && value && !timeSheetState.endH) timeSheetState.endH = timeSheetState.startH || '09';
    renderTimeSheet();
  },
  'time-sheet-confirm': () => applyTimeSheet(),
  'order-time-preset': (el) => {
    const start = el.dataset.start || '';
    const end = el.dataset.end || '';
    setPreciseTime('Start', start);
    setPreciseTime('End', end);
    updateOrderTimePresets();
    syncOrderConflict();
  },
  'open-voice': () => openVoiceModal(),
  'voice-toggle': async () => {
    const m = state.modal;
    if (!m || m.type !== 'voice') return;
    if (m.listening) {
      if (m.mode === 'offline') {
        await stopOfflineVoice(true);
      } else {
        stopVoiceInput();
        m.listening = false;
        renderModal();
      }
    } else await startVoiceInput();
  },
  'voice-to-batch': () => {
    const m = state.modal;
    if (!m || m.type !== 'voice') return;
    const text = String($('#voiceText')?.value ?? m.text ?? '').trim();
    if (!text) {
      m.error = '还没有识别到文字；可以点麦克风说一遍，或直接在下面输入。';
      renderModal();
      return;
    }
    stopVoiceInput();
    openBatchWithText(text, true);
  },
  'open-batch-import': () => {
    state.modal = { type: 'batchImport', text: '', drafts: [], busy: false, error: '' };
    renderModal();
    setTimeout(() => {
      const el = $('#batchText');
      if (el) el.focus();
    }, 60);
  },
  'batch-parse': () => {
    const m = state.modal;
    if (!m || m.type !== 'batchImport' || m.busy) return;
    const text = String($('#batchText')?.value ?? m.text ?? '');
    m.text = text;
    if (!text.trim()) {
      m.error = '请先粘贴需要拆单的文字';
      renderModal();
      return;
    }
    const drafts = localParseOrders(text, todayStr());
    m.drafts = drafts;
    m.error = drafts.length ? '' : '没有从文字里解析出排单；检查一下格式，或配置 AI 后试试「AI 智能拆单」。';
    renderModal();
    if (drafts.length) toast(`已解析 ${drafts.length} 场排单`, 'ok');
  },
  'batch-parse-ai': async () => {
    const m = state.modal;
    if (!m || m.type !== 'batchImport' || m.busy) return;
    const text = String($('#batchText')?.value ?? m.text ?? '');
    m.text = text;
    if (!text.trim()) {
      m.error = '请先粘贴需要拆单的文字';
      renderModal();
      return;
    }
    if (!aiConfigured()) {
      m.error = '还没有配置 AI 接口，请先到「设置 → AI 自动打标签」配置，或使用本地「解析排单」。';
      renderModal();
      return;
    }
    m.busy = true;
    m.error = '';
    renderModal();
    try {
      const res = await api('/api/ai/parse-orders', { method: 'POST', body: { text, today: todayStr() } });
      const drafts = Array.isArray(res?.drafts) ? res.drafts : [];
      m.drafts = drafts.map((d) => ({ ...d, selected: true }));
      if (!m.drafts.length) m.error = 'AI 没有从文字里拆出排单，可以补充日期/时间/客户称呼后再试，或改用本地解析。';
      else toast(`AI 已拆出 ${m.drafts.length} 场排单`, 'ok');
    } catch (err) {
      m.error = err.message || 'AI 拆单失败';
    } finally {
      m.busy = false;
      renderModal();
    }
  },
  'batch-toggle': (el) => {
    const m = state.modal;
    if (!m || m.type !== 'batchImport') return;
    const i = Number(el.dataset.index);
    if (m.drafts[i]) {
      m.drafts[i].selected = m.drafts[i].selected === false;
      renderModal();
    }
  },
  'batch-remove': (el) => {
    const m = state.modal;
    if (!m || m.type !== 'batchImport') return;
    const i = Number(el.dataset.index);
    if (i >= 0 && i < m.drafts.length) {
      m.drafts.splice(i, 1);
      renderModal();
    }
  },
  'batch-import': async () => {
    const m = state.modal;
    if (!m || m.type !== 'batchImport' || m.busy) return;
    const list = m.drafts.filter((d) => d.selected !== false);
    if (!list.length) return;
    m.busy = true;
    m.error = '';
    renderModal();
    let done = 0;
    let lastErr = '';
    for (const d of list) {
      try {
        const payload = {
          clientName: d.clientName,
          phone: '',
          wechat: '',
          date: d.date,
          startTime: d.startTime,
          endTime: d.endTime,
          location: d.location || '',
          packageId: null,
          packageName: '',
          status: 'pending',
          totalCents: Number(d.totalCents) || 0,
          notes: d.notes || '',
          roles: orderRoles(d),
          activity: d.activity || '',
        };
        if (Number(d.depositCents) > 0) payload.depositCents = Number(d.depositCents);
        await api('/api/orders', { method: 'POST', body: payload });
        done += 1;
        m.drafts = m.drafts.filter((x) => x !== d);
      } catch (err) {
        lastErr = err.message || '导入失败';
        break;
      }
    }
    m.busy = false;
    m.error = lastErr || '';
    if (done) await refresh();
    if (!m.drafts.length) {
      state.modal = null;
      renderModal();
      toast(`已导入 ${done} 场排单`, 'ok');
      if (lastErr) toast(lastErr, 'error');
    } else {
      renderModal();
      if (lastErr) toast(lastErr, 'error');
      else toast(`已导入 ${done} 场，还剩 ${m.drafts.filter((d) => d.selected !== false).length} 场`, 'info');
    }
  },
  'open-order': (el) => {
    state.modal = { type: 'order', id: Number(el.dataset.id), paymentOpen: false };
    renderModal();
  },
  'edit-order': (el) => openOrderForm(Number(el.dataset.id)),
  'delete-order': (el) => deleteOrder(Number(el.dataset.orderId || el.dataset.id)),
  'set-order-status': (el) => changeOrderStatus(Number(el.dataset.orderId || state.modal?.id), el.dataset.status),
  'cancel-order': (el) => changeOrderStatus(Number(el.dataset.orderId || state.modal?.id), 'cancelled'),
  'toggle-payment': () => {
    const m = state.modal;
    if (!m || m.type !== 'order') return;
    m.paymentOpen = !m.paymentOpen;
    renderModal();
  },
  'set-pay-type': (el) => {
    const type = el.dataset.type;
    const form = el.closest('form');
    const hidden = form?.querySelector('input[name="type"]');
    if (hidden) hidden.value = type;
    el.closest('.seg')?.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === el));
  },
  'delete-payment': (el) => deletePayment(Number(el.dataset.paymentId)),
  'open-day': (el) => {
    const date = el.dataset.date;
    if (!date) return;
    state.calendar.selectedDate = date;
    state.calendar.cursor = startOfMonth(parseDate(date));
    state.calendar.weekStart = startOfWeek(parseDate(date));
    state.modal = { type: 'day', date };
    renderModal();
  },
  'open-pose-picker': (el) => {
    const orderId = Number(el.dataset.orderId);
    const order = getOrderById(orderId);
    if (!order) return;
    state.modal = { type: 'posePicker', orderId, selected: new Set(order.poseIds), q: '' };
    renderModal();
    setTimeout(() => {
      const input = $('#pickerSearch');
      if (input) input.focus();
    }, 50);
  },
  'picker-toggle': (el) => {
    const m = state.modal;
    if (!m || m.type !== 'posePicker') return;
    const id = Number(el.dataset.id);
    if (m.selected.has(id)) m.selected.delete(id);
    else m.selected.add(id);
    el.classList.toggle('selected', m.selected.has(id));
    const check = el.querySelector('.pick-check');
    if (check) check.innerHTML = m.selected.has(id) ? icon('check') : '';
    paintPickerCount();
  },
  'picker-cancel': () => modalBack(),
  'save-pose-picker': async () => {
    const m = state.modal;
    if (!m || m.type !== 'posePicker') return;
    try {
      await api(`/api/orders/${m.orderId}/poses`, { method: 'PUT', body: { poseIds: [...m.selected] } });
    } catch (err) {
      toast(err.message, 'error');
      return;
    }
    state.modal = m.fromShoot
      ? { type: 'shoot', orderId: m.orderId, index: 0 }
      : { type: 'order', id: m.orderId, paymentOpen: false };
    await refresh();
    toast(isMakeup ? '妆面参考已更新' : '动作参考已更新');
  },
  'open-pose-ref': (el) => {
    const id = Number(el.dataset.id);
    const orderId = Number(el.dataset.orderId);
    openPoseViewer(id, [id], { type: 'order', id: orderId, paymentOpen: false });
  },

  /* 现在拍（现场拍摄模式） */
  'open-shoot': (el) => openShoot(el.dataset.id),
  'shoot-prev': () => shootNav(-1),
  'shoot-next': () => shootNav(1),
  'shoot-goto': (el) => shootGoto(el.dataset.index),
  'shoot-to-order': () => shootToOrder(),
  'shoot-pick': () => shootOpenPicker(),
  'open-pose-from-shoot': (el) => {
    const orderId = Number(el.dataset.orderId);
    const poseId = Number(el.dataset.poseId);
    const order = getOrderById(orderId);
    const list = order ? (order.poseIds || []).filter((id) => getPose(id)) : [poseId];
    openPoseViewer(poseId, list.length ? list : [poseId], { type: 'shoot', orderId, index: Number(el.dataset.index) || 0 });
  },

  /* 日历 */
  'cal-prev': () => {
    const cal = state.calendar;
    if (cal.mode === 'month') {
      cal.cursor = new Date(cal.cursor.getFullYear(), cal.cursor.getMonth() - 1, 1);
      cal.selectedDate = ymd(cal.cursor);
    } else {
      cal.weekStart = addDays(cal.weekStart, -7);
      cal.selectedDate = ymd(cal.weekStart);
    }
    render();
  },
  'cal-next': () => {
    const cal = state.calendar;
    if (cal.mode === 'month') {
      cal.cursor = new Date(cal.cursor.getFullYear(), cal.cursor.getMonth() + 1, 1);
      cal.selectedDate = ymd(cal.cursor);
    } else {
      cal.weekStart = addDays(cal.weekStart, 7);
      cal.selectedDate = ymd(cal.weekStart);
    }
    render();
  },
  'cal-today': () => {
    const now = new Date();
    state.calendar.cursor = startOfMonth(now);
    state.calendar.weekStart = startOfWeek(now);
    state.calendar.selectedDate = ymd(now);
    render();
  },
  'cal-mode': (el) => {
    const cal = state.calendar;
    const mode = el.dataset.mode;
    if (mode === cal.mode) return;
    const anchor = parseDate(cal.selectedDate || todayStr());
    if (mode === 'week') cal.weekStart = startOfWeek(anchor);
    else cal.cursor = startOfMonth(anchor);
    cal.mode = mode;
    render();
  },

  /* 动作库 */
  'open-pose': (el) => {
    const id = Number(el.dataset.id);
    let list;
    let backTo = null;
    if (el.dataset.from === 'inspo') {
      list = inspoPoses().map((p) => p.id);
    } else {
      list = filteredPoses().map((p) => p.id);
    }
    openPoseViewer(id, list, backTo);
  },
  'open-work': (el) => {
    const id = Number(el.dataset.id);
    const list = filteredWorks().map((p) => p.id);
    openPoseViewer(id, list, null);
  },
  'work-fav-filter': () => {
    state.workUI.favorite = !state.workUI.favorite;
    render();
  },
  'online-chip': (el) => {
    const q = String(el.dataset.q || '').trim();
    if (!q) return;
    const tokens = String(state.onlineUI.q || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    const idx = tokens.indexOf(q);
    if (idx >= 0) tokens.splice(idx, 1);
    else tokens.push(q);
    state.onlineUI.q = tokens.join(' ');
    paintOnlineQuery();
    const input = $('#onlineQuery');
    if (input) input.blur();
  },
  'online-mode': (el) => {
    if (onlineVoice.active || onlineVoice.loading) stopOnlineVoice();
    const prevMode = onlineMode();
    if (String(state.onlineUI.q || '').trim() === prevMode.label) state.onlineUI.q = '';
    state.onlineUI.mode = ONLINE_MODES.some((m) => m.key === el.dataset.mode) ? el.dataset.mode : 'pose';
    render();
  },
  'online-shuffle': () => {
    if (onlineVoice.active || onlineVoice.loading) stopOnlineVoice();
    state.onlineUI.charPage = (Number(state.onlineUI.charPage) || 0) + 1;
    render();
  },
  'online-voice': () => {
    const input = $('#onlineQuery');
    if (input) input.blur();
    startOnlineVoice();
  },
  'online-clear-query': () => {
    if (onlineVoice.active || onlineVoice.loading) stopOnlineVoice();
    state.onlineUI.q = '';
    paintOnlineQuery();
    const input = $('#onlineQuery');
    if (input) input.blur();
  },
  'online-go': (el) => {
    let q = String($('#onlineQuery')?.value ?? state.onlineUI.q ?? '').trim();
    if (!q) q = onlineMode().label;
    state.onlineUI.q = q;
    const input = $('#onlineQuery');
    if (input) input.value = q;
    if (onlineVoice.active || onlineVoice.loading) stopOnlineVoice();
    openInspiration(el.dataset.platform, q);
  },
  'open-inspiration': (el) => {
    let q = String(el.dataset.query || '').trim();
    if (!q) {
      const input = $('#onlineQuery');
      q = String(input ? input.value : state.onlineUI.q || '').trim();
    }
    openInspiration(el.dataset.platform, q);
  },
  'studio-template': (el) => {
    const id = el.dataset.id || 'row';
    const tpl = studioTemplate(id);
    const s = state.studio;
    s.template = tpl.id;
    if (s.selected.length > tpl.max) s.selected = s.selected.slice(0, tpl.max);
    render();
  },
  'studio-toggle-work': (el) => {
    const id = Number(el.dataset.id);
    const s = state.studio;
    const tpl = studioTemplate(s.template);
    const i = s.selected.indexOf(id);
    if (i >= 0) s.selected.splice(i, 1);
    else {
      if (s.selected.length >= tpl.max) {
        toast(`当前模板最多选 ${tpl.max} 张作品`, 'info');
        return;
      }
      s.selected.push(id);
    }
    render();
  },
  'studio-save': () => saveStudioImage(),
  'work-select-mode': () => {
    state.workUI.selecting = !state.workUI.selecting;
    state.workUI.selected = [];
    render();
  },
  'work-select': (el) => {
    if (!state.workUI.selecting) return;
    const id = Number(el.dataset.id);
    const arr = state.workUI.selected;
    const i = arr.indexOf(id);
    if (i >= 0) arr.splice(i, 1);
    else arr.push(id);
    paintWorkResults();
  },
  'work-select-all': () => {
    const list = filteredWorks();
    if (state.workUI.selected.length === list.length) state.workUI.selected = [];
    else state.workUI.selected = list.map((p) => p.id);
    paintWorkResults();
  },
  'work-batch-fav': async () => {
    const ids = [...state.workUI.selected];
    if (!ids.length) return;
    try {
      for (const id of ids) await api(`/api/poses/${id}`, { method: 'PUT', body: { favorite: true } });
    } catch (err) {
      toast(err.message, 'error');
      return;
    }
    state.workUI.selected = [];
    await refresh();
    toast(`已收藏 ${ids.length} 张作品`);
  },
  'work-batch-trash': async () => {
    const ids = [...state.workUI.selected];
    if (!ids.length) return;
    const ok = await confirmDialog({ title: '把选中的作品移入回收站？', message: `选中的 ${ids.length} 张作品会从${isMakeup ? '妆造案例' : '作品墙'}移出，仍可在回收站恢复。`, confirmText: '移入回收站', danger: true });
    if (!ok) return;
    try {
      for (const id of ids) await api(`/api/poses/${id}`, { method: 'PUT', body: { deleted: true } });
    } catch (err) {
      toast(err.message, 'error');
      return;
    }
    state.workUI.selected = [];
    await refresh();
    toast(`已移入回收站 ${ids.length} 张`);
  },
  'work-trash-open': () => {
    state.modal = { type: 'workTrash' };
    renderModal();
  },
  'work-restore': async (el) => {
    const id = Number(el.dataset.id);
    try {
      await api(`/api/poses/${id}`, { method: 'PUT', body: { deleted: false } });
    } catch (err) {
      toast(err.message, 'error');
      return;
    }
    await refresh();
    renderModal();
    toast(isMakeup ? '已恢复到妆造案例' : '已恢复到作品墙');
  },
  'work-purge': async (el) => {
    const id = Number(el.dataset.id);
    const p = getPose(id);
    const ok = await confirmDialog({ title: isMakeup ? '彻底删除这个妆造案例？' : '彻底删除这张作品？', message: `「${p?.title || '作品'}」的原图和标签会被永久删除，无法恢复。`, confirmText: '彻底删除', danger: true });
    if (!ok) return;
    try {
      await api(`/api/poses/${id}`, { method: 'DELETE' });
    } catch (err) {
      toast(err.message, 'error');
      return;
    }
    await refresh();
    renderModal();
    toast(isMakeup ? '案例已彻底删除' : '作品已彻底删除');
  },
  'work-empty-trash': async () => {
    const ids = workTrashLib().map((p) => p.id);
    if (!ids.length) return;
    const ok = await confirmDialog({ title: isMakeup ? '清空案例回收站？' : '清空作品回收站？', message: `回收站里的 ${ids.length} 张作品会被永久删除，无法恢复。`, confirmText: '清空回收站', danger: true });
    if (!ok) return;
    try {
      for (const id of ids) await api(`/api/poses/${id}`, { method: 'DELETE' });
    } catch (err) {
      toast(err.message, 'error');
      return;
    }
    await refresh();
    renderModal();
    toast('回收站已清空');
  },
  'toggle-pose-fav': (el) => togglePoseFavorite(Number(el.dataset.id), el),
  'set-pose-filter': (el) => {
    const { key, value } = el.dataset;
    const f = state.poseUI;
    if (key === 'category') {
      f.category = value || '全部';
    } else if (key === 'collection') {
      const id = value ? Number(value) : null;
      f.collection = id;
    } else if (key === 'tag') {
      f.tag = f.tag === value ? '' : value || '';
    } else if (key === 'favorite') {
      f.favorite = !f.favorite;
    } else if (key === 'poseType') {
      f.poseType = f.poseType === value ? '' : value || '';
    }
    paintPoseResults();
  },
  'pose-clear-filters': () => {
    state.poseUI = { q: '', category: '全部', poseType: '', tag: '', favorite: false, collection: null };
    render();
  },
  'open-upload': () => openUploadModal([], 'pose'),
  'open-work-upload': () => openUploadModal([], 'work'),
  'choose-upload-files': () => {
    if (state.upload.busy) return;
    const input = $('#poseFileInput');
    if (input) input.click();
  },
  'remove-upload-file': (el) => {
    const up = state.upload;
    if (up.busy) return;
    const idx = up.files.findIndex((f) => f.id === el.dataset.id);
    if (idx >= 0) {
      try {
        URL.revokeObjectURL(up.files[idx].preview);
      } catch {
        /* ignore */
      }
      up.files.splice(idx, 1);
    }
    renderModal();
  },
  'start-upload': () => startUpload(),
  'open-collections': () => {
    state.modal = { type: 'collections' };
    renderModal();
  },
  'rename-collection': (el) => renameCollection(Number(el.dataset.id)),
  'delete-collection': (el) => deleteCollection(Number(el.dataset.id)),
  'viewer-local-pose': () => viewerLocalPose(),
  'viewer-back': () => modalBack(),
  'viewer-prev': () => viewerNav(-1),
  'viewer-next': () => viewerNav(1),
  'viewer-fav': () => viewerFav(),
  'viewer-remove-tag': (el) => {
    const m = state.modal;
    if (!m || m.type !== 'pose') return;
    m.tags = m.tags.filter((t) => t !== el.dataset.tag);
    paintViewerTags(false);
  },
  'viewer-toggle-collection': (el) => viewerToggleCollection(el.dataset.id),
  'viewer-save': () => saveViewer(),
  'viewer-ai': () => viewerAI(),
  'viewer-offline-ai': () => viewerOfflineAI(),
  'viewer-delete': () => viewerDelete(),

  /* 套餐 */
  'new-package': () => {
    state.modal = { type: 'packageForm', id: null };
    renderModal();
    setTimeout(() => {
      const el = $('#pkgName');
      if (el) el.focus();
    }, 40);
  },
  'edit-package': (el) => {
    state.modal = { type: 'packageForm', id: Number(el.dataset.id) };
    renderModal();
  },
  'delete-package': (el) => deletePackage(Number(el.dataset.id)),

  /* 设置 */
  'ai-preset': (el) => applyAIPreset(el.dataset.preset),
  'ai-test': () => runAITest(),

  /* 手机 App：电脑同步 */
  'mobile-save-server': async () => {
    if (!IS_MOBILE_APP) return;
    const input = $('#syncServerInput');
    if (!input) return;
    let url;
    try {
      url = await window.SG_MOBILE.setServer(input.value);
    } catch (err) {
      toast(err.message || '电脑地址格式不正确', 'error');
      return;
    }
    input.value = url;
    if (!url) {
      toast('已清空电脑地址；手机仍可离线使用', 'info');
      paintMobileSyncUI();
      return;
    }
    toast('电脑地址已保存，开始同步…', 'info');
    await window.SG_MOBILE.syncNow();
    const st = window.SG_MOBILE.getStatus();
    paintMobileSyncUI();
    if (st.mode === 'offline') toast('暂时连不上这台电脑，请检查地址、Wi-Fi 或电脑是否已启动', 'error');
    else if (st.mode === 'online' && st.lastError) toast(st.lastError, 'error');
  },
  'mobile-sync-now': async () => {
    if (!IS_MOBILE_APP) return;
    const st = window.SG_MOBILE.getStatus();
    if (!st.serverUrl) {
      if (state.route !== 'settings') navigate('settings');
      else scrollToId('sync-section');
      toast('先在「设置 → 电脑同步」里填好电脑端地址', 'info');
      return;
    }
    await window.SG_MOBILE.syncNow();
    const now = window.SG_MOBILE.getStatus();
    paintMobileSyncUI();
    if (now.mode === 'offline') toast('暂时连不上电脑，改动会先保存在手机里', 'info');
    else if (now.mode === 'online' && !now.lastError) toast('已和电脑同步', 'ok');
    else if (now.lastError) toast(now.lastError, 'error');
  },
  'mobile-backup-export': async () => {
    if (!IS_MOBILE_APP) return;
    const btn = $('#mobileBackupExport');
    const old = btn ? btn.innerHTML : '';
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner"></span> 正在导出…';
    }
    try {
      const res = await window.SG_MOBILE.exportBackup();
      toast(`已导出本地备份：${res.orders} 场排单 · ${res.poses} 个动作 · ${res.images} 张图片 → ${res.saved}`, 'ok');
    } catch (err) {
      toast(err.message || '导出备份失败', 'error');
    } finally {
      if (btn && document.body.contains(btn)) {
        btn.disabled = false;
        btn.innerHTML = old;
      }
    }
  },
  'mobile-backup-import': () => {
    if (!IS_MOBILE_APP) return;
    const input = $('#mobileBackupInput');
    if (!input) return;
    input.value = '';
    input.click();
  },
  'mobile-check-update': async () => {
    if (!IS_MOBILE_APP) return;
    const btn = $('#mobileCheckUpdateBtn');
    const old = btn ? btn.innerHTML : '';
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner"></span> 检查中…';
    }
    try {
      await loadWebInfo(true);
      await checkForUpdates({ auto: false });
    } finally {
      if (btn && document.body.contains(btn)) {
        btn.disabled = false;
        btn.innerHTML = old;
      }
    }
  },
  'update-now': async () => {
    const m = state.modal;
    if (!m || m.type !== 'updatePrompt') return;
    const useApk = !!m.apk;
    closeModal();
    if (useApk) await installApkUpdate();
    else await applyWebUpdate({ auto: false });
  },
  'update-later': () => dismissUpdatePrompt(),
  'mobile-apply-web-update': () => applyWebUpdate({ auto: false }),
  'mobile-install-update': () => installApkUpdate(),
  'ai-clear-key': () => clearAIKey(),

  /* 其他 */
  'open-help': () => {
    state.modal = { type: 'help' };
    renderModal();
  },
  'close-modal': () => closeModal(),
  'backdrop-close': (el, e) => {
    if (e.target === el) modalBack();
  },
};

/* ------------------------------ 表单映射 ------------------------------ */

function saveCloudUpdateForm(form) {
  const fd = new FormData(form);
  let v = String(fd.get('cloudUpdateBase') || '').trim().replace(/\/+$/, '');
  if (v && !/^https?:\/\//i.test(v)) {
    toast('云端更新地址需要以 https:// 或 http:// 开头', 'error');
    return;
  }
  try {
    if (v) localStorage.setItem('gato-cloud-update-base', v);
    else localStorage.removeItem('gato-cloud-update-base');
  } catch {
    /* ignore */
  }
  state.update.web = null;
  state.update.apk = null;
  state.update.checkedAt = 0;
  state.update.error = '';
  state.update.manifest = null;
  toast(v ? '云端更新地址已保存' : '已恢复默认更新地址', 'ok');
  render();
}

const FORMS = {
  studio: saveStudio,
  'cloud-update': saveCloudUpdateForm,
  ai: saveAISettings,
  order: saveOrderForm,
  payment: savePayment,
  package: savePackageForm,
  'new-collection': createCollectionFromModal,
  'new-collection-inline': createCollectionInline,
};

/* ------------------------------ 事件绑定 ------------------------------ */

function bindEvents() {
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const action = el.dataset.action;
    const handler = ACTIONS[action];
    if (!handler) return;
    if (el.tagName === 'A' || (el.tagName === 'BUTTON' && el.type !== 'submit')) e.preventDefault();
    try {
      const result = handler(el, e);
      if (result && typeof result.catch === 'function') {
        result.catch((err) => {
          console.error(err);
          toast(err?.message || '操作失败，请重试', 'error');
        });
      }
    } catch (err) {
      console.error(err);
      toast(err?.message || '操作失败，请重试', 'error');
    }
  });

  document.addEventListener('submit', async (e) => {
    const form = e.target.closest('form[data-form]');
    if (!form) return;
    e.preventDefault();
    const handler = FORMS[form.dataset.form];
    if (!handler || form.dataset.submitting) return;
    form.dataset.submitting = '1';
    try {
      await handler(form);
    } catch (err) {
      console.error(err);
      toast(err?.message || '操作失败，请重试', 'error');
    } finally {
      delete form.dataset.submitting;
    }
  });

  document.addEventListener('input', (e) => {
    if (isMakeup && (e.target.id === 'orderTotal' || e.target.id === 'orderDeposit')) syncOrderPayFromTotal();
    if (isMakeup && e.target.matches('[data-library-filter]')) return makeup.filter(e.target);
    const id = e.target?.id;
    if (!id) return;
    if (id === 'orderSearch') {
      state.orderUI.q = e.target.value;
      paintOrderResults();
    } else if (id === 'batchText') {
      const m = state.modal;
      if (m && m.type === 'batchImport') m.text = e.target.value;
    } else if (id === 'clientSearch') {
      state.clientUI.q = e.target.value;
      const el = $('#clientList');
      if (el) el.innerHTML = clientListHTML();
    } else if (id === 'workSearch') {
      state.workUI.q = e.target.value;
      paintWorkResults();
    } else if (id === 'roleSearch') {
      state.roleUI.q = e.target.value;
      paintRoleResults();
    } else if (id === 'onlineQuery') {
      state.onlineUI.q = e.target.value;
      const tokens = new Set(
        String(state.onlineUI.q || '')
          .trim()
          .split(/\s+/)
          .filter(Boolean),
      );
      document.querySelectorAll('.online-chip[data-q]').forEach((chip) => {
        chip.classList.toggle('on', tokens.has(String(chip.dataset.q || '').trim()));
      });
    } else if (id === 'voiceText') {
      if (state.modal?.type === 'voice') state.modal.text = e.target.value;
    } else if (['studioTitle', 'studioSubtitle', 'studioPrice', 'studioContact', 'studioQr'].includes(id)) {
      const map = { studioTitle: 'title', studioSubtitle: 'subtitle', studioPrice: 'price', studioContact: 'contact', studioQr: 'qr' };
      state.studio[map[id]] = e.target.value;
      scheduleStudioPreview();
    } else if (id === 'poseSearch') {
      state.poseUI.q = e.target.value;
      paintPoseResults();
    } else if (id === 'pickerSearch') {
      const m = state.modal;
      if (!m || m.type !== 'posePicker') return;
      m.q = e.target.value;
      paintPickerGrid();
    } else if (id === 'uploadTags') {
      state.upload.tags = e.target.value;
    } else if (id === 'commandInput') {
      const m = state.modal;
      if (!m || m.type !== 'command') return;
      m.q = e.target.value;
      m.index = 0;
      paintCommandList();
    }
  });

  document.addEventListener('change', (e) => {
    if (e.target.closest('.booking-slot')) { syncOrderConflict(); return; }
    const id = e.target?.id;
    if (!id) return;
    if (id === 'bookingMonth' && state.modal?.type === 'bookingCalendar') {
      state.modal.month = e.target.value;
      renderModal();
    } else if (id === 'orderPackage') {
      const pkg = getPackage($('#orderPackage')?.value);
      if (pkg) {
        const total = $('#orderTotal');
        if (total) total.value = centsToInput(pkg.priceCents);
        const startVal = $('#orderStartTime')?.value;
        if (startVal) setPreciseTime('End', addMinutes(startVal, pkg.durationMin));
        updateOrderTimeDisplay();
      }
      syncOrderPayFromTotal();
      updateOrderTimePresets();
      syncOrderConflict();
    } else if (id === 'orderTotal') {
      syncOrderPayFromTotal();
      syncOrderConflict();
    } else if (id === 'orderDeposit') {
      syncOrderPayFromTotal();
    } else if (id === 'orderStartHour' || id === 'orderStartMinute') {
      const startVal = syncPreciseFromSelects('Start');
      const pkg = getPackage($('#orderPackage')?.value);
      const occ = $('#orderPackage')?.value;
      if (pkg && occ && startVal) setPreciseTime('End', addMinutes(startVal, pkg.durationMin));
      updateOrderTimePresets();
      syncOrderConflict();
    } else if (id === 'orderEndHour' || id === 'orderEndMinute') {
      syncPreciseFromSelects('End');
      updateOrderTimePresets();
      syncOrderConflict();
    } else if (id === 'orderDate' || id === 'orderStartTime' || id === 'orderEndTime') {
      updateOrderTimePresets();
      syncOrderConflict();
    } else if (id === 'orderActivityFilter') {
      state.orderUI.activity = e.target.value || 'all';
      paintOrderResults();

    } else if (id === 'poseTypeFilter') {
      state.poseUI.poseType = e.target.value;
      paintPoseResults();
    } else if (id === 'studioPackage') {
      const s = state.studio;
      s.packageId = e.target.value || '';
      if (s.packageId) {
        const pkg = getPackage(Number(s.packageId));
        if (pkg) {
          s.price = `¥${fmtMoney(pkg.priceCents)} 起`;
          s.subtitle = `${pkg.name}${pkg.description ? ' · ' + pkg.description : ' · 档期预约'}`;
        }
      }
      render();
    } else if (id === 'uploadCategory') {
      state.upload.category = e.target.value;
    } else if (id === 'uploadPoseType') {
      state.upload.poseType = e.target.value;
    } else if (id === 'uploadAutoAI') {
      state.upload.autoAI = e.target.checked;
    } else if (id === 'archiveFileInput') {
      const file = (e.target.files || [])[0];
      e.target.value = '';
      if (!file) return;
      const m = state.modal;
      if (m && m.type === 'archiveImport' && !m.busy) {
        m.file = file;
        m.error = '';
        m.stage = '';
        renderModal();
      }
    } else if (id === 'poseFileInput') {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      if (!files.length) return;
      if (state.modal?.type === 'upload') {
        addUploadFiles(files);
        renderModal();
      } else {
        openUploadModal(files, state.route === 'works' ? 'work' : 'pose');
      }
    } else if (id === 'mobileBackupInput') {
      const file = (e.target.files || [])[0];
      e.target.value = '';
      if (file) handleMobileBackupImport(file);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (state.confirmOpen) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (state.modal?.type === 'command') {
        state.modal = null;
        renderModal();
      } else if (!state.upload.busy) {
        openCommandPalette();
      }
      return;
    }
    const target = e.target;
    const tag = target?.tagName || '';
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable;
    if (state.modal?.type === 'command') {
      const m = state.modal;
      const len = (m.items || []).length;
      if (e.key === 'ArrowDown' && len) {
        e.preventDefault();
        m.index = (m.index + 1) % len;
        paintCommandList();
        return;
      }
      if (e.key === 'ArrowUp' && len) {
        e.preventDefault();
        m.index = (m.index - 1 + len) % len;
        paintCommandList();
        return;
      }
      if (e.key === 'Enter' && len) {
        e.preventDefault();
        runCommandItem(m.index || 0);
        return;
      }
    }
    if (e.key === 'Escape') {
      if (timeSheetState.open) {
        e.preventDefault();
        closeTimeSheet();
        return;
      }
      if (state.modal) {
        e.preventDefault();
        modalBack();
      }
      return;
    }
    if (state.modal?.type === 'upload' && e.key === 'Enter' && !typing) {
      e.preventDefault();
      return;
    }
    if (state.modal?.type === 'pose') {
      if (e.key === 'ArrowLeft' && !typing) {
        e.preventDefault();
        viewerNav(-1);
      } else if (e.key === 'ArrowRight' && !typing) {
        e.preventDefault();
        viewerNav(1);
      }
    }
    if (state.modal?.type === 'shoot' && !typing) {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        shootNav(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        shootNav(1);
      }
    }
    if (target?.id === 'viewerTagInput' && (e.key === 'Enter' || e.key === ',' || e.key === '，')) {
      e.preventDefault();
      const m = state.modal;
      if (!m || m.type !== 'pose') return;
      let tag = String(target.value || '').replace(/^#+/, '').trim();
      if (!tag) return;
      if (tag.length > 12) tag = tag.slice(0, 12);
      if (!m.tags.includes(tag) && m.tags.length < 16) m.tags.push(tag);
      target.value = '';
      paintViewerTags();
    }
    if (target?.id === 'poseSearch' && e.key === 'Enter') e.preventDefault();
  });

  /* 拖拽上传 */
  document.addEventListener('dragover', (e) => {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
    const allowed = state.route === 'poses' || state.route === 'works' || state.modal?.type === 'upload';
    if (!allowed) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    const drop = $('#uploadDrop');
    if (drop) drop.classList.add('dragging');
    const overlay = $('#dragOverlay');
    if (overlay) overlay.classList.toggle('show', (state.route === 'poses' || state.route === 'works') && !state.modal);
  });
  document.addEventListener('dragleave', (e) => {
    if (e.relatedTarget) return;
    const drop = $('#uploadDrop');
    if (drop) drop.classList.remove('dragging');
    const overlay = $('#dragOverlay');
    if (overlay) overlay.classList.remove('show');
  });
  document.addEventListener('drop', (e) => {
    const drop = $('#uploadDrop');
    if (drop) drop.classList.remove('dragging');
    const overlay = $('#dragOverlay');
    if (overlay) overlay.classList.remove('show');
    if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
    const allowed = state.route === 'poses' || state.route === 'works' || state.modal?.type === 'upload';
    if (!allowed) return;
    e.preventDefault();
    if (state.upload.busy) return;
    const files = Array.from(e.dataTransfer.files);
    if (state.modal?.type === 'upload') {
      addUploadFiles(files);
      renderModal();
    } else if ((state.route === 'poses' || state.route === 'works') && !state.modal) {
      openUploadModal(files, state.route === 'works' ? 'work' : 'pose');
    }
  });

  window.addEventListener('hashchange', () => {
    state.route = parseHash();
    state.lastRoute = state.lastRoute === null ? null : state.lastRoute;
    render();
  });

  window.addEventListener('resize', () => {
    syncDockDroplet(null, false);
    syncMobileDockDroplet(null, false);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') softRefresh();
  });
  window.addEventListener('focus', () => {
    setTimeout(softRefresh, 120);
  });
  autoRefreshTimer = setInterval(() => {
    if (document.visibilityState === 'visible') softRefresh();
  }, IS_MOBILE_APP ? 6000 : 5000);
}

/* ------------------------------ 启动 ------------------------------ */

/* Android 返回键：有弹窗先关弹窗，不在工作台就先回工作台，最后才退出 App */
window.SG_HANDLE_BACK = function () {
  try {
    if (state.confirmOpen) {
      const cancel = $('#confirmRoot [data-cancel]');
      if (cancel) cancel.click();
      return 1;
    }
    if (timeSheetState.open) {
      closeTimeSheet();
      return 1;
    }
    if (state.modal) {
      if (state.modal.type === 'upload' && state.upload.busy) return 1;
      if (state.modal.type === 'archiveImport' && state.modal.busy) return 1;
      modalBack();
      return 1;
    }
    if (state.route !== 'dashboard') {
      navigate('dashboard');
      return 1;
    }
    return 0;
  } catch (err) {
    return 0;
  }
};

async function init() {
  if (IS_MOBILE_APP) {
    try {
      await window.SG_MOBILE.init({
        workspace, photoTransition, normalizeSchedule, orderSlots, makeupStyles: MAKEUP_STYLES, makeupColors: MAKEUP_COLORS,
        canPull: () => !state.modal && !state.confirmOpen,
        onStatus: handleMobileStatus,
        onSynced: handleMobileSynced,
      });
      state.sync = window.SG_MOBILE.getStatus();
      await loadWebInfo(true);
    } catch (err) {
      console.error(err);
      const app = $('#app');
      if (app) {
        app.innerHTML = `<div class="boot">
          <div class="boot-mark">${icon('aperture')}</div>
          <p class="boot-title">本地数据库初始化失败</p>
          <p class="boot-sub">${esc(err?.message || '请尝试重新打开 App。')}</p>
          <button type="button" class="btn primary" data-action="reload">${icon('refresh')}重新加载</button>
        </div>`;
      }
      return;
    }
  }
  bindEvents();
  try {
    state.data = await api('/api/bootstrap');
    lastRefreshAt = Date.now();
    state.route = parseHash();
    applyTheme();
    render();
    try {
      if (sessionStorage.getItem('gato-backup-restored')) {
        sessionStorage.removeItem('gato-backup-restored');
        setTimeout(() => toast('本地备份已恢复', 'ok'), 300);
      }
      const hot = sessionStorage.getItem('gato-hot-applied');
      if (hot) {
        sessionStorage.removeItem('gato-hot-applied');
        let hotInfo = {};
        try {
          hotInfo = JSON.parse(hot);
        } catch {
          /* ignore */
        }
        setTimeout(() => toast(`界面已热更新到 v${hotInfo.version || ''}`, 'ok'), 350);
      }
    } catch {
      /* ignore */
    }
    maybeAutoCheckUpdates();
    setTimeout(maybeShowOnboarding, 300);
  } catch (err) {
    console.error(err);
    const app = $('#app');
    if (app) {
      app.innerHTML = `<div class="boot">
        <div class="boot-mark">${icon('aperture')}</div>
        <p class="boot-title">没能连上Gato服务</p>
        <p class="boot-sub">${esc(err.message || '请确认启动窗口还开着，然后重试。')}</p>
        <button type="button" class="btn primary" data-action="reload">${icon('refresh')}重新加载</button>
      </div>`;
    }
  }
}

init();

/* ------------------------------ 防复制：除输入区域外禁止选择/复制/长按菜单 ------------------------------ */
(function initNoCopyOutsideInputs() {
  function editableTarget(t) {
    let el = t && t.nodeType === 1 ? t : t && t.parentElement;
    while (el) {
      if (el.isContentEditable) return true;
      const tag = el.tagName;
      if (tag === 'TEXTAREA') return true;
      if (tag === 'INPUT') return true;
      if (tag === 'BODY' || tag === 'HTML') return false;
      el = el.parentElement;
    }
    return false;
  }
  document.addEventListener(
    'selectstart',
    (e) => {
      if (!editableTarget(e.target)) e.preventDefault();
    },
    true,
  );
  document.addEventListener(
    'contextmenu',
    (e) => {
      if (!editableTarget(e.target)) e.preventDefault();
    },
    true,
  );
  document.addEventListener(
    'copy',
    (e) => {
      if (window.__gatoAllowCopy) return;
      if (!editableTarget(e.target)) e.preventDefault();
    },
    true,
  );
  document.addEventListener(
    'cut',
    (e) => {
      if (window.__gatoAllowCopy) return;
      if (!editableTarget(e.target)) e.preventDefault();
    },
    true,
  );
  document.addEventListener('dragstart', (e) => {
    if (!editableTarget(e.target)) e.preventDefault();
  });
})();
