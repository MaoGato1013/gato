/**
 * Gato · 摄影工作台 —— 本地服务
 * 零第三方依赖：node:http + node:sqlite + 本地文件存储
 * 电脑上运行，手机在同一 Wi-Fi 下用浏览器访问即可共用同一份数据。
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { AsyncLocalStorage } from 'node:async_hooks';
import { photoTransition, normalizeSchedule, orderSlots } from './public/photo-orders.mjs';
import { MAKEUP_STYLES, MAKEUP_COLORS } from './public/workspaces.mjs';
import { DatabaseSync } from 'node:sqlite';
import { writeZip } from './lib/zip.mjs';
import { generatePoseTags, testAIConnection, normalizeCue, parseOrderText, AIError, CATEGORIES, POSE_TYPES } from './lib/ai.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, 'public');
const SEED_DIR = path.join(__dirname, 'seed');
const APP_ID = 'shiguang-studio';
const VERSION = '2.12.0';
const STATUSES = ['pending', 'confirmed', 'shot', 'editing', 'delivered', 'cancelled'];
const PAY_TYPES = ['deposit', 'balance', 'other'];

const storeContext = new AsyncLocalStorage();
const serverStores = new WeakMap();
function store() {
  return storeContext.getStore();
}
function categories() {
  return store().id === 'makeup' ? MAKEUP_STYLES : CATEGORIES;
}
function imageTypes() {
  return store().id === 'makeup' ? MAKEUP_COLORS : POSE_TYPES;
}
function openStore(entry) {
  if (!entry.db) {
    try { storeContext.run(entry, () => initDb(entry)); }
    catch (error) { entry.db?.close(); entry.db = null; throw error; }
  }
  return entry;
}
function otherBusySlots() {
  const other = store().boards[store().id === 'photo' ? 'makeup' : 'photo'];
  if (!other.db && !fs.existsSync(path.join(other.dir, 'studio.db'))) return [];
  const rows = openStore(other).db.prepare("SELECT date,start_time AS startTime,end_time AS endTime,extra_slots FROM orders WHERE status != 'cancelled'").all();
  return rows.flatMap(row => orderSlots({...row, extraSlots:JSON.parse(row.extra_slots)}).map(slot => ({date:row.date,...slot})));
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/* ------------------------------------------------------------------ */
/* 工具函数                                                            */
/* ------------------------------------------------------------------ */

function nowIso() {
  return new Date().toISOString();
}

function localDate(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function cleanStr(value, max = 200) {
  return String(value ?? '').replace(/\u0000/g, '').trim().slice(0, max);
}

function parseMoneyCents(value, field = '金额') {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) throw new HttpError(400, `${field}不正确`);
  const cents = Math.round(n);
  if (cents > 99999999900) throw new HttpError(400, `${field}过大`);
  return cents;
}

function isValidDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function isValidTime(s) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s || ''));
}

function cleanTags(input, max = 12) {
  let arr = input;
  if (typeof arr === 'string') {
    arr = arr.split(/[，,、;；\n#]+/);
  }
  if (!Array.isArray(arr)) return [];
  const out = [];
  const seen = new Set();
  for (const raw of arr) {
    let tag = String(raw ?? '').replace(/^#+/, '').trim().replace(/\s+/g, '');
    if (!tag) continue;
    if (tag.length > 12) tag = tag.slice(0, 12);
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
    if (out.length >= max) break;
  }
  return out;
}

function parseTagsJson(text) {
  try {
    const arr = JSON.parse(text || '[]');
    return Array.isArray(arr) ? arr.map(String) : [];
  } catch {
    return [];
  }
}

function cleanRoles(input, max = 8) {
  let arr = input;
  if (typeof arr === 'string') arr = arr.split(/[，,、/|;；\n]+/);
  if (!Array.isArray(arr)) return [];
  const out = [];
  const seen = new Set();
  for (const raw of arr) {
    let role = String(raw ?? '').replace(/^#+/, '').trim().replace(/\s+/g, ' ');
    if (!role) continue;
    if (role.length > 30) role = role.slice(0, 30);
    const key = role.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(role);
    if (out.length >= max) break;
  }
  return out;
}

function parseRolesJson(text) {
  try {
    const arr = JSON.parse(text || '[]');
    return cleanRoles(Array.isArray(arr) ? arr : []);
  } catch {
    return [];
  }
}

function parseExifJson(text) {
  try {
    const o = JSON.parse(text || '{}');
    if (!o || typeof o !== 'object' || Array.isArray(o)) return {};
    const out = {};
    for (const [k, v] of Object.entries(o)) {
      if (!/^[a-zA-Z0-9_]{1,24}$/.test(k)) continue;
      if (v === null || v === undefined) continue;
      if (typeof v === 'string') out[k] = v.slice(0, 120);
      else if (typeof v === 'number' && Number.isFinite(v)) out[k] = Math.round(v * 1000) / 1000;
      else if (typeof v === 'boolean') out[k] = v;
      if (Object.keys(out).length >= 40) break;
    }
    return out;
  } catch {
    return {};
  }
}

function detectImage(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' };
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: 'png', mime: 'image/png' };
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return { ext: 'webp', mime: 'image/webp' };
  if (buf.subarray(0, 4).toString('ascii') === 'GIF8') return { ext: 'gif', mime: 'image/gif' };
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buf.subarray(8, 12).toString('ascii');
    if (brand === 'avif' || brand === 'avis') return { ext: 'avif', mime: 'image/avif' };
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* 数据库                                                              */
/* ------------------------------------------------------------------ */

function initDb(entry) {
  fs.mkdirSync(entry.uploads, { recursive: true });
  entry.db = new DatabaseSync(path.join(entry.dir, 'studio.db'));
  store().db.exec('PRAGMA journal_mode = WAL;');
  store().db.exec('PRAGMA foreign_keys = ON;');
  store().db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS packages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      price_cents INTEGER NOT NULL DEFAULT 0,
      duration_min INTEGER NOT NULL DEFAULT 60,
      description TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      wechat TEXT NOT NULL DEFAULT '',
      date TEXT NOT NULL,
      start_time TEXT NOT NULL DEFAULT '10:00',
      end_time TEXT NOT NULL DEFAULT '11:30',
      location TEXT NOT NULL DEFAULT '',
      package_id INTEGER,
      package_name TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      total_cents INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (package_id) REFERENCES packages(id) ON DELETE SET NULL
    );
    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      type TEXT NOT NULL DEFAULT 'deposit',
      amount_cents INTEGER NOT NULL,
      paid_at TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS poses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT '其它',
      pose_type TEXT NOT NULL DEFAULT '其他',
      tags TEXT NOT NULL DEFAULT '[]',
      note TEXT NOT NULL DEFAULT '',
      filename TEXT NOT NULL,
      thumb_filename TEXT NOT NULL DEFAULT '',
      favorite INTEGER NOT NULL DEFAULT 0,
      sample INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS collections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS collection_poses (
      collection_id INTEGER NOT NULL,
      pose_id INTEGER NOT NULL,
      added_at TEXT NOT NULL,
      PRIMARY KEY (collection_id, pose_id),
      FOREIGN KEY (collection_id) REFERENCES collections(id) ON DELETE CASCADE,
      FOREIGN KEY (pose_id) REFERENCES poses(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS order_poses (
      order_id INTEGER NOT NULL,
      pose_id INTEGER NOT NULL,
      added_at TEXT NOT NULL,
      PRIMARY KEY (order_id, pose_id),
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (pose_id) REFERENCES poses(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_orders_date ON orders(date);
    CREATE INDEX IF NOT EXISTS idx_payments_order ON payments(order_id);
    CREATE INDEX IF NOT EXISTS idx_collection_poses_pose ON collection_poses(pose_id);
    CREATE INDEX IF NOT EXISTS idx_order_poses_pose ON order_poses(pose_id);
  `);
  // 轻量迁移：为旧数据库补上动作口令字段（体态 / 手部道具 / 视线 / 机位建议）
  const poseCols = store().db.prepare('PRAGMA table_info(poses)').all().map((c) => c.name);
  if (!poseCols.includes('cue')) store().db.exec("ALTER TABLE poses ADD COLUMN cue TEXT NOT NULL DEFAULT ''");
  // 轻量迁移：排单增加角色 / CN、活动 / 漫展字段
  const orderCols = store().db.prepare('PRAGMA table_info(orders)').all().map((c) => c.name);
  if (!orderCols.includes('roles')) store().db.exec("ALTER TABLE orders ADD COLUMN roles TEXT NOT NULL DEFAULT '[]'");
  if (!orderCols.includes('activity')) store().db.exec("ALTER TABLE orders ADD COLUMN activity TEXT NOT NULL DEFAULT ''");
  if (!orderCols.includes('extra_slots')) store().db.exec("ALTER TABLE orders ADD COLUMN extra_slots TEXT NOT NULL DEFAULT '[]'");
  if (store().id === 'photo' && !orderCols.includes('workflow')) store().db.exec("ALTER TABLE orders ADD COLUMN workflow TEXT NOT NULL DEFAULT '{}'");
  if (!orderCols.includes('time_fuzzy')) store().db.exec("ALTER TABLE orders ADD COLUMN time_fuzzy TEXT NOT NULL DEFAULT ''");
  if (!orderCols.includes('order_type')) store().db.exec("ALTER TABLE orders ADD COLUMN order_type TEXT NOT NULL DEFAULT 'portrait'");
  // 轻量迁移：动作表复用为「动作库 + 个人作品」，增加 kind（pose/work）与 EXIF
  const poseCols2 = store().db.prepare('PRAGMA table_info(poses)').all().map((c) => c.name);
  if (!poseCols2.includes('kind')) store().db.exec("ALTER TABLE poses ADD COLUMN kind TEXT NOT NULL DEFAULT 'pose'");
  if (!poseCols2.includes('exif')) store().db.exec("ALTER TABLE poses ADD COLUMN exif TEXT NOT NULL DEFAULT '{}'");
  if (!poseCols2.includes('roles')) store().db.exec("ALTER TABLE poses ADD COLUMN roles TEXT NOT NULL DEFAULT '[]'");
  if (!poseCols2.includes('deleted')) store().db.exec("ALTER TABLE poses ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0");
  seedDatabase();
}

function getSetting(key, fallback = '') {
  const row = store().db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : fallback;
}

function setSetting(key, value) {
  store().db.prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, String(value));
}

function seedDatabase() {
  const seedPkg = getSetting('seed_packages');
  if (!seedPkg) {
    const count = store().db.prepare('SELECT COUNT(*) AS c FROM packages').get().c;
    if (count === 0 && store().id === 'photo') {
      const defaults = [
        ['个人写真 · 轻写真', 69900, 90, '1 套服装 · 15 张精修 · 全部底片', 1],
        ['古风 / 汉服写真', 89900, 120, '妆造 + 2 套服装 · 20 张精修', 2],
        ['Cos 正片', 99900, 150, '1 套服装 · 15 张精修 · 1 个场景', 3],
        ['情侣写真', 129900, 120, '2 套服装 · 20 张精修', 4],
        ['商业拍摄', 150000, 180, '品牌 / 产品 / 空间 · 按需交付', 5],
      ];
      const stmt = store().db.prepare('INSERT INTO packages(name, price_cents, duration_min, description, active, sort_order, created_at) VALUES(?,?,?,?,?,?,?)');
      const ts = nowIso();
      for (const p of defaults) stmt.run(p[0], p[1], p[2], p[3], 1, p[4], ts);
    }
    setSetting('seed_packages', '1');
  }
  if (!getSetting('studio_name')) setSetting('studio_name', 'Gato');

  // v2.1.1：不再内置示例动作。动作库默认从空开始，由用户自行上传 / 导入；
  // 保留 seed_poses 标记，避免旧版本升级后重新导入示例图。
  if (!getSetting('seed_poses')) setSetting('seed_poses', '1');


}

/* ------------------------------------------------------------------ */
/* 数据读取与序列化                                                    */
/* ------------------------------------------------------------------ */

function getPublicSettings() {
  const key = getSetting('ai_api_key');
  return {
    studio_name: getSetting('studio_name', 'Gato'),
    ai_enabled: getSetting('ai_enabled', '0') === '1',
    ai_base_url: getSetting('ai_base_url'),
    ai_model: getSetting('ai_model'),
    ai_key_set: !!key,
    ai_key_hint: key ? '••••' + key.slice(-4) : '',
  };
}

function getAiConfig() {
  return {
    baseUrl: getSetting('ai_base_url'),
    apiKey: getSetting('ai_api_key'),
    model: getSetting('ai_model'),
  };
}

function getPackages() {
  return store().db.prepare('SELECT * FROM packages ORDER BY active DESC, sort_order ASC, id ASC').all().map((r) => ({
    id: r.id,
    name: r.name,
    priceCents: r.price_cents,
    durationMin: r.duration_min,
    description: r.description,
    active: !!r.active,
    sortOrder: r.sort_order,
    createdAt: r.created_at,
  }));
}

function getPoses() {
  const rows = store().db.prepare('SELECT * FROM poses ORDER BY id DESC').all();
  const links = store().db.prepare('SELECT collection_id, pose_id FROM collection_poses').all();
  const byPose = new Map();
  for (const l of links) {
    if (!byPose.has(l.pose_id)) byPose.set(l.pose_id, []);
    byPose.get(l.pose_id).push(l.collection_id);
  }
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    category: r.category,
    poseType: r.pose_type,
    tags: parseTagsJson(r.tags),
    note: r.note,
    cue: normalizeCue(r.cue),
    kind: r.kind === 'work' ? 'work' : 'pose',
    exif: parseExifJson(r.exif),
    roles: parseRolesJson(r.roles),
    deleted: !!r.deleted,
    filename: r.filename,
    thumbFilename: r.thumb_filename,
    url: `${store().id === 'makeup' ? '/makeup' : ''}/uploads/${r.filename}`,
    thumbUrl: `${store().id === 'makeup' ? '/makeup' : ''}/uploads/${r.thumb_filename || r.filename}`,
    favorite: !!r.favorite,
    sample: !!r.sample,
    collectionIds: byPose.get(r.id) || [],
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

function getPose(id) {
  return getPoses().find((p) => p.id === id) || null;
}

function getCollections() {
  const rows = store().db.prepare('SELECT * FROM collections ORDER BY id ASC').all();
  const links = store().db.prepare('SELECT collection_id, pose_id FROM collection_poses ORDER BY added_at ASC').all();
  const byCol = new Map();
  for (const l of links) {
    if (!byCol.has(l.collection_id)) byCol.set(l.collection_id, []);
    byCol.get(l.collection_id).push(l.pose_id);
  }
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    poseIds: byCol.get(r.id) || [],
    createdAt: r.created_at,
  }));
}

function getOrder(id) {
  const r = store().db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!r) return null;
  const payments = store().db.prepare('SELECT * FROM payments WHERE order_id = ? ORDER BY paid_at ASC, id ASC').all(id).map((p) => ({
    id: p.id,
    type: p.type,
    amountCents: p.amount_cents,
    paidAt: p.paid_at,
    note: p.note,
    createdAt: p.created_at,
  }));
  const paidCents = payments.reduce((sum, p) => sum + p.amountCents, 0);
  const poseIds = store().db.prepare('SELECT pose_id FROM order_poses WHERE order_id = ? ORDER BY added_at ASC').all(id).map((x) => x.pose_id);
  return {
    id: r.id,
    clientName: r.client_name,
    phone: r.phone,
    wechat: r.wechat,
    date: r.date,
    startTime: r.start_time,
    endTime: r.end_time,
    extraSlots: JSON.parse(r.extra_slots),
    timeFuzzy: r.time_fuzzy || '',
    orderType: r.order_type === 'event' ? 'event' : 'portrait',
    location: r.location,
    packageId: r.package_id,
    packageName: r.package_name,
    status: r.status,
    ...(r.workflow ? { workflow: JSON.parse(r.workflow) } : {}),
    totalCents: r.total_cents,
    notes: r.notes,
    roles: parseRolesJson(r.roles),
    activity: r.activity || '',
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    payments,
    paidCents,
    balanceCents: r.total_cents - paidCents,
    poseIds,
  };
}

function getOrders() {
  const rows = store().db.prepare('SELECT id FROM orders ORDER BY date ASC, start_time ASC, id ASC').all();
  return rows.map((r) => getOrder(r.id));
}

function getInfo() {
  const activePort = store().port;
  const net = os.networkInterfaces();
  const ips = [];
  for (const list of Object.values(net)) {
    for (const item of list || []) {
      if (item.family === 'IPv4' && !item.internal) ips.push(item.address);
    }
  }
  const isPrivate = (ip) => ip.startsWith('192.168.') || ip.startsWith('10.') || /^172\.(1[6-9]|2\d|3[01])\./.test(ip);
  const rank = (ip) => {
    if (ip.startsWith('192.168.')) return 0;
    if (ip.startsWith('10.')) return 1;
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return 2;
    if (ip.startsWith('169.254.')) return 9;
    return 5;
  };
  // 优先展示家里/办公室常见的内网 IP；若没有，再退回到其他网卡（例如 VPN）
  const privateIps = [...new Set(ips.filter(isPrivate))].sort((a, b) => rank(a) - rank(b));
  const chosen = privateIps.length ? privateIps : [...new Set(ips)].sort((a, b) => rank(a) - rank(b));
  const lanUrls = chosen.map((ip) => `http://${ip}:${activePort}`);
  return {
    app: APP_ID,
    version: VERSION,
    photoWorkflow: true,
    port: activePort,
    localUrl: `http://127.0.0.1:${activePort}`,
    lanUrls,
    dataDir: store().dir,
    platform: process.platform,
  };
}

function getBootstrap() {
  return {
    settings: getPublicSettings(),
    info: getInfo(),
    packages: getPackages(),
    orders: getOrders(),
    poses: getPoses(),
    collections: getCollections(),
    workspace: store().id,
    otherBusySlots: otherBusySlots(),
    categories: categories(),
    poseTypes: imageTypes(),
  };
}

/* ------------------------------------------------------------------ */
/* 请求辅助                                                            */
/* ------------------------------------------------------------------ */

function sendJson(res, status, payload) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readBody(req, limit = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new HttpError(413, '上传内容过大'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJson(req, limit = 2 * 1024 * 1024) {
  const buf = await readBody(req, limit);
  if (!buf.length) return {};
  try {
    const data = JSON.parse(buf.toString('utf8'));
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('not object');
    return data;
  } catch {
    throw new HttpError(400, '请求内容格式不正确');
  }
}

/* ------------------------------------------------------------------ */
/* 业务处理                                                            */
/* ------------------------------------------------------------------ */

function validateOrderPayload(body, existing = null) {
  const pick = (key, fallback) => (body[key] !== undefined ? body[key] : fallback);
  const clientName = cleanStr(pick('clientName', existing?.clientName), 60);
  if (!clientName) throw new HttpError(400, '请填写客户称呼');
  const date = cleanStr(pick('date', existing?.date), 10);
  if (!isValidDate(date)) throw new HttpError(400, '拍摄日期不正确');
  const startTime = cleanStr(pick('startTime', existing?.startTime || '10:00'), 5);
  const endTime = cleanStr(pick('endTime', existing?.endTime || '11:30'), 5);
  if (!isValidTime(startTime) || !isValidTime(endTime)) throw new HttpError(400, '拍摄时间不正确');
  if (endTime <= startTime) throw new HttpError(400, '结束时间需要晚于开始时间');
  const fuzzyRaw = cleanStr(pick('timeFuzzy', existing?.timeFuzzy || ''), 20);
  const timeFuzzy = ['上午', '中午', '下午', '晚上', '全天'].includes(fuzzyRaw) || /^\d{2}:\d{2}[–-]\d{2}:\d{2}$/.test(fuzzyRaw) ? fuzzyRaw : '';
  const orderTypeRaw = cleanStr(pick('orderType', existing?.orderType || 'portrait'), 20);
  const orderType = orderTypeRaw === 'event' ? 'event' : 'portrait';
  const status = cleanStr(pick('status', existing?.status || 'pending'), 20);
  if (!STATUSES.includes(status)) throw new HttpError(400, '订单状态不正确');

  let packageId = pick('packageId', existing?.packageId ?? null);
  packageId = packageId === null || packageId === '' || packageId === undefined ? null : Number(packageId);
  let packageName = cleanStr(pick('packageName', existing?.packageName || ''), 80);
  if (packageId !== null) {
    if (!Number.isInteger(packageId)) throw new HttpError(400, '套餐不正确');
    const pkg = store().db.prepare('SELECT * FROM packages WHERE id = ?').get(packageId);
    if (!pkg) {
      packageId = null;
    } else if (!packageName) {
      packageName = pkg.name;
    }
  }

  let totalCents;
  if (body.totalCents !== undefined) {
    totalCents = parseMoneyCents(body.totalCents, '订单金额');
  } else if (existing) {
    totalCents = existing.totalCents;
  } else if (packageId !== null) {
    totalCents = store().db.prepare('SELECT price_cents FROM packages WHERE id = ?').get(packageId)?.price_cents || 0;
  } else {
    totalCents = 0;
  }

  let schedule;
  try { schedule = normalizeSchedule(startTime, endTime, store().id === 'photo' ? pick('extraSlots', existing?.extraSlots || []) : []); }
  catch (err) { throw new HttpError(400, err.message); }
  return {
    clientName,
    phone: cleanStr(pick('phone', existing?.phone || ''), 60),
    wechat: cleanStr(pick('wechat', existing?.wechat || ''), 60),
    date,
    ...schedule,
    timeFuzzy: schedule.extraSlots.length ? '' : timeFuzzy,
    orderType,
    location: cleanStr(pick('location', existing?.location || ''), 200),
    packageId,
    packageName,
    status,
    totalCents,
    notes: cleanStr(pick('notes', existing?.notes || ''), 3000),
    roles: cleanRoles(pick('roles', existing?.roles ?? []), 8),
    activity: cleanStr(pick('activity', existing?.activity || ''), 80),
  };
}

function addMinutesHHMM(time, minutes) {
  const [h, m] = String(time || '10:00').split(':').map(Number);
  const total = ((h || 0) * 60 + (m || 0) + minutes) % (24 * 60);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function yuanToCents(value) {
  const n = Number(String(value ?? '').replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
}

function normalizeOrderDraft(raw, fallbackDate) {
  const d = raw && typeof raw === 'object' ? raw : {};
  const clientName = cleanStr(d.clientName || d.client || d.name || '', 60);
  if (!clientName) return null;
  let date = cleanStr(d.date || '', 10);
  if (!isValidDate(date)) date = fallbackDate;
  let startTime = cleanStr(d.startTime || d.start || '', 5);
  if (!isValidTime(startTime)) startTime = '10:00';
  let endTime = cleanStr(d.endTime || d.end || '', 5);
  if (!isValidTime(endTime) || endTime <= startTime) endTime = addMinutesHHMM(startTime, 90);
  let totalCents = 0;
  if (d.totalCents !== undefined && d.totalCents !== null && d.totalCents !== '') totalCents = Math.max(0, Math.round(Number(d.totalCents) || 0));
  else if (d.total !== undefined && d.total !== null && d.total !== '') totalCents = yuanToCents(d.total);
  let depositCents = 0;
  if (d.depositCents !== undefined && d.depositCents !== null && d.depositCents !== '') depositCents = Math.max(0, Math.round(Number(d.depositCents) || 0));
  else if (d.deposit !== undefined && d.deposit !== null && d.deposit !== '') depositCents = yuanToCents(d.deposit);
  const notes = cleanStr([d.notes, d.note].filter(Boolean).join('；'), 2000);
  const fuzzyDraft = cleanStr(d.timeFuzzy ?? d.timeSlot ?? '', 20);
  return {
    clientName,
    date,
    startTime,
    endTime,
    timeFuzzy: ['上午', '中午', '下午', '晚上', '全天'].includes(fuzzyDraft) || /^\d{2}:\d{2}[–-]\d{2}:\d{2}$/.test(fuzzyDraft) ? fuzzyDraft : '',
    orderType: d.orderType === 'event' ? 'event' : 'portrait',
    roles: cleanRoles(d.roles ?? d.role ?? d.characters ?? '', 8),
    activity: cleanStr(d.activity ?? d.event ?? '', 80),
    location: cleanStr(d.location ?? d.place ?? '', 200),
    totalCents,
    depositCents,
    notes,
    selected: true,
  };
}

function orderTransaction(fn) {
  const db = store().db;
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function finishOrderChange(id, from, body) {
  const order = getOrder(id);
  if (store().id !== 'photo') return order;
  let plan;
  try { plan = photoTransition(order, from, order.status, body); }
  catch (err) { throw new HttpError(409, err.message); }
  if (!plan) return order;
  const db = store().db;
  if (plan.collect) {
    const pay = db.prepare('INSERT INTO payments(order_id,type,amount_cents,paid_at,note,created_at) VALUES(?,?,?,?,?,?)')
      .run(id, 'balance', plan.collect, localDate(), '交付时自动记入尾款', nowIso());
    plan.workflow.receiptId = Number(pay.lastInsertRowid);
  }
  if (plan.remove) db.prepare('DELETE FROM payments WHERE id=? AND order_id=?').run(plan.remove,id);
  db.prepare('UPDATE orders SET workflow=? WHERE id=?').run(JSON.stringify(plan.workflow),id);
  return getOrder(id);
}

function createOrder(body) {
  const d = validateOrderPayload(body);
  const ts = nowIso();
  const info = store().db.prepare(`INSERT INTO orders(client_name, phone, wechat, date, start_time, end_time, extra_slots, time_fuzzy, order_type, location, package_id, package_name, status, total_cents, notes, roles, activity, created_at, updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    d.clientName, d.phone, d.wechat, d.date, d.startTime, d.endTime, JSON.stringify(d.extraSlots), d.timeFuzzy, d.orderType, d.location, d.packageId, d.packageName, d.status, d.totalCents, d.notes, JSON.stringify(d.roles), d.activity, ts, ts,
  );
  const id = Number(info.lastInsertRowid);
  const deposit = Number(body.depositCents || 0);
  if (Number.isFinite(deposit) && deposit > 0) {
    const depositCents = parseMoneyCents(deposit, '定金');
    const paidAt = isValidDate(body.depositDate) ? body.depositDate : localDate();
    store().db.prepare('INSERT INTO payments(order_id, type, amount_cents, paid_at, note, created_at) VALUES(?,?,?,?,?,?)').run(id, 'deposit', depositCents, paidAt, '下单时记录的定金', ts);
  }
  return finishOrderChange(id, null, body);
}

function updateOrder(id, body) {
  const existing = getOrder(id);
  if (!existing) throw new HttpError(404, '排单不存在');
  const d = validateOrderPayload(body, existing);
  store().db.prepare(`UPDATE orders SET client_name=?, phone=?, wechat=?, date=?, start_time=?, end_time=?, extra_slots=?, time_fuzzy=?, order_type=?, location=?, package_id=?, package_name=?, status=?, total_cents=?, notes=?, roles=?, activity=?, updated_at=? WHERE id=?`).run(
    d.clientName, d.phone, d.wechat, d.date, d.startTime, d.endTime, JSON.stringify(d.extraSlots), d.timeFuzzy, d.orderType, d.location, d.packageId, d.packageName, d.status, d.totalCents, d.notes, JSON.stringify(d.roles), d.activity, nowIso(), id,
  );
  return finishOrderChange(id, existing.status, body);
}

function addPayment(orderId, body) {
  const order = getOrder(orderId);
  if (!order) throw new HttpError(404, '排单不存在');
  const type = cleanStr(body.type || 'deposit', 20);
  if (!PAY_TYPES.includes(type)) throw new HttpError(400, '收款类型不正确');
  const amountCents = parseMoneyCents(body.amountCents, '收款金额');
  if (amountCents <= 0) throw new HttpError(400, '收款金额需要大于 0');
  const paidAt = isValidDate(body.paidAt) ? body.paidAt : localDate();
  store().db.prepare('INSERT INTO payments(order_id, type, amount_cents, paid_at, note, created_at) VALUES(?,?,?,?,?,?)').run(orderId, type, amountCents, paidAt, cleanStr(body.note, 200), nowIso());
  return getOrder(orderId);
}

function updateOrderPoses(orderId, body) {
  const order = getOrder(orderId);
  if (!order) throw new HttpError(404, '排单不存在');
  const raw = Array.isArray(body.poseIds) ? body.poseIds : [];
  const ids = [...new Set(raw.map(Number).filter((n) => Number.isInteger(n)))];
  const ts = nowIso();
  store().db.prepare('DELETE FROM order_poses WHERE order_id = ?').run(orderId);
  const exists = store().db.prepare('SELECT id FROM poses WHERE id = ?');
  const ins = store().db.prepare('INSERT OR IGNORE INTO order_poses(order_id, pose_id, added_at) VALUES(?,?,?)');
  for (const pid of ids) {
    if (exists.get(pid)) ins.run(orderId, pid, ts);
  }
  return getOrder(orderId);
}

function validatePackagePayload(body, existing = null) {
  const name = cleanStr(body.name !== undefined ? body.name : existing?.name, 80);
  if (!name) throw new HttpError(400, '请填写套餐名称');
  const priceCents = parseMoneyCents(body.priceCents !== undefined ? body.priceCents : existing?.priceCents ?? 0, '套餐价格');
  let durationMin = body.durationMin !== undefined ? Number(body.durationMin) : existing?.durationMin ?? 60;
  if (!Number.isFinite(durationMin) || durationMin < 5 || durationMin > 1440) throw new HttpError(400, '拍摄时长需在 5–1440 分钟之间');
  durationMin = Math.round(durationMin);
  return {
    name,
    priceCents,
    durationMin,
    description: cleanStr(body.description !== undefined ? body.description : existing?.description || '', 500),
    active: body.active !== undefined ? (body.active ? 1 : 0) : existing ? (existing.active ? 1 : 0) : 1,
    sortOrder: body.sortOrder !== undefined && Number.isFinite(Number(body.sortOrder)) ? Math.round(Number(body.sortOrder)) : existing?.sortOrder ?? 0,
  };
}

function updatePoseFromBody(id, body, existing) {
  const title = cleanStr(body.title !== undefined ? body.title : existing.title, 80) || '未命名动作';
  const category = cleanStr(body.category !== undefined ? body.category : existing.category, 20);
  const poseType = cleanStr(body.poseType !== undefined ? body.poseType : existing.poseType, 20);
  return {
    title,
    category: categories().includes(category) ? category : '其它',
    poseType: imageTypes().includes(poseType) ? poseType : '其他',
    tags: cleanTags(body.tags !== undefined ? body.tags : existing.tags, 12),
    note: cleanStr(body.note !== undefined ? body.note : existing.note, 1000),
    cue: normalizeCue(body.cue !== undefined ? body.cue : existing.cue),
    favorite: body.favorite !== undefined ? (body.favorite ? 1 : 0) : existing.favorite && 1,
    deleted: body.deleted !== undefined ? (body.deleted ? 1 : 0) : existing.deleted ? 1 : 0,
    roles: cleanRoles(body.roles !== undefined ? body.roles : existing.roles || [], 8),
  };
}

function setPoseCollections(poseId, body) {
  const raw = Array.isArray(body.collectionIds) ? body.collectionIds : [];
  const ids = [...new Set(raw.map(Number).filter((n) => Number.isInteger(n)))];
  const ts = nowIso();
  store().db.prepare('DELETE FROM collection_poses WHERE pose_id = ?').run(poseId);
  const c = store().db.prepare('SELECT id FROM collections WHERE id = ?');
  const ins = store().db.prepare('INSERT OR IGNORE INTO collection_poses(collection_id, pose_id, added_at) VALUES(?,?,?)');
  for (const cid of ids) {
    if (c.get(cid)) ins.run(cid, poseId, ts);
  }
}

async function aiTagPose(poseId) {
  const pose = getPose(poseId);
  if (!pose) throw new HttpError(404, '动作不存在');
  const cfg = getAiConfig();
  if (!cfg.baseUrl || !cfg.model) throw new HttpError(400, '还没配置 AI 接口，请先到「设置」里填写接口地址和模型');
  const useThumb = pose.thumbFilename && fs.existsSync(path.join(store().uploads, pose.thumbFilename));
  const file = useThumb ? pose.thumbFilename : pose.filename;
  const filePath = path.join(store().uploads, file);
  if (!fs.existsSync(filePath)) throw new HttpError(404, '动作图片文件不存在');
  const buf = fs.readFileSync(filePath);
  const ext = path.extname(file).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : ext === '.gif' ? 'image/gif' : ext === '.avif' ? 'image/avif' : 'image/jpeg';
  const result = await generatePoseTags({
    baseUrl: cfg.baseUrl,
    apiKey: cfg.apiKey,
    model: cfg.model,
    imageBase64: buf.toString('base64'),
    mime,
  });
  const mergedTags = cleanTags([...(pose.tags || []), ...(result.tags || [])], 14);
  const mergedRoles = cleanRoles([...(pose.roles || []), ...(result.roles || [])], 8);
  // 动作口令：AI 只补全空白字段，不覆盖用户手写的口令
  const currentCue = normalizeCue(pose.cue);
  const aiCue = normalizeCue(result.cue);
  const mergedCue = {
    body: currentCue.body || aiCue.body,
    hand: currentCue.hand || aiCue.hand,
    gaze: currentCue.gaze || aiCue.gaze,
    camera: currentCue.camera || aiCue.camera,
  };
  store().db.prepare('UPDATE poses SET title=?, category=?, pose_type=?, tags=?, cue=?, roles=?, updated_at=? WHERE id=?').run(
    cleanStr(result.title, 80) || pose.title, result.category, result.poseType, JSON.stringify(mergedTags), JSON.stringify(mergedCue), JSON.stringify(mergedRoles), nowIso(), poseId,
  );
  return { pose: getPose(poseId), ai: { ...result, cue: mergedCue, roles: mergedRoles } };
}

/* ------------------------------------------------------------------ */
/* 静态文件                                                            */
/* ------------------------------------------------------------------ */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
  '.bin': 'application/octet-stream',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.apk': 'application/vnd.android.package-archive',
  '.zip': 'application/zip',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

function safeJoin(base, relative) {
  const target = path.resolve(base, '.' + path.sep + relative.replace(/^[/\\]+/, ''));
  const baseResolved = path.resolve(base);
  if (target !== baseResolved && !target.startsWith(baseResolved + path.sep)) return null;
  return target;
}

function serveFile(req, res, filePath, { cache = 'no-cache', downloadName = '' } = {}) {
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return sendJson(res, 404, { error: '文件不存在' });
  }
  if (!stat.isFile()) return sendJson(res, 404, { error: '文件不存在' });
  const ext = path.extname(filePath).toLowerCase();
  const headers = {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': cache,
    'X-Content-Type-Options': 'nosniff',
    'Accept-Ranges': 'bytes',
  };
  if (downloadName) headers['Content-Disposition'] = `attachment; filename="${downloadName}"`;
  // 图片支持 Range，方便浏览器拖动/缓存
  const range = req.headers.range;
  if (range && /^bytes=\d*-\d*$/.test(range) && !downloadName) {
    const [startRaw, endRaw] = range.replace('bytes=', '').split('-');
    let start = startRaw === '' ? Math.max(0, stat.size - Number(endRaw)) : Number(startRaw);
    let end = startRaw === '' || endRaw === '' ? stat.size - 1 : Number(endRaw);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= stat.size) {
      res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
      return res.end();
    }
    end = Math.min(end, stat.size - 1);
    res.writeHead(206, { ...headers, 'Content-Length': end - start + 1, 'Content-Range': `bytes ${start}-${end}/${stat.size}` });
    if (req.method === 'HEAD') return res.end();
    return fs.createReadStream(filePath, { start, end }).pipe(res);
  }
  res.writeHead(200, headers);
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(filePath).pipe(res);
}

/* ------------------------------------------------------------------ */
/* 备份                                                                */
/* ------------------------------------------------------------------ */

function buildBackupZip() {
  const stamp = new Date();
  const p2 = (n) => String(n).padStart(2, '0');
  const namePart = `${stamp.getFullYear()}${p2(stamp.getMonth() + 1)}${p2(stamp.getDate())}-${p2(stamp.getHours())}${p2(stamp.getMinutes())}`;
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gato-backup-'));
  const tmpZip = path.join(tempDir, 'backup.zip');
  const snapshots = [];
  const cleanup = () => {
    for (const file of [tmpZip, ...snapshots]) fs.rmSync(file, { force: true });
    fs.rmdirSync(tempDir);
  };
  try {
    const entries = [
      { name: '恢复说明.txt', data: Buffer.from('关闭 Gato，备份当前数据，再把 studio.db、uploads 和 makeup 目录按原路径恢复到数据目录。旧版备份的 studio.db 和 uploads 属于摄影板块。'), compress: true },
      { name: 'manifest.json', data: Buffer.from(JSON.stringify({ app: APP_ID, version: VERSION, createdAt: stamp.toISOString(), workspaces: ['photo', 'makeup'] })), compress: true },
    ];
    for (const entry of Object.values(store().boards)) {
      if (!entry.db && !fs.existsSync(path.join(entry.dir, 'studio.db'))) continue;
      const copy = path.join(tempDir, entry.id + '.db');
      snapshots.push(copy);
      openStore(entry).db.exec(`VACUUM INTO '${copy.replace(/'/g, "''")}'`);
      const prefix = entry.id === 'photo' ? '' : 'makeup/';
      entries.push({ name: prefix + 'studio.db', path: copy, compress: false });
      for (const f of fs.readdirSync(entry.uploads, { withFileTypes: true })) {
        if (f.isFile() && !f.name.startsWith('.')) entries.push({ name: prefix + 'uploads/' + f.name, path: path.join(entry.uploads, f.name), compress: false });
      }
    }
    writeZip(tmpZip, entries);
    return { tmpZip, cleanup, downloadName: `gato-backup-${namePart}.zip` };
  } catch (err) {
    cleanup();
    throw err;
  }
}

/* ------------------------------------------------------------------ */
/* 路由                                                                */
/* ------------------------------------------------------------------ */

async function handleApi(req, res, url) {
  const { pathname } = url;
  const method = req.method || 'GET';
  const seg = pathname.split('/').filter(Boolean); // ['api', ...]

  if (method === 'GET' && pathname === '/api/info') return sendJson(res, 200, getInfo());
  if (method === 'GET' && pathname === '/api/other-busy') return sendJson(res, 200, otherBusySlots());
  openStore(store());
  if (method === 'GET' && pathname === '/api/bootstrap') return sendJson(res, 200, getBootstrap());

  /* ---- 设置 ---- */
  if (pathname === '/api/settings' && method === 'PUT') {
    const body = await readJson(req);
    if (body.studio_name !== undefined) setSetting('studio_name', cleanStr(body.studio_name, 40) || 'Gato');
    if (body.ai_enabled !== undefined) setSetting('ai_enabled', body.ai_enabled ? '1' : '0');
    if (body.ai_base_url !== undefined) setSetting('ai_base_url', cleanStr(body.ai_base_url, 300));
    if (body.ai_model !== undefined) setSetting('ai_model', cleanStr(body.ai_model, 120));
    if (body.clear_ai_key) store().db.prepare('DELETE FROM settings WHERE key = ?').run('ai_api_key');
    else if (typeof body.ai_api_key === 'string' && body.ai_api_key.trim()) setSetting('ai_api_key', cleanStr(body.ai_api_key, 300));
    return sendJson(res, 200, { settings: getPublicSettings() });
  }

  /* ---- AI ---- */
  if (pathname === '/api/ai/test' && method === 'POST') {
    const body = await readJson(req);
    const cfg = getAiConfig();
    const baseUrl = cleanStr(body.baseUrl !== undefined ? body.baseUrl : cfg.baseUrl, 300);
    const model = cleanStr(body.model !== undefined ? body.model : cfg.model, 120);
    const apiKey = body.apiKey !== undefined && String(body.apiKey).trim() ? cleanStr(body.apiKey, 300) : cfg.apiKey;
    try {
      const result = await testAIConnection({ baseUrl, apiKey, model });
      return sendJson(res, 200, result);
    } catch (err) {
      if (err instanceof AIError) return sendJson(res, err.status || 502, { error: err.message });
      throw err;
    }
  }

  if (pathname === '/api/ai/parse-orders' && method === 'POST') {
    const body = await readJson(req);
    const text = cleanStr(body.text, 15000);
    if (text.length < 2) throw new HttpError(400, '请先粘贴需要拆单的文字');
    const cfg = getAiConfig();
    if (!cfg.baseUrl || !cfg.model) throw new HttpError(400, '还没配置 AI 接口，请先到「设置 → AI 自动打标签」里填写接口地址和模型');
    const today = isValidDate(body.today) ? body.today : localDate();
    try {
      const raw = await parseOrderText({ baseUrl: cfg.baseUrl, apiKey: cfg.apiKey, model: cfg.model, text, today });
      const drafts = raw.map((x) => normalizeOrderDraft(x, today)).filter(Boolean).slice(0, 30);
      return sendJson(res, 200, { drafts, count: drafts.length });
    } catch (err) {
      if (err instanceof AIError) return sendJson(res, err.status || 502, { error: err.message });
      throw err;
    }
  }

  if (seg[0] === 'api' && seg[1] === 'poses' && seg[3] === 'ai-tag' && method === 'POST' && seg.length === 4) {
    const id = Number(seg[2]);
    if (!Number.isInteger(id)) throw new HttpError(400, '动作编号不正确');
    try {
      const result = await aiTagPose(id);
      return sendJson(res, 200, result);
    } catch (err) {
      if (err instanceof AIError) return sendJson(res, err.status || 502, { error: err.message });
      throw err;
    }
  }

  /* ---- 套餐 ---- */
  if (pathname === '/api/packages' && method === 'POST') {
    const body = await readJson(req);
    const d = validatePackagePayload(body);
    const ts = nowIso();
    if (!d.sortOrder) {
      const max = store().db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM packages').get().m || 0;
      d.sortOrder = max + 1;
    }
    const info = store().db.prepare('INSERT INTO packages(name, price_cents, duration_min, description, active, sort_order, created_at) VALUES(?,?,?,?,?,?,?)').run(
      d.name, d.priceCents, d.durationMin, d.description, d.active, d.sortOrder, ts,
    );
    return sendJson(res, 201, { package: getPackages().find((p) => p.id === Number(info.lastInsertRowid)) });
  }
  if (seg[0] === 'api' && seg[1] === 'packages' && seg.length === 3) {
    const id = Number(seg[2]);
    const existing = store().db.prepare('SELECT * FROM packages WHERE id = ?').get(id);
    if (!existing) throw new HttpError(404, '套餐不存在');
    if (method === 'PUT') {
      const body = await readJson(req);
      const cur = { ...existing, priceCents: existing.price_cents, durationMin: existing.duration_min, active: !!existing.active, sortOrder: existing.sort_order };
      const d = validatePackagePayload(body, cur);
      store().db.prepare('UPDATE packages SET name=?, price_cents=?, duration_min=?, description=?, active=?, sort_order=? WHERE id=?').run(
        d.name, d.priceCents, d.durationMin, d.description, d.active, d.sortOrder, id,
      );
      return sendJson(res, 200, { package: getPackages().find((p) => p.id === id) });
    }
    if (method === 'DELETE') {
      store().db.prepare('DELETE FROM packages WHERE id = ?').run(id);
      return sendJson(res, 200, { ok: true });
    }
  }

  /* ---- 排单 ---- */
  if (pathname === '/api/orders' && method === 'POST') {
    const body = await readJson(req);
    return sendJson(res, 201, { order: orderTransaction(() => createOrder(body)) });
  }
  if (seg[0] === 'api' && seg[1] === 'orders' && seg.length === 3) {
    const id = Number(seg[2]);
    if (method === 'PUT') {
      const body = await readJson(req);
      return sendJson(res, 200, { order: orderTransaction(() => updateOrder(id, body)) });
    }
    if (method === 'DELETE') {
      const existing = getOrder(id);
      if (!existing) throw new HttpError(404, '排单不存在');
      store().db.prepare('DELETE FROM orders WHERE id = ?').run(id);
      return sendJson(res, 200, { ok: true });
    }
    if (method === 'GET') {
      const order = getOrder(id);
      if (!order) throw new HttpError(404, '排单不存在');
      return sendJson(res, 200, { order });
    }
  }
  if (seg[0] === 'api' && seg[1] === 'orders' && seg[3] === 'status' && seg.length === 4 && method === 'PATCH') {
    const id = Number(seg[2]);
    const body = await readJson(req);
    if (!STATUSES.includes(body.status)) throw new HttpError(400, '订单状态不正确');
    const order = orderTransaction(() => {
      const existing = getOrder(id);
      if (!existing) throw new HttpError(404, '排单不存在');
      store().db.prepare('UPDATE orders SET status=?, updated_at=? WHERE id=?').run(body.status, nowIso(), id);
      return finishOrderChange(id, existing.status, body);
    });
    return sendJson(res, 200, { order });
  }
  if (seg[0] === 'api' && seg[1] === 'orders' && seg[3] === 'payments') {
    const id = Number(seg[2]);
    if (seg.length === 4 && method === 'POST') {
      const body = await readJson(req);
      return sendJson(res, 201, { order: addPayment(id, body) });
    }
    if (seg.length === 5 && method === 'DELETE') {
      const pid = Number(seg[4]);
      const pay = store().db.prepare('SELECT * FROM payments WHERE id = ? AND order_id = ?').get(pid, id);
      if (!pay) throw new HttpError(404, '收款记录不存在');
      store().db.prepare('DELETE FROM payments WHERE id = ?').run(pid);
      return sendJson(res, 200, { order: getOrder(id) });
    }
  }
  if (seg[0] === 'api' && seg[1] === 'orders' && seg[3] === 'poses' && seg.length === 4 && method === 'PUT') {
    const id = Number(seg[2]);
    const body = await readJson(req);
    return sendJson(res, 200, { order: updateOrderPoses(id, body) });
  }

  /* ---- 动作 ---- */
  if (pathname === '/api/poses/upload' && method === 'POST') {
    const limit = 30 * 1024 * 1024;
    const buf = await readBody(req, limit);
    if (!buf.length) throw new HttpError(400, '没有收到图片内容');
    const detected = detectImage(buf);
    if (!detected) throw new HttpError(415, '只支持 JPG、PNG、WebP、GIF、AVIF 图片');
    const kind = url.searchParams.get('kind') === 'work' ? 'work' : 'pose';
    const title = cleanStr(url.searchParams.get('title') || '', 80) || (kind === 'work' ? '未命名作品' : '未命名动作');
    let category = cleanStr(url.searchParams.get('category') || '其它', 20);
    if (!categories().includes(category)) category = '其它';
    let poseType = cleanStr(url.searchParams.get('poseType') || '其他', 20);
    if (!imageTypes().includes(poseType)) poseType = '其他';
    const tags = cleanTags(url.searchParams.get('tags') || '', 12);
    const exif = parseExifJson(url.searchParams.get('exif') || '{}');
    const roles = cleanRoles(url.searchParams.get('roles') || '', 8);
    const filename = `${Date.now().toString(36)}-${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}.${detected.ext}`;
    fs.writeFileSync(path.join(store().uploads, filename), buf);
    const ts = nowIso();
    const info = store().db.prepare('INSERT INTO poses(title, category, pose_type, tags, note, filename, thumb_filename, favorite, sample, kind, exif, roles, created_at, updated_at) VALUES(?,?,?,?,?,?,?,0,0,?,?,?,?,?)').run(
      title, category, poseType, JSON.stringify(tags), '', filename, '', kind, JSON.stringify(exif), JSON.stringify(roles), ts, ts,
    );
    return sendJson(res, 201, { pose: getPose(Number(info.lastInsertRowid)) });
  }
  if (seg[0] === 'api' && seg[1] === 'poses' && seg.length === 3 && method === 'PUT') {
    const id = Number(seg[2]);
    const existing = getPose(id);
    if (!existing) throw new HttpError(404, '动作不存在');
    const body = await readJson(req);
    const d = updatePoseFromBody(id, body, existing);
    store().db.prepare('UPDATE poses SET title=?, category=?, pose_type=?, tags=?, note=?, cue=?, favorite=?, deleted=?, roles=?, updated_at=? WHERE id=?').run(
      d.title, d.category, d.poseType, JSON.stringify(d.tags), d.note, JSON.stringify(d.cue), d.favorite, d.deleted, JSON.stringify(d.roles), nowIso(), id,
    );
    return sendJson(res, 200, { pose: getPose(id) });
  }
  if (seg[0] === 'api' && seg[1] === 'poses' && seg.length === 3 && method === 'DELETE') {
    const id = Number(seg[2]);
    const existing = getPose(id);
    if (!existing) throw new HttpError(404, '动作不存在');
    store().db.prepare('DELETE FROM poses WHERE id = ?').run(id);
    try { fs.rmSync(path.join(store().uploads, existing.filename), { force: true }); } catch { /* ignore */ }
    if (existing.thumbFilename) {
      try { fs.rmSync(path.join(store().uploads, existing.thumbFilename), { force: true }); } catch { /* ignore */ }
    }
    return sendJson(res, 200, { ok: true });
  }
  if (seg[0] === 'api' && seg[1] === 'poses' && seg[3] === 'thumb' && seg.length === 4 && method === 'POST') {
    const id = Number(seg[2]);
    const existing = getPose(id);
    if (!existing) throw new HttpError(404, '动作不存在');
    const buf = await readBody(req, 6 * 1024 * 1024);
    if (!buf.length) throw new HttpError(400, '没有收到缩略图内容');
    const detected = detectImage(buf);
    if (!detected || !['jpg', 'png', 'webp'].includes(detected.ext)) throw new HttpError(415, '缩略图格式不支持');
    if (existing.thumbFilename) {
      try { fs.rmSync(path.join(store().uploads, existing.thumbFilename), { force: true }); } catch { /* ignore */ }
    }
    const thumbFilename = `${id}-thumb-${Date.now().toString(36)}.${detected.ext}`;
    fs.writeFileSync(path.join(store().uploads, thumbFilename), buf);
    store().db.prepare('UPDATE poses SET thumb_filename=?, updated_at=? WHERE id=?').run(thumbFilename, nowIso(), id);
    return sendJson(res, 200, { pose: getPose(id) });
  }
  if (seg[0] === 'api' && seg[1] === 'poses' && seg[3] === 'collections' && seg.length === 4 && method === 'PUT') {
    const id = Number(seg[2]);
    const pose = getPose(id);
    if (!pose) throw new HttpError(404, '动作不存在');
    const body = await readJson(req);
    setPoseCollections(id, body);
    return sendJson(res, 200, { pose: getPose(id) });
  }

  /* ---- 动作集 ---- */
  if (pathname === '/api/collections' && method === 'POST') {
    const body = await readJson(req);
    const name = cleanStr(body.name, 40);
    if (!name) throw new HttpError(400, '请填写动作集名称');
    const dup = store().db.prepare('SELECT id FROM collections WHERE name = ?').get(name);
    if (dup) throw new HttpError(409, '已经有同名动作集了');
    const info = store().db.prepare('INSERT INTO collections(name, description, created_at) VALUES(?,?,?)').run(name, cleanStr(body.description, 200), nowIso());
    return sendJson(res, 201, { collection: getCollections().find((c) => c.id === Number(info.lastInsertRowid)) });
  }
  if (seg[0] === 'api' && seg[1] === 'collections' && seg.length === 3) {
    const id = Number(seg[2]);
    const existing = getCollections().find((c) => c.id === id);
    if (!existing) throw new HttpError(404, '动作集不存在');
    if (method === 'PUT') {
      const body = await readJson(req);
      const name = cleanStr(body.name !== undefined ? body.name : existing.name, 40);
      if (!name) throw new HttpError(400, '请填写动作集名称');
      const dup = store().db.prepare('SELECT id FROM collections WHERE name = ? AND id <> ?').get(name, id);
      if (dup) throw new HttpError(409, '已经有同名动作集了');
      store().db.prepare('UPDATE collections SET name=?, description=? WHERE id=?').run(name, cleanStr(body.description !== undefined ? body.description : existing.description, 200), id);
      return sendJson(res, 200, { collection: getCollections().find((c) => c.id === id) });
    }
    if (method === 'DELETE') {
      store().db.prepare('DELETE FROM collections WHERE id = ?').run(id);
      return sendJson(res, 200, { ok: true });
    }
  }
  if (seg[0] === 'api' && seg[1] === 'collections' && seg[3] === 'poses' && seg.length === 4 && method === 'PUT') {
    const id = Number(seg[2]);
    const col = getCollections().find((c) => c.id === id);
    if (!col) throw new HttpError(404, '动作集不存在');
    const body = await readJson(req);
    const raw = Array.isArray(body.poseIds) ? body.poseIds : [];
    const ids = [...new Set(raw.map(Number).filter((n) => Number.isInteger(n)))];
    const ts = nowIso();
    store().db.prepare('DELETE FROM collection_poses WHERE collection_id = ?').run(id);
    const exists = store().db.prepare('SELECT id FROM poses WHERE id = ?');
    const ins = store().db.prepare('INSERT OR IGNORE INTO collection_poses(collection_id, pose_id, added_at) VALUES(?,?,?)');
    for (const pid of ids) if (exists.get(pid)) ins.run(id, pid, ts);
    return sendJson(res, 200, { collection: getCollections().find((c) => c.id === id) });
  }

  /* ---- 备份 ---- */
  if (pathname === '/api/backup' && method === 'GET') {
    const { tmpZip, cleanup, downloadName } = buildBackupZip();
    const stat = fs.statSync(tmpZip);
    res.writeHead(200, {
      'Content-Type': 'application/zip',
      'Content-Length': stat.size,
      'Content-Disposition': `attachment; filename="${downloadName}"`,
      'Cache-Control': 'no-store',
    });
    const stream = fs.createReadStream(tmpZip);
    stream.on('close', cleanup);
    stream.on('error', () => res.destroy());
    stream.pipe(res);
    return;
  }

  throw new HttpError(404, '接口不存在');
}

/**
 * 手机 App 运行在 http://app.local 本地页面里（或开发时的 localhost），
 * 通过跨域请求访问电脑端 API。只放行这些可信来源，避免任意网页读取本机数据。
 */
function isAllowedCorsOrigin(origin) {
  if (!origin) return false;
  if (origin === 'http://app.local' || origin === 'https://app.local') return true;
  const extra = String(process.env.STUDIO_CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (extra.includes(origin)) return true;
  try {
    const u = new URL(origin);
    return (u.protocol === 'http:' || u.protocol === 'https:') && ['localhost', '127.0.0.1', '[::1]', '::1'].includes(u.hostname);
  } catch {
    return false;
  }
}

async function handleRequest(req, res) {
  let url;
  let pathname = '';
  let method = 'GET';
  try {
    url = new URL(req.url || '/', 'http://localhost');
    if (store().id === 'makeup') url.pathname = url.pathname.slice('/makeup'.length);
    pathname = decodeURIComponent(url.pathname);
    method = req.method || 'GET';

    const origin = req.headers.origin;
    if (origin && isAllowedCorsOrigin(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.setHeader('Access-Control-Allow-Private-Network', 'true');
      res.setHeader('Access-Control-Max-Age', '86400');
    }
    if (method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (pathname.startsWith('/api/')) {
      return await handleApi(req, res, url);
    }
    if (method !== 'GET' && method !== 'HEAD') return sendJson(res, 405, { error: '不支持的请求方法' });

    if (pathname === '/' || pathname === '/index.html') {
      return serveFile(req, res, path.join(PUBLIC_DIR, 'index.html'), { cache: 'no-store' });
    }
    if (pathname === '/favicon.ico') {
      return serveFile(req, res, path.join(PUBLIC_DIR, 'icons', 'favicon.ico'), { cache: 'public, max-age=86400' });
    }
    if (pathname.startsWith('/uploads/')) {
      const rel = pathname.slice('/uploads/'.length);
      if (!/^[A-Za-z0-9._-]+$/.test(rel)) return sendJson(res, 404, { error: '文件不存在' });
      return serveFile(req, res, path.join(store().uploads, rel), { cache: 'public, max-age=31536000, immutable' });
    }
    const target = safeJoin(PUBLIC_DIR, pathname.slice(1));
    if (target && fs.existsSync(target) && fs.statSync(target).isFile()) {
      const ext = path.extname(target).toLowerCase();
      const cache = ext === '.html' ? 'no-store' : 'no-cache';
      return serveFile(req, res, target, { cache });
    }
    return sendJson(res, 404, { error: '页面不存在' });
  } catch (err) {
    if (res.headersSent) {
      try { res.end(); } catch { /* ignore */ }
      return;
    }
    if (err instanceof HttpError) {
      return sendJson(res, err.status, { error: err.message });
    }
    console.error(`[error] ${method} ${pathname}:`, err);
    return sendJson(res, 500, { error: '服务器开小差了：' + (err?.message || '未知错误') });
  }
}

/* ------------------------------------------------------------------ */
/* 启动                                                                */
/* ------------------------------------------------------------------ */

export async function startServer({ port = 3777, dataDir: customDataDir = '' } = {}) {
  const dir = customDataDir || process.env.STUDIO_DATA_DIR || path.join(__dirname, 'data');
  const makeEntry = (id, dir) => ({ id, dir, uploads: path.join(dir, 'uploads'), db: null });
  const boards = { photo: makeEntry('photo', dir), makeup: makeEntry('makeup', path.join(dir, 'makeup')) };
  for (const entry of Object.values(boards)) entry.boards = boards;

  const handler = (req, res) => {
    const makeup = /^\/makeup\/(?:api|uploads)\//.test(req.url || '');
    const entry = boards[makeup ? 'makeup' : 'photo'];
    storeContext.run(entry, () => handleRequest(req, res));
  };
  let server = null;
  let actualPort = port;
  let lastErr = null;
  for (let p = port; p < port + 30; p++) {
    try {
      await new Promise((resolve, reject) => {
        const s = http.createServer(handler);
        const onError = (err) => { s.removeListener('listening', onOk); reject(err); };
        const onOk = () => { s.removeListener('error', onError); server = s; resolve(); };
        s.once('error', onError);
        s.once('listening', onOk);
        s.listen(p, '0.0.0.0');
      });
      actualPort = p;
      lastErr = null;
      break;
    } catch (err) {
      lastErr = err;
      if (err?.code !== 'EADDRINUSE') throw err;
    }
  }
  if (!server) throw lastErr || new Error('没有可用的端口');
  actualPort = server.address().port;
  for (const entry of Object.values(boards)) entry.port = actualPort;
  serverStores.set(server, boards);
  server.on('error', (err) => console.error('[server]', err.message));
  return { server, port: actualPort, dataDir: dir };
}

/** 优雅停止：关闭 HTTP 服务并做一次 WAL 检查点，让数据文件夹更干净 */
export function shutdownServer(server) {
  try {
    if (server) server.close();
  } catch {
    /* ignore */
  }
  try {
    for (const entry of Object.values(serverStores.get(server) || {})) {
      if (entry.db) {
        entry.db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
        entry.db.close();
        entry.db = null;
      }
    }
  } catch {
    /* ignore */
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const wantedPort = Number(process.env.PORT) || 3777;
  startServer({ port: wantedPort, dataDir: process.env.STUDIO_DATA_DIR }).then(({ port, dataDir: dir }) => {
    console.log('');
    console.log('  Gato · 摄影工作台 已启动');
    console.log(`  电脑访问：http://127.0.0.1:${port}`);
    const info = getInfo();
    for (const u of info.lanUrls) console.log(`  手机访问：${u}  （手机与电脑连接同一 Wi-Fi）`);
    console.log(`  数据目录：${dir}`);
    console.log('  关闭本窗口即可停止服务。');
    console.log('');
  }).catch((err) => {
    console.error('启动失败：', err);
    process.exit(1);
  });
}
