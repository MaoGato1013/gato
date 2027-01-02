/* ==========================================================================
   Gato · 手机离线数据层（供 Android App / 离线 PWA 使用）
   - 所有数据（排单、收款、套餐、动作、图片、动作集）默认保存在手机 IndexedDB
   - 每次操作先在本地完成，再排进队列；能连上电脑时自动把队列推给电脑并拉取最新数据
   - 电脑端 /api 保持原样，手机端通过同一套 API 同步
   ========================================================================== */
(function () {
  'use strict';

  var DEFAULT_CATEGORIES = ['古风', 'Cos', '日系', '居家', '户外', '街拍', '棚拍', '情侣', '儿童', '商业', '其它'];
  var DEFAULT_POSE_TYPES = ['站姿', '坐姿', '蹲姿', '躺姿', '回眸', '手部', '双人', '全身', '半身', '特写', '动态', '其他'];
  var DB_NAME = 'shiguang-mobile';
  var DB_VERSION = 1;
  var PLACEHOLDER =
    'data:image/svg+xml;charset=UTF-8,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="750" viewBox="0 0 600 750"><rect width="600" height="750" fill="#e9e0d1"/><g fill="none" stroke="#b7a993" stroke-width="14" stroke-linecap="round" stroke-linejoin="round" transform="translate(170 270) scale(10.8)"><circle cx="12" cy="12" r="10"/><path d="m14.31 8 5.74 9.94"/><path d="M9.69 8h11.48"/><path d="m7.38 12 5.74-9.94"/><path d="M9.69 16 3.95 6.06"/><path d="M14.31 16H2.83"/><path d="m16.62 12-5.74 9.94"/></g><text x="300" y="470" text-anchor="middle" font-family="sans-serif" font-size="24" fill="#a69780">图片只保存在电脑上，连上后会自动下载</text></svg>',
    );

  /* ------------------------------ 状态 ------------------------------ */
  var workspace = 'photo';
  var makeupStyles = [];
  var makeupColors = [];
  var writes = Promise.resolve();
  var revision = 0;
  var pendingImages = null;
  var db = null;
  function storeKey(key, board = workspace) {
    return board === 'makeup' ? 'makeup/' + key : key;
  }
  var snapshot = null;
  var queue = [];
  var config = { serverUrl: '', tempSeq: 0, lastSyncAt: 0 };
  var idMap = emptyIdMap();
  var imageKeySet = new Set();
  var urlPromises = new Map();
  var urlValues = new Map();
  var hooks = {};
  var mode = 'unknown';
  var syncing = false;
  var syncPromise = null;
  var syncTimer = null;
  var syncDebounce = null;
  var lastError = '';
  var lastConflictCount = 0;
  var backingUp = false;
  var pendingImport = null;

  /* ------------------------------ 小工具 ------------------------------ */
  function emptyIdMap() {
    return { order: {}, pose: {}, collection: {}, package: {}, payment: {} };
  }
  function clone(x) {
    return x === undefined ? undefined : JSON.parse(JSON.stringify(x));
  }
  function cleanStr(v, max) {
    return String(v == null ? '' : v).replace(/\u0000/g, '').trim().slice(0, max || 200);
  }
  function toCents(v) {
    var n = Number(v);
    return Number.isFinite(n) ? Math.round(n) : 0;
  }
  function cleanTags(input, max) {
    var arr = input;
    if (typeof arr === 'string') arr = arr.split(/[，,、;；\n#]+/);
    if (!Array.isArray(arr)) return [];
    var out = [];
    var seen = {};
    for (var i = 0; i < arr.length; i++) {
      var tag = String(arr[i] == null ? '' : arr[i]).replace(/^#+/, '').trim().replace(/\s+/g, '');
      if (!tag) continue;
      if (tag.length > 12) tag = tag.slice(0, 12);
      if (seen[tag]) continue;
      seen[tag] = true;
      out.push(tag);
      if (out.length >= (max || 12)) break;
    }
    return out;
  }
  function emptyCue() {
    return { body: '', hand: '', gaze: '', camera: '' };
  }
  function normalizeCue(input) {
    var c = input;
    if (typeof c === 'string') {
      var text = c.trim();
      if (!text) c = {};
      else {
        try { c = JSON.parse(text); } catch (e) { c = {}; }
      }
    }
    if (!c || typeof c !== 'object' || Array.isArray(c)) c = {};
    var pick = function (v) { return cleanStr(v, 90).replace(/\s+/g, ' '); };
    return {
      body: pick(c.body != null ? c.body : c.pose != null ? c.pose : c.posture),
      hand: pick(c.hand != null ? c.hand : c.hands != null ? c.hands : c.prop != null ? c.prop : c.props),
      gaze: pick(c.gaze != null ? c.gaze : c.eyes != null ? c.eyes : c.expression != null ? c.expression : c.look),
      camera: pick(c.camera != null ? c.camera : c.shot != null ? c.shot : c.cameraHint != null ? c.cameraHint : c.camera_hint),
    };
  }
  function nowIso() {
    return new Date().toISOString();
  }
  function localDate(d) {
    var x = d || new Date();
    var p = function (n) { return String(n).padStart(2, '0'); };
    return x.getFullYear() + '-' + p(x.getMonth() + 1) + '-' + p(x.getDate());
  }
  function freshSnapshot(board = workspace) {
    return {
      settings: { studio_name: 'Gato', ai_enabled: false, ai_base_url: '', ai_model: '', ai_key_set: false, ai_key_hint: '' },
      packages: [],
      orders: [],
      poses: [],
      collections: [],
      categories: (board === 'makeup' ? makeupStyles : DEFAULT_CATEGORIES).slice(),
      poseTypes: (board === 'makeup' ? makeupColors : DEFAULT_POSE_TYPES).slice(),
    };
  }
  function mobileInfo() {
    return { app: 'shiguang-studio', version: '2.12.0', localUrl: '', lanUrls: [], dataDir: '', platform: 'android', mobile: true };
  }

  /* ------------------------------ IndexedDB ------------------------------ */
  function openDb() {
    return new Promise(function (resolve, reject) {
      var req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function () {
        var d = req.result;
        if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
        if (!d.objectStoreNames.contains('images')) d.createObjectStore('images');
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('无法打开本地数据库')); };
    });
  }
  function idbGet(store, key, board = workspace) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction(store, 'readonly');
      var r = tx.objectStore(store).get(storeKey(key, board));
      r.onsuccess = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error); };
    });
  }
  function idbPut(store, key, value) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).put(value, storeKey(key));
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { reject(tx.error || new Error('本地数据保存失败')); };
      tx.onabort = function () { reject(tx.error || new Error('本地数据保存失败')); };
    });
  }
  function idbDelete(store, key) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).delete(storeKey(key));
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { reject(tx.error); };
    });
  }
  /* ------------------------------ 图片缓存 / ObjectURL ------------------------------ */
  function invalidateImage(key) {
    var old = urlValues.get(key);
    if (old) {
      try { URL.revokeObjectURL(old); } catch (e) { /* ignore */ }
      urlValues.delete(key);
    }
    urlPromises.delete(key);
  }
  function urlForKey(key) {
    if (!key) return Promise.resolve('');
    if (urlPromises.has(key)) return urlPromises.get(key);
    var p = idbGet('images', key)
      .then(function (rec) {
        if (!rec || !rec.blob) return '';
        var u = URL.createObjectURL(rec.blob);
        urlValues.set(key, u);
        return u;
      })
      .catch(function () { return ''; });
    urlPromises.set(key, p);
    return p;
  }
  async function storeImage(key, blob) {
    if (pendingImages) { pendingImages.set(key, blob); return; }
    invalidateImage(key);
    await idbPut('images', key, { blob: blob });
    imageKeySet.add(key);
  }
  async function removeImage(key) {
    if (pendingImages) { pendingImages.set(key, null); return; }
    invalidateImage(key);
    imageKeySet.delete(key);
    try { await idbDelete('images', key); } catch (e) { /* ignore */ }
  }

  /* ------------------------------ 快照物化 ------------------------------ */
  async function materialize(snap) {
    var s = snap || snapshot;
    var poses = await Promise.all(
      s.poses.map(async function (p) {
        var local = !!p._local;
        var origKey = local ? 'local/' + p.id + '/orig' : 'srv/' + p.filename;
        var thumbKey = local ? 'local/' + p.id + '/thumb' : 'srv/' + (p.thumbFilename || p.filename);
        var orig = await urlForKey(origKey);
        var thumb = await urlForKey(thumbKey);
        var out = clone(p);
        out.url = orig || PLACEHOLDER;
        out.thumbUrl = thumb || orig || PLACEHOLDER;
        return out;
      }),
    );
    return {
      workspace,
      otherBusySlots: await otherBusySlots(),
      settings: clone(s.settings || {}),
      info: mobileInfo(),
      packages: clone(s.packages || []),
      orders: clone(s.orders || []),
      poses: poses,
      collections: clone(s.collections || []),
      categories: (s.categories && s.categories.length ? s.categories : DEFAULT_CATEGORIES).slice(),
      poseTypes: (s.poseTypes && s.poseTypes.length ? s.poseTypes : DEFAULT_POSE_TYPES).slice(),
    };
  }

  /* ------------------------------ 持久化 ------------------------------ */
  async function saveSnapshot() {
    await idbPut('kv', 'snapshot', snapshot);
  }
  async function saveOutbox() {
    await idbPut('kv', 'outbox', { queue: queue, idMap: idMap });
  }
  async function saveConfig() {
    await idbPut('kv', 'config', config);
  }
  async function commitState() {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(['kv', 'images'], 'readwrite');
      const kv = tx.objectStore('kv');
      const images = tx.objectStore('images');
      const current = kv.get(storeKey('revision'));
      let stale = false;
      current.onsuccess = () => {
        if ((current.result || 0) !== revision) { stale = true; tx.abort(); return; }
        for (const [key, blob] of pendingImages || []) {
          if (blob) images.put({blob}, storeKey(key));
          else images.delete(storeKey(key));
        }
        kv.put(snapshot, storeKey('snapshot'));
        kv.put({ queue, idMap }, storeKey('outbox'));
        kv.put(config, storeKey('config'));
        kv.put(revision + 1, storeKey('revision'));
      };
      tx.oncomplete = () => {
        revision++;
        for (const [key, blob] of pendingImages || []) {
          invalidateImage(key);
          if (blob) imageKeySet.add(key); else imageKeySet.delete(key);
        }
        resolve();
      };
      tx.onabort = () => reject(stale ? new Error('此板块已在其他窗口更新，请重新打开表单后保存') : tx.error || new Error('本地保存失败'));
    });
  }
  function nextTempId() {
    config.tempSeq = (config.tempSeq || 0) - 1;
    return config.tempSeq;
  }

  /* ------------------------------ 状态广播 ------------------------------ */
  function getStatus() {
    return {
      mode: mode,
      pending: queue.length,
      syncing: syncing,
      lastSyncAt: config.lastSyncAt || 0,
      serverUrl: config.serverUrl || '',
      lastError: lastError || '',
      lastConflictCount: lastConflictCount || 0,
      source: 'device',
    };
  }
  function emitStatus() {
    if (hooks.onStatus) {
      try { hooks.onStatus(getStatus()); } catch (e) { /* ignore */ }
    }
  }

  /* ------------------------------ 网络请求 ------------------------------ */
  class NetError extends Error {
    constructor(message) {
      super(message || '连不上电脑');
      this.name = 'NetError';
      this.network = true;
    }
  }
  class OpError extends Error {
    constructor(status, message) {
      super(message || '请求失败');
      this.name = 'OpError';
      this.status = status;
    }
  }
  class SkipOp extends Error {
    constructor() {
      super('skip');
      this.name = 'SkipOp';
    }
  }

  async function serverRequest(path, opts) {
    opts = opts || {};
    var method = opts.method || 'GET';
    var headers = Object.assign({}, opts.headers || {});
    var body = opts.body;
    var init = { method: method, headers: headers, signal: null };
    if (body !== undefined && body !== null) {
      if (typeof Blob !== 'undefined' && body instanceof Blob) {
        init.body = body;
        if (!headers['Content-Type']) headers['Content-Type'] = body.type || 'application/octet-stream';
      } else if (typeof body === 'string') {
        init.body = body;
        if (!headers['Content-Type']) headers['Content-Type'] = 'application/json';
      } else {
        init.body = JSON.stringify(body);
        if (!headers['Content-Type']) headers['Content-Type'] = 'application/json';
      }
    }
    var ctl = null;
    var timer = null;
    try {
      ctl = new AbortController();
      init.signal = ctl.signal;
      timer = setTimeout(function () { try { ctl.abort(); } catch (e) { /* ignore */ } }, opts.timeout || 15000);
    } catch (e) { /* ignore */ }
    var res;
    try {
      res = await fetch(config.serverUrl + path, init);
    } catch (e) {
      if (timer) clearTimeout(timer);
      if (e && e.name === 'AbortError') throw new NetError('连接电脑超时');
      throw new NetError('连不上电脑');
    }
    if (timer) clearTimeout(timer);
    var text = '';
    try { text = await res.text(); } catch (e) { throw new NetError('读取电脑返回内容失败'); }
    var data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
    if (!res.ok) {
      throw new OpError(res.status, (data && data.error) || '电脑端返回错误（' + res.status + '）');
    }
    return data;
  }

  async function fetchBlob(url, timeout) {
    var ctl = null;
    var timer = null;
    try {
      ctl = new AbortController();
      timer = setTimeout(function () { try { ctl.abort(); } catch (e) { /* ignore */ } }, timeout || 20000);
      var res = await fetch(url, { signal: ctl.signal });
      if (!res.ok) return null;
      var blob = await res.blob();
      return blob && blob.size > 0 ? blob : null;
    } catch (e) {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /* ------------------------------ 服务端快照 / 图片缓存 ------------------------------ */
  function normalizeServerSnapshot(boot) {
    var poses = (boot.poses || []).map(function (p) {
      var out = clone(p);
      delete out.url;
      delete out.thumbUrl;
      out._local = false;
      return out;
    });
    return {
      settings: clone(boot.settings || {}),
      packages: clone(boot.packages || []),
      orders: clone(boot.orders || []),
      poses: poses,
      collections: clone(boot.collections || []),
      categories: boot.categories && boot.categories.length ? boot.categories.slice() : DEFAULT_CATEGORIES.slice(),
      poseTypes: boot.poseTypes && boot.poseTypes.length ? boot.poseTypes.slice() : DEFAULT_POSE_TYPES.slice(),
    };
  }

  async function ensureImages(snap) {
    var needed = new Map();
    for (var i = 0; i < snap.poses.length; i++) {
      var p = snap.poses[i];
      if (p._local || !p.filename) continue;
      needed.set(p.filename, 'srv/' + p.filename);
      var tf = p.thumbFilename || p.filename;
      needed.set(tf, 'srv/' + tf);
    }
    var todo = [];
    needed.forEach(function (key, filename) {
      if (!imageKeySet.has(key)) todo.push({ filename: filename, key: key });
    });
    if (!todo.length) return;
    var idx = 0;
    var workers = [];
    var limit = 3;
    for (var w = 0; w < Math.min(limit, todo.length); w++) {
      workers.push(
        (async function () {
          while (idx < todo.length) {
            var item = todo[idx++];
            if (imageKeySet.has(item.key)) continue;
            var blob = await fetchBlob(config.serverUrl + '/uploads/' + encodeURIComponent(item.filename), 25000);
            if (blob) {
              try {
                await idbPut('images', item.key, { blob: blob });
                imageKeySet.add(item.key);
              } catch (e) { /* 存储空间不足时跳过 */ }
            }
          }
        })(),
      );
    }
    await Promise.all(workers);
  }

  async function pruneImages(snap) {
    var keep = new Set();
    for (var i = 0; i < snap.poses.length; i++) {
      var p = snap.poses[i];
      if (p._local) {
        keep.add('local/' + p.id + '/orig');
        keep.add('local/' + p.id + '/thumb');
      } else if (p.filename) {
        keep.add('srv/' + p.filename);
        keep.add('srv/' + (p.thumbFilename || p.filename));
      }
    }
    var keys = Array.from(imageKeySet);
    for (var k = 0; k < keys.length; k++) {
      var key = keys[k];
      if (!keep.has(key)) await removeImage(key);
    }
  }

  /* ------------------------------ 本地数据查找 ------------------------------ */
  function findOrder(id) {
    for (var i = 0; i < snapshot.orders.length; i++) if (snapshot.orders[i].id === Number(id)) return snapshot.orders[i];
    return null;
  }
  function findPackage(id) {
    for (var i = 0; i < snapshot.packages.length; i++) if (snapshot.packages[i].id === Number(id)) return snapshot.packages[i];
    return null;
  }
  function findPose(id) {
    for (var i = 0; i < snapshot.poses.length; i++) if (snapshot.poses[i].id === Number(id)) return snapshot.poses[i];
    return null;
  }
  function findCollection(id) {
    for (var i = 0; i < snapshot.collections.length; i++) if (snapshot.collections[i].id === Number(id)) return snapshot.collections[i];
    return null;
  }
  function recalcOrder(o) {
    var paid = 0;
    for (var i = 0; i < o.payments.length; i++) paid += o.payments[i].amountCents;
    o.paidCents = paid;
    o.balanceCents = o.totalCents - paid;
  }
  function orderOut(o) {
    recalcOrder(o);
    return clone(o);
  }
  function cleanRoleList(input, max) {
    var arr = input;
    if (typeof arr === 'string') arr = arr.split(/[，,、/|;；\n]+/);
    if (!Array.isArray(arr)) return [];
    var out = [];
    var seen = {};
    for (var i = 0; i < arr.length; i++) {
      var role = String(arr[i] == null ? '' : arr[i]).replace(/^#+/, '').trim().replace(/\s+/g, ' ');
      if (!role) continue;
      if (role.length > 30) role = role.slice(0, 30);
      if (seen[role.toLowerCase()]) continue;
      seen[role.toLowerCase()] = true;
      out.push(role);
      if (out.length >= (max || 8)) break;
    }
    return out;
  }
  function cleanOrderPayload(body, existing) {
    var b = body || {};
    var pick = function (key, fallback) { return b[key] !== undefined ? b[key] : fallback; };
    var clientName = cleanStr(pick('clientName', existing ? existing.clientName : ''), 60);
    if (!clientName) throw new Error('请填写客户称呼');
    var date = cleanStr(pick('date', existing ? existing.date : ''), 10);
    var startTime = cleanStr(pick('startTime', existing ? existing.startTime : '10:00'), 5);
    var endTime = cleanStr(pick('endTime', existing ? existing.endTime : '11:30'), 5);
    if (!date || !startTime || !endTime) throw new Error('请填写完整的拍摄日期与时间');
    if (endTime <= startTime) throw new Error('结束时间需要晚于开始时间');
    var timeFuzzyRaw = cleanStr(pick('timeFuzzy', existing ? existing.timeFuzzy : ''), 20);
    var timeFuzzy = ['上午', '中午', '下午', '晚上', '全天'].indexOf(timeFuzzyRaw) >= 0 || /^\d{2}:\d{2}[–-]\d{2}:\d{2}$/.test(timeFuzzyRaw) ? timeFuzzyRaw : '';
    var orderType = pick('orderType', existing ? existing.orderType : 'portrait') === 'event' ? 'event' : 'portrait';
    var status = cleanStr(pick('status', existing ? existing.status : 'pending'), 20);
    if (['pending', 'confirmed', 'shot', 'editing', 'delivered', 'cancelled'].indexOf(status) < 0) status = 'pending';
    var packageId = pick('packageId', existing ? existing.packageId : null);
    packageId = packageId === '' || packageId === undefined ? null : packageId === null ? null : Number(packageId);
    var packageName = cleanStr(pick('packageName', existing ? existing.packageName : ''), 80);
    var pkg = packageId !== null ? findPackage(packageId) : null;
    if (!packageName && pkg) packageName = pkg.name;
    var totalCents = b.totalCents !== undefined ? toCents(b.totalCents) : existing ? existing.totalCents : pkg ? pkg.priceCents : 0;
    if (totalCents < 0) throw new Error('订单金额不正确');
    const schedule = hooks.normalizeSchedule(startTime, endTime, workspace === 'photo' ? pick('extraSlots', existing?.extraSlots || []) : []);
    return {
      clientName: clientName,
      phone: cleanStr(pick('phone', existing ? existing.phone : ''), 60),
      wechat: cleanStr(pick('wechat', existing ? existing.wechat : ''), 60),
      date: date,
      ...schedule,
      timeFuzzy: schedule.extraSlots.length ? '' : timeFuzzy,
      orderType: orderType,
      location: cleanStr(pick('location', existing ? existing.location : ''), 200),
      packageId: packageId,
      packageName: packageName,
      status: status,
      totalCents: totalCents,
      notes: cleanStr(pick('notes', existing ? existing.notes : ''), 3000),
      roles: cleanRoleList(pick('roles', existing && existing.roles ? existing.roles : []), 8),
      activity: cleanStr(pick('activity', existing ? existing.activity : ''), 80),
    };
  }

  /* ------------------------------ 本地操作（离线 mini 后端） ------------------------------ */
  function queueOp(op) {
    queue.push(op);
  }

  function addPaymentLocal(order, data, isOrderDeposit) {
    var type = cleanStr(data.type || (isOrderDeposit ? 'deposit' : 'deposit'), 20);
    if (['deposit', 'balance', 'other'].indexOf(type) < 0) type = 'other';
    var amountCents = toCents(data.amountCents);
    if (amountCents <= 0) throw new Error('收款金额需要大于 0');
    var pid = nextTempId();
    var ts = nowIso();
    var payment = {
      id: pid,
      type: type,
      amountCents: amountCents,
      paidAt: cleanStr(data.paidAt || localDate(), 10),
      note: cleanStr(data.note || (isOrderDeposit ? '下单时记录的定金' : ''), 200),
      createdAt: ts,
    };
    order.payments.push(payment);
    recalcOrder(order);
    queueOp({
      op: 'addPayment',
      orderId: order.id,
      tempPaymentId: pid,
      payload: { type: payment.type, amountCents: payment.amountCents, paidAt: payment.paidAt, note: payment.note },
    });
    return payment;
  }

  function finishOrderChange(order, from, body) {
    recalcOrder(order);
    if (workspace !== 'photo') return;
    const plan = hooks.photoTransition(order, from, order.status, body);
    if (!plan) return;
    if (plan.collect) {
      const payment = addPaymentLocal(order, { type: 'balance', amountCents: plan.collect, note: '交付时自动记入尾款' });
      plan.workflow.receiptId = payment.id;
    }
    if (plan.remove) order.payments = order.payments.filter(p => p.id !== plan.remove);
    order.workflow = plan.workflow;
    recalcOrder(order);
  }

  async function routeLocal(method, seg, u, body) {
    var now = nowIso();
    // ---- 设置 ----
    if (seg[1] === 'settings' && method === 'PUT') {
      if (body && body.studio_name !== undefined) {
        var name = cleanStr(body.studio_name, 40) || 'Gato';
        snapshot.settings.studio_name = name;
        queueOp({ op: 'updateSettings', payload: { studio_name: name } });
      }
      return { settings: clone(snapshot.settings) };
    }

    // ---- 排单 ----
    if (seg[1] === 'orders') {
      if (seg.length === 2 && method === 'POST') {
        var d = cleanOrderPayload(body, null);
        var oid = nextTempId();
        var order = Object.assign({ id: oid, createdAt: now, updatedAt: now, payments: [], paidCents: 0, balanceCents: d.totalCents, poseIds: [] }, d);
        snapshot.orders.push(order);
        queueOp({ op: 'createOrder', tempId: oid, payload: Object.assign({}, d) });
        var deposit = toCents(body && body.depositCents);
        if (deposit > 0) {
          addPaymentLocal(order, { type: 'deposit', amountCents: deposit, paidAt: (body && body.depositDate) || localDate(), note: '下单时记录的定金' }, true);
        }
        finishOrderChange(order, null, body);
        return { order: orderOut(order) };
      }
      if (seg.length === 3 && method === 'PUT') {
        var o = findOrder(seg[2]);
        if (!o) throw new Error('排单不存在');
        var upd = cleanOrderPayload(body, o);
        const priorStatus = o.status;
        Object.assign(o, upd);
        finishOrderChange(o, priorStatus, body);
        o.updatedAt = now;
        recalcOrder(o);
        queueOp({ op: 'updateOrder', orderId: o.id, payload: Object.assign({}, upd) });
        return { order: orderOut(o) };
      }
      if (seg.length === 3 && method === 'DELETE') {
        var delO = findOrder(seg[2]);
        if (!delO) throw new Error('排单不存在');
        snapshot.orders = snapshot.orders.filter(function (x) { return x !== delO; });
        queueOp({ op: 'deleteOrder', orderId: delO.id });
        return { ok: true };
      }
      if (seg.length === 4 && seg[3] === 'status' && method === 'PATCH') {
        var stO = findOrder(seg[2]);
        if (!stO) throw new Error('排单不存在');
        var st = cleanStr(body && body.status, 20);
        if (['pending', 'confirmed', 'shot', 'editing', 'delivered', 'cancelled'].indexOf(st) < 0) throw new Error('订单状态不正确');
        const priorStatus = stO.status;
        stO.status = st;
        finishOrderChange(stO, priorStatus, body);
        stO.updatedAt = now;
        queueOp({ op: 'setOrderStatus', orderId: stO.id, status: st });
        return { order: orderOut(stO) };
      }
      if (seg.length === 4 && seg[3] === 'payments' && method === 'POST') {
        var payO = findOrder(seg[2]);
        if (!payO) throw new Error('排单不存在');
        var payment = addPaymentLocal(payO, body || {}, false);
        payO.updatedAt = now;
        return { order: orderOut(payO) };
      }
      if (seg.length === 5 && seg[3] === 'payments' && method === 'DELETE') {
        var dpO = findOrder(seg[2]);
        if (!dpO) throw new Error('排单不存在');
        var pid = Number(seg[4]);
        var pi = dpO.payments.findIndex(function (p) { return p.id === pid; });
        if (pi < 0) throw new Error('收款记录不存在');
        dpO.payments.splice(pi, 1);
        recalcOrder(dpO);
        dpO.updatedAt = now;
        if (pid < 0) {
          // 如果这笔收款还没同步到电脑，直接把对应的待同步操作撤掉
          var qi = queue.findIndex(function (op) { return op.op === 'addPayment' && op.tempPaymentId === pid; });
          if (qi >= 0) {
            queue.splice(qi, 1);
          } else {
            queueOp({ op: 'deletePayment', orderId: dpO.id, paymentId: pid });
          }
        } else {
          queueOp({ op: 'deletePayment', orderId: dpO.id, paymentId: pid });
        }
        return { order: orderOut(dpO) };
      }
      if (seg.length === 4 && seg[3] === 'poses' && method === 'PUT') {
        var po = findOrder(seg[2]);
        if (!po) throw new Error('排单不存在');
        var raw = body && Array.isArray(body.poseIds) ? body.poseIds : [];
        var poseIds = [];
        raw.forEach(function (id) {
          var n = Number(id);
          if (!Number.isInteger(n)) return;
          if (findPose(n) && poseIds.indexOf(n) < 0) poseIds.push(n);
        });
        po.poseIds = poseIds;
        po.updatedAt = now;
        queueOp({ op: 'setOrderPoses', orderId: po.id, poseIds: poseIds.slice() });
        return { order: orderOut(po) };
      }
    }

    // ---- 套餐 ----
    if (seg[1] === 'packages') {
      if (seg.length === 2 && method === 'POST') {
        var b = body || {};
        var pname = cleanStr(b.name, 80);
        if (!pname) throw new Error('请填写套餐名称');
        var price = toCents(b.priceCents);
        var duration = Math.round(Number(b.durationMin) || 60);
        if (duration < 5) duration = 5;
        var maxSort = snapshot.packages.reduce(function (m, p) { return Math.max(m, p.sortOrder || 0); }, 0);
        var pkgId = nextTempId();
        var payloadPkg = { name: pname, priceCents: price, durationMin: duration, description: cleanStr(b.description, 500), active: b.active === undefined ? true : !!b.active, sortOrder: b.sortOrder || maxSort + 1 };
        var npkg = Object.assign({ id: pkgId, createdAt: now }, payloadPkg);
        snapshot.packages.push(npkg);
        queueOp({ op: 'createPackage', tempId: pkgId, payload: payloadPkg });
        return { package: clone(npkg) };
      }
      if (seg.length === 3 && (method === 'PUT' || method === 'DELETE')) {
        var pkg = findPackage(seg[2]);
        if (!pkg) throw new Error('套餐不存在');
        if (method === 'PUT') {
          var pb = body || {};
          var np = {
            name: cleanStr(pb.name !== undefined ? pb.name : pkg.name, 80) || pkg.name,
            priceCents: pb.priceCents !== undefined ? toCents(pb.priceCents) : pkg.priceCents,
            durationMin: pb.durationMin !== undefined ? Math.max(5, Math.round(Number(pb.durationMin) || 60)) : pkg.durationMin,
            description: pb.description !== undefined ? cleanStr(pb.description, 500) : pkg.description,
            active: pb.active !== undefined ? !!pb.active : pkg.active,
            sortOrder: pb.sortOrder !== undefined ? Number(pb.sortOrder) || 0 : pkg.sortOrder,
          };
          Object.assign(pkg, np);
          queueOp({ op: 'updatePackage', packageId: pkg.id, payload: np });
          return { package: clone(pkg) };
        }
        snapshot.packages = snapshot.packages.filter(function (x) { return x !== pkg; });
        snapshot.orders.forEach(function (o) { if (o.packageId === pkg.id) o.packageId = null; });
        queueOp({ op: 'deletePackage', packageId: pkg.id });
        return { ok: true };
      }
    }

    // ---- 动作 ----
    if (seg[1] === 'poses') {
      if (seg.length === 3 && seg[2] === 'upload' && method === 'POST') {
        if (!(body instanceof Blob)) throw new Error('没有收到图片文件');
        var qp = u.searchParams;
        var title = cleanStr(qp.get('title') || '', 80) || '未命名动作';
        var category = cleanStr(qp.get('category') || '其它', 20);
        if (snapshot.categories.indexOf(category) < 0) category = '其它';
        var poseType = cleanStr(qp.get('poseType') || '其他', 20);
        if (snapshot.poseTypes.indexOf(poseType) < 0) poseType = '其他';
        var tags = cleanTags(qp.get('tags') || '', 12);
        var kind = qp.get('kind') === 'work' ? 'work' : 'pose';
        var exif = {};
        try {
          var exifRaw = JSON.parse(qp.get('exif') || '{}');
          if (exifRaw && typeof exifRaw === 'object' && !Array.isArray(exifRaw)) exif = exifRaw;
        } catch (e) { exif = {}; }
        var roles = cleanRoleList(qp.get('roles') || '', 8);
        var newId = nextTempId();
        var origKey = 'local/' + newId + '/orig';
        await storeImage(origKey, body);
        var pose = {
          id: newId,
          _local: true,
          title: title,
          category: category,
          poseType: poseType,
          tags: tags,
          note: '',
          cue: emptyCue(),
          kind: kind,
          exif: exif,
          roles: roles,
          deleted: false,
          filename: '',
          thumbFilename: '',
          favorite: false,
          sample: false,
          collectionIds: [],
          createdAt: now,
          updatedAt: now,
        };
        snapshot.poses.unshift(pose);
        queueOp({
          op: 'uploadPose',
          tempId: newId,
          meta: { title: title, category: category, poseType: poseType, tags: tags, kind: kind, exif: exif, roles: roles },
          fileBlob: body,
          mime: body.type || 'image/jpeg',
        });
        return { pose: clone(pose) };
      }
      if (seg.length === 4 && seg[3] === 'thumb' && method === 'POST') {
        var tp = findPose(seg[2]);
        if (!tp) throw new Error('动作不存在');
        if (!(body instanceof Blob)) throw new Error('没有收到缩略图');
        if (tp.id < 0) {
          await storeImage('local/' + tp.id + '/thumb', body);
          var upOp = null;
          for (var i = queue.length - 1; i >= 0; i--) {
            if (queue[i].op === 'uploadPose' && queue[i].tempId === tp.id) { upOp = queue[i]; break; }
          }
          if (upOp) {
            upOp.thumbBlob = body;
            upOp.thumbMime = body.type || 'image/jpeg';
          }
          tp.updatedAt = now;
        }
        return { pose: clone(tp) };
      }
      if (seg.length === 3 && method === 'PUT') {
        var ep = findPose(seg[2]);
        if (!ep) throw new Error('动作不存在');
        var pb2 = body || {};
        var payloadPose = {};
        if (pb2.title !== undefined) payloadPose.title = cleanStr(pb2.title, 80) || '未命名动作';
        if (pb2.category !== undefined) payloadPose.category = snapshot.categories.indexOf(cleanStr(pb2.category, 20)) >= 0 ? cleanStr(pb2.category, 20) : '其它';
        if (pb2.poseType !== undefined) payloadPose.poseType = snapshot.poseTypes.indexOf(cleanStr(pb2.poseType, 20)) >= 0 ? cleanStr(pb2.poseType, 20) : '其他';
        if (pb2.tags !== undefined) payloadPose.tags = cleanTags(pb2.tags, 12);
        if (pb2.note !== undefined) payloadPose.note = cleanStr(pb2.note, 1000);
        if (pb2.cue !== undefined) payloadPose.cue = normalizeCue(pb2.cue);
        if (pb2.favorite !== undefined) payloadPose.favorite = !!pb2.favorite;
        if (pb2.deleted !== undefined) payloadPose.deleted = !!pb2.deleted;
        if (pb2.roles !== undefined) payloadPose.roles = cleanRoleList(pb2.roles, 8);
        Object.assign(ep, payloadPose);
        ep.updatedAt = now;
        queueOp({ op: 'updatePose', poseId: ep.id, payload: payloadPose });
        return { pose: clone(ep) };
      }
      if (seg.length === 3 && method === 'DELETE') {
        var dpose = findPose(seg[2]);
        if (!dpose) throw new Error('动作不存在');
        snapshot.poses = snapshot.poses.filter(function (x) { return x !== dpose; });
        snapshot.collections.forEach(function (c) { c.poseIds = (c.poseIds || []).filter(function (x) { return x !== dpose.id; }); });
        snapshot.orders.forEach(function (o) { o.poseIds = (o.poseIds || []).filter(function (x) { return x !== dpose.id; }); });
        if (dpose._local) {
          await removeImage('local/' + dpose.id + '/orig');
          await removeImage('local/' + dpose.id + '/thumb');
        }
        queueOp({ op: 'deletePose', poseId: dpose.id });
        return { ok: true };
      }
      if (seg.length === 4 && seg[3] === 'collections' && method === 'PUT') {
        var cp = findPose(seg[2]);
        if (!cp) throw new Error('动作不存在');
        var rawC = body && Array.isArray(body.collectionIds) ? body.collectionIds : [];
        var ids = [];
        rawC.forEach(function (id) {
          var n = Number(id);
          if (findCollection(n) && ids.indexOf(n) < 0) ids.push(n);
        });
        // 从所有动作集里移除该动作
        snapshot.collections.forEach(function (c) {
          c.poseIds = (c.poseIds || []).filter(function (x) { return x !== cp.id; });
        });
        ids.forEach(function (cid) {
          var col = findCollection(cid);
          if (col && col.poseIds.indexOf(cp.id) < 0) col.poseIds.push(cp.id);
        });
        cp.collectionIds = ids;
        cp.updatedAt = now;
        queueOp({ op: 'setPoseCollections', poseId: cp.id, collectionIds: ids.slice() });
        return { pose: clone(cp) };
      }
    }

    // ---- 动作集 ----
    if (seg[1] === 'collections') {
      if (seg.length === 2 && method === 'POST') {
        var cb = body || {};
        var cname = cleanStr(cb.name, 40);
        if (!cname) throw new Error('请填写动作集名称');
        if (snapshot.collections.some(function (c) { return c.name === cname; })) throw new Error('已经有同名动作集了');
        var cid = nextTempId();
        var nc = { id: cid, name: cname, description: cleanStr(cb.description, 200), poseIds: [], createdAt: now };
        snapshot.collections.push(nc);
        queueOp({ op: 'createCollection', tempId: cid, payload: { name: cname, description: nc.description } });
        return { collection: clone(nc) };
      }
      if (seg.length === 3 && (method === 'PUT' || method === 'DELETE')) {
        var col = findCollection(seg[2]);
        if (!col) throw new Error('动作集不存在');
        if (method === 'PUT') {
          var ub = body || {};
          var ncn = cleanStr(ub.name !== undefined ? ub.name : col.name, 40);
          if (!ncn) throw new Error('请填写动作集名称');
          if (snapshot.collections.some(function (c) { return c !== col && c.name === ncn; })) throw new Error('已经有同名动作集了');
          col.name = ncn;
          col.description = cleanStr(ub.description !== undefined ? ub.description : col.description, 200);
          queueOp({ op: 'updateCollection', collectionId: col.id, payload: { name: col.name, description: col.description } });
          return { collection: clone(col) };
        }
        snapshot.collections = snapshot.collections.filter(function (c) { return c !== col; });
        snapshot.poses.forEach(function (p) { p.collectionIds = (p.collectionIds || []).filter(function (x) { return x !== col.id; }); });
        queueOp({ op: 'deleteCollection', collectionId: col.id });
        return { ok: true };
      }
      if (seg.length === 4 && seg[3] === 'poses' && method === 'PUT') {
        var sc = findCollection(seg[2]);
        if (!sc) throw new Error('动作集不存在');
        var rawP = body && Array.isArray(body.poseIds) ? body.poseIds : [];
        var pids = [];
        rawP.forEach(function (id) {
          var n = Number(id);
          if (findPose(n) && pids.indexOf(n) < 0) pids.push(n);
        });
        sc.poseIds = pids;
        snapshot.poses.forEach(function (p) {
          var has = pids.indexOf(p.id) >= 0;
          var inC = (p.collectionIds || []).indexOf(sc.id) >= 0;
          if (has && !inC) p.collectionIds.push(sc.id);
          if (!has && inC) p.collectionIds = p.collectionIds.filter(function (x) { return x !== sc.id; });
        });
        queueOp({ op: 'setCollectionPoses', collectionId: sc.id, poseIds: pids.slice() });
        return { collection: clone(sc) };
      }
    }

    throw new Error('离线暂不支持这个操作');
  }

  async function localHandle(method, url, body) {
    var u;
    try {
      u = new URL(url, 'http://local');
    } catch (e) {
      throw new Error('请求地址不正确');
    }
    var seg = u.pathname.split('/').filter(Boolean).map(function (x) { return decodeURIComponent(x); });
    pendingImages = new Map();
    try {
      var result = await routeLocal(method, seg, u, body);
      await commitState();
      scheduleSync(300);
      return result;
    } catch (error) {
      await readWorkspace();
      throw error;
    } finally {
      pendingImages = null;
    }
  }

  /* ------------------------------ 同步：ID 映射 / 重放队列 ------------------------------ */
  function mapId(type, id) {
    if (id === null || id === undefined || id === '') return id;
    var n = Number(id);
    if (!(n < 0)) return n;
    var m = idMap[type] && idMap[type][n];
    return m === undefined ? null : m;
  }
  function mapIdList(type, arr) {
    var out = [];
    (arr || []).forEach(function (id) {
      var m = mapId(type, id);
      if (m !== null && m !== undefined && out.indexOf(m) < 0) out.push(m);
    });
    return out;
  }
  function requireId(type, id) {
    var m = mapId(type, id);
    if (m === null || m === undefined) throw new SkipOp();
    return m;
  }
  function mappedOrderPayload(payload) {
    var p = Object.assign({}, payload);
    if (p.packageId !== undefined && p.packageId !== null && p.packageId !== '') {
      var pid = mapId('package', p.packageId);
      p.packageId = pid === null ? null : pid;
    }
    return p;
  }

  function opToRequest(op) {
    switch (op.op) {
      case 'createOrder':
        return { url: '/api/orders', method: 'POST', body: mappedOrderPayload(op.payload) };
      case 'updateOrder':
        return { url: '/api/orders/' + requireId('order', op.orderId), method: 'PUT', body: mappedOrderPayload(op.payload) };
      case 'setOrderStatus':
        return { url: '/api/orders/' + requireId('order', op.orderId) + '/status', method: 'PATCH', body: { status: op.status } };
      case 'deleteOrder':
        return { url: '/api/orders/' + requireId('order', op.orderId), method: 'DELETE' };
      case 'addPayment':
        return { url: '/api/orders/' + requireId('order', op.orderId) + '/payments', method: 'POST', body: op.payload };
      case 'deletePayment':
        return { url: '/api/orders/' + requireId('order', op.orderId) + '/payments/' + requireId('payment', op.paymentId), method: 'DELETE' };
      case 'setOrderPoses':
        return { url: '/api/orders/' + requireId('order', op.orderId) + '/poses', method: 'PUT', body: { poseIds: mapIdList('pose', op.poseIds) } };
      case 'createPackage':
        return { url: '/api/packages', method: 'POST', body: op.payload };
      case 'updatePackage':
        return { url: '/api/packages/' + requireId('package', op.packageId), method: 'PUT', body: op.payload };
      case 'deletePackage':
        return { url: '/api/packages/' + requireId('package', op.packageId), method: 'DELETE' };
      case 'updatePose':
        return { url: '/api/poses/' + requireId('pose', op.poseId), method: 'PUT', body: op.payload };
      case 'deletePose':
        return { url: '/api/poses/' + requireId('pose', op.poseId), method: 'DELETE' };
      case 'setPoseCollections':
        return { url: '/api/poses/' + requireId('pose', op.poseId) + '/collections', method: 'PUT', body: { collectionIds: mapIdList('collection', op.collectionIds) } };
      case 'createCollection':
        return { url: '/api/collections', method: 'POST', body: op.payload };
      case 'updateCollection':
        return { url: '/api/collections/' + requireId('collection', op.collectionId), method: 'PUT', body: op.payload };
      case 'deleteCollection':
        return { url: '/api/collections/' + requireId('collection', op.collectionId), method: 'DELETE' };
      case 'setCollectionPoses':
        return { url: '/api/collections/' + requireId('collection', op.collectionId) + '/poses', method: 'PUT', body: { poseIds: mapIdList('pose', op.poseIds) } };
      case 'updateSettings':
        return { url: '/api/settings', method: 'PUT', body: op.payload };
      default:
        throw new SkipOp();
    }
  }

  async function sendUploadOp(op) {
    var meta = op.meta || {};
    var q = new URLSearchParams();
    q.set('title', meta.title || '未命名动作');
    q.set('category', meta.category || '其它');
    q.set('poseType', meta.poseType || '其他');
    q.set('tags', (meta.tags || []).join(','));
    q.set('kind', meta.kind === 'work' ? 'work' : 'pose');
    if (meta.exif && typeof meta.exif === 'object') q.set('exif', JSON.stringify(meta.exif));
    if (meta.roles && meta.roles.length) q.set('roles', meta.roles.join(','));
    var res = await serverRequest('/api/poses/upload?' + q.toString(), {
      method: 'POST',
      body: op.fileBlob,
      headers: { 'Content-Type': op.mime || (op.fileBlob && op.fileBlob.type) || 'image/jpeg' },
      timeout: 90000,
    });
    var realId = res && res.pose && res.pose.id;
    if (realId !== undefined) idMap.pose[op.tempId] = realId;
    if (realId !== undefined && op.thumbBlob) {
      try {
        await serverRequest('/api/poses/' + realId + '/thumb', {
          method: 'POST',
          body: op.thumbBlob,
          headers: { 'Content-Type': op.thumbMime || 'image/jpeg' },
          timeout: 45000,
        });
      } catch (e) {
        /* 缩略图失败不影响动作本身，下次同步或浏览时会用原图兜底 */
      }
    }
    return res;
  }

  async function sendOp(op) {
    if (op.op === 'uploadPose') return sendUploadOp(op);
    var req = opToRequest(op);
    var res = await serverRequest(req.url, { method: req.method, body: req.body, timeout: 30000 });
    if (op.op === 'createOrder') {
      if (res && res.order) idMap.order[op.tempId] = res.order.id;
    } else if (op.op === 'addPayment') {
      var payments = (res && res.order && res.order.payments) || [];
      var newest = null;
      for (var i = 0; i < payments.length; i++) if (!newest || payments[i].id > newest.id) newest = payments[i];
      if (newest && op.tempPaymentId !== undefined) idMap.payment[op.tempPaymentId] = newest.id;
    } else if (op.op === 'createPackage') {
      if (res && res.package) idMap.package[op.tempId] = res.package.id;
    } else if (op.op === 'createCollection') {
      if (res && res.collection) idMap.collection[op.tempId] = res.collection.id;
    }
    return res;
  }

  async function flushQueue() {
    var conflicts = 0;
    while (queue.length) {
      var op = queue[0];
      var res;
      try {
        res = await sendOp(op);
      } catch (e) {
        if (e instanceof SkipOp) {
          queue.shift();
          conflicts++;
          await saveOutbox();
          continue;
        }
        if (e instanceof OpError && e.status >= 400 && e.status < 500) {
          // 电脑端数据已变化（比如被删除、重名）——放弃这一条本地操作，避免队列卡死
          queue.shift();
          conflicts++;
          lastError = e.message || '';
          await saveOutbox();
          continue;
        }
        throw e;
      }
      queue.shift();
      await saveOutbox();
    }
    return conflicts;
  }

  /* ------------------------------ 同步主流程 ------------------------------ */
  function canPullNow() {
    if (typeof hooks.canPull === 'function') {
      try { return !!hooks.canPull(); } catch (e) { return true; }
    }
    return true;
  }

  async function syncOnce() {
    if (syncing || backingUp) return;
    if (!config.serverUrl) {
      if (mode !== 'unpaired') {
        mode = 'unpaired';
        emitStatus();
      }
      return;
    }
    syncing = true;
    lastError = '';
    emitStatus();
    var conflicts = 0;
    try {
      if (mode !== 'online') {
        var info = null;
        try {
          info = await serverRequest('/api/info', { timeout: 3500 });
        } catch (e) {
          throw e instanceof NetError ? e : new NetError('连不上电脑');
        }
        if (!info || info.app !== 'shiguang-studio') throw new OpError(502, '这个地址不是Gato电脑端');
        mode = 'online';
        emitStatus();
      }

      // 1. 把本地队列推给电脑（即使有弹窗也可以推，不改变本地 ID）
      var c = await flushQueue();
      conflicts += c || 0;

      // 2. 拉取电脑端最新数据前，确认界面没有正在编辑的弹窗
      if (!canPullNow() || queue.length) {
        emitStatus();
        return;
      }

      var boot = await serverRequest('/api/bootstrap', { timeout: 20000 });
      if (!boot || !Array.isArray(boot.poses)) throw new OpError(502, '电脑端返回的数据不完整');
      if (!canPullNow() || queue.length) {
        emitStatus();
        return;
      }

      var newSnap = normalizeServerSnapshot(boot);
      // 3. 缓存缺失的动作图片（离线也能看图）
      await ensureImages(newSnap);
      if (!canPullNow() || queue.length) {
        emitStatus();
        return;
      }

      // 4. 用电脑端数据替换本地快照，临时 ID 变为真实 ID
      var oldMap = idMap;
      snapshot = newSnap;
      idMap = emptyIdMap();
      config.lastSyncAt = Date.now();
      await commitState();
      lastConflictCount = conflicts;
      lastError = '';
      syncing = false;
      emitStatus();
      try { await pruneImages(snapshot); } catch (e) { /* ignore */ }
      if (hooks.onSynced) {
        try { hooks.onSynced(oldMap, { conflicts: conflicts }); } catch (e) { /* ignore */ }
      }
    } catch (e) {
      if (e instanceof NetError) {
        mode = 'offline';
      } else if (e instanceof OpError && e.status >= 500) {
        lastError = e.message || '电脑端暂时出错';
        if (e.status === 502) mode = mode === 'online' ? 'online' : 'offline';
      } else {
        lastError = (e && e.message) || '同步失败';
      }
    } finally {
      syncing = false;
      emitStatus();
      if (queue.length) scheduleSync(250);
    }
  }

  function syncNow() {
    if (syncPromise) return syncPromise;
    syncPromise = syncOnce().finally(function () { syncPromise = null; });
    return syncPromise;
  }

  function scheduleSync(delay) {
    if (syncDebounce) clearTimeout(syncDebounce);
    syncDebounce = setTimeout(function () {
      syncDebounce = null;
      if (!syncPromise) syncNow();
    }, delay === undefined ? 300 : delay);
  }
  function kick() {
    scheduleSync(80);
  }

  async function tick() {
    if (document.hidden) return;
    if (syncPromise) return;
    await syncNow();
  }

  /* ------------------------------ AI 转发（需要联网 + 连上电脑） ------------------------------ */
  async function aiForward(url, method, body) {
    if (!config.serverUrl) throw new Error('AI 识别需要先连接电脑');
    var m = url.match(/\/api\/poses\/(-?\d+)\/ai-tag/);
    if (m && Number(m[1]) < 0) throw new Error('这个动作还没同步到电脑，先连上电脑同步后再用 AI 识别');
    var res;
    try {
      res = await serverRequest(url, { method: method || 'POST', body: body, timeout: 150000 });
    } catch (e) {
      if (e instanceof NetError) {
        mode = 'offline';
        lastError = '';
        emitStatus();
        throw new Error('AI 识别需要连接电脑，当前连不上电脑或电脑已关机');
      }
      throw e;
    }
    if (m && res && res.pose) {
      var pose = findPose(res.pose.id);
      if (pose) {
        var src = res.pose;
        ['title', 'category', 'poseType', 'tags', 'note', 'cue', 'roles', 'favorite', 'deleted', 'updatedAt', 'collectionIds', 'sample'].forEach(function (k) {
          if (src[k] !== undefined) pose[k] = clone(src[k]);
        });
        // 保留本地缓存标记
        pose._local = false;
        await saveSnapshot();
      }
    }
    return res;
  }

  /* ------------------------------ 对外 API ------------------------------ */
  async function otherBusySlots() {
    const other = await idbGet('kv', 'snapshot', workspace === 'photo' ? 'makeup' : 'photo');
    return (other?.orders || []).filter(o => o.status !== 'cancelled')
      .flatMap(o => hooks.orderSlots(o).map(slot => ({date:o.date,...slot})));
  }

  async function api(url, opts) {
    opts = opts || {};
    var method = String(opts.method || 'GET').toUpperCase();
    var body = opts.body;
    if (url === '/api/other-busy' && method === 'GET') return otherBusySlots();
    if (url === '/api/bootstrap' && method === 'GET') {
      await writes;
      if ((await idbGet('kv', 'revision') || 0) !== revision) await readWorkspace();
      return materialize(snapshot);
    }
    if (url.indexOf('/api/ai/') === 0 || /\/ai-tag(\?|$)/.test(url)) {
      return aiForward(url, method, body);
    }
    if (backingUp) throw new Error('正在处理备份，请稍候');
    const op = writes.then(() => localHandle(method, url, body));
    writes = op.catch(() => {});
    return op;
  }

  async function readWorkspace() {
    const saved = await new Promise((resolve, reject) => {
      const record = {};
      const tx = db.transaction(['kv', 'images'], 'readonly');
      for (const key of ['snapshot', 'outbox', 'config', 'revision']) {
        const req = tx.objectStore('kv').get(storeKey(key));
        req.onsuccess = () => { record[key] = req.result; };
      }
      const keys = tx.objectStore('images').getAllKeys();
      tx.oncomplete = () => resolve({ ...record, keys: keys.result });
      tx.onabort = () => reject(tx.error || new Error('无法读取板块资料'));
    });
    for (const key of urlValues.keys()) invalidateImage(key);
    urlPromises.clear();
    revision = saved.revision || 0;
    snapshot = saved.snapshot || freshSnapshot();
    queue = saved.outbox?.queue || [];
    idMap = saved.outbox?.idMap || emptyIdMap();
    config = { serverUrl: '', tempSeq: 0, lastSyncAt: 0, ...saved.config };
    if (!saved.config && !window.SG_STANDALONE) config.serverUrl = normalizeServer(window.SG_MOBILE_DEFAULT_SERVER || '');
    // 纯手机单机版：不读取/不使用已保存的电脑地址，数据只留本机；等共享库上线后再单独接云端。
    if (window.SG_STANDALONE) {
      config.serverUrl = '';
      // Old standalone versions could restart the sequence while negative IDs still existed.
      let lowest = Math.min(0, Number(config.tempSeq) || 0);
      for (const list of [snapshot.orders, snapshot.poses, snapshot.packages, snapshot.collections]) {
        for (const item of list || []) {
          lowest = Math.min(lowest, Number(item.id) || 0);
          for (const payment of item.payments || []) lowest = Math.min(lowest, Number(payment.id) || 0);
        }
      }
      config.tempSeq = lowest;
      config.lastSyncAt = 0;
    }
    if (!snapshot.categories || !snapshot.categories.length) snapshot.categories = freshSnapshot().categories;
    if (!snapshot.poseTypes || !snapshot.poseTypes.length) snapshot.poseTypes = freshSnapshot().poseTypes;
    imageKeySet = new Set(saved.keys.filter(key => String(key).startsWith('makeup/') === (workspace === 'makeup'))
      .map(key => workspace === 'makeup' ? String(key).slice(7) : key));
  }

  async function init(h) {
    hooks = h || {};
    workspace = hooks.workspace === 'makeup' ? 'makeup' : 'photo';
    makeupStyles = hooks.makeupStyles || [];
    makeupColors = hooks.makeupColors || [];
    db = await openDb();
    await readWorkspace();
    mode = config.serverUrl ? 'unknown' : 'unpaired';
    emitStatus();
    if (window.SG_STANDALONE) return;
    if (syncTimer) clearInterval(syncTimer);
    syncTimer = setInterval(tick, 5000);
    window.addEventListener('online', function () { scheduleSync(150); });
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) scheduleSync(200);
    });
    window.addEventListener('focus', function () { scheduleSync(200); });
    setTimeout(function () { if (!syncPromise) syncNow(); }, 250);
  }

  function normalizeServer(input) {
    var s = String(input == null ? '' : input).trim();
    if (!s) return '';
    if (!/^https?:\/\//i.test(s)) s = 'http://' + s;
    s = s.replace(/\/+$/, '');
    var u;
    try { u = new URL(s); } catch (e) { throw new Error('电脑地址格式不正确，例如 http://电脑IP:3777'); }
    if (!u.hostname) throw new Error('电脑地址格式不正确，例如 http://电脑IP:3777');
    return u.protocol + '//' + u.host + (u.pathname && u.pathname !== '/' ? u.pathname.replace(/\/+$/, '') : '');
  }

  async function setServer(input) {
    if (window.SG_STANDALONE) throw new Error('当前为纯手机单机版，不支持连接电脑');
    var url = normalizeServer(input);
    config.serverUrl = url;
    mode = url ? 'unknown' : 'unpaired';
    lastError = '';
    await saveConfig();
    emitStatus();
    scheduleSync(80);
    return url;
  }

  /* ------------------------------ 本机备份 / 恢复（整包 zip） ------------------------------ */
  /* 借鉴离线备份思路：把手机本地的快照、待同步队列和全部图片打成一个带校验的 zip。
     备份导出不依赖电脑；恢复后如已配对电脑，仍按现有同步规则与电脑对齐。 */
  function checksumBytes(bytes) {
    var h1 = 0x811c9dc5;
    var h2 = 5381;
    for (var i = 0; i < bytes.length; i++) {
      var b = bytes[i];
      h1 ^= b;
      h1 = (h1 + ((h1 << 1) + (h1 << 4) + (h1 << 7) + (h1 << 8) + (h1 << 24))) >>> 0;
      h2 = ((((h2 << 5) + h2) | 0) ^ b) >>> 0;
    }
    return ('00000000' + h1.toString(16)).slice(-8) + ('00000000' + h2.toString(16)).slice(-8);
  }
  function u8ToBase64(u8) {
    var s = '';
    var chunk = 0x8000;
    for (var i = 0; i < u8.length; i += chunk) {
      s += String.fromCharCode.apply(null, u8.subarray(i, Math.min(i + chunk, u8.length)));
    }
    return btoa(s);
  }
  function makeBackupName() {
    var d = new Date();
    var p = function (n) { return String(n).padStart(2, '0'); };
    return 'GatoBackup-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()) + '.zip';
  }
  function outboxForBackup(box) {
    var ops = [];
    for (var i = 0; i < (box.queue || []).length; i++) {
      var c = clone(box.queue[i]);
      delete c.fileBlob;
      delete c.thumbBlob;
      ops.push(c);
    }
    return { queue: ops, idMap: clone(box.idMap || emptyIdMap()) };
  }
  function nativeBridge() {
    var n = window.GatoNative;
    return n && typeof n.beginBackup === 'function' ? n : null;
  }
  function nativeCall(name, arg) {
    var n = nativeBridge();
    if (!n || typeof n[name] !== 'function') throw new Error('当前 App 版本不支持导出到手机存储，请更新 App');
    var r = String(n[name](arg == null ? '' : arg));
    if (r.indexOf('OK') !== 0) throw new Error(r.replace(/^ERR:?/, '') || '写入备份失败');
    return r;
  }

  async function exportBackup() {
    if (backingUp) throw new Error('正在处理备份，请稍候');
    if (!window.fflate || !window.fflate.Zip) throw new Error('备份组件没有加载出来，请重新打开 App');
    if (syncPromise) { try { await syncPromise; } catch (e) { /* 忽略本轮同步错误 */ } }
    backingUp = true;
    var native = nativeBridge();
    var started = false;
    var parts = [];
    var bytes = 0;
    try {
      await writes;
      // Capture both boards and their image blobs at one IndexedDB revision.
      const savedData = await new Promise((resolve, reject) => {
        const tx = db.transaction(['kv', 'images'], 'readonly');
        const kv = tx.objectStore('kv');
        const records = {};
        for (const board of ['photo', 'makeup']) {
          records[board] = {};
          for (const key of ['snapshot', 'outbox', 'config']) {
            const req = kv.get(storeKey(key, board));
            req.onsuccess = () => { records[board][key] = req.result; };
          }
        }
        const images = tx.objectStore('images');
        const keys = images.getAllKeys();
        const values = images.getAll();
        tx.oncomplete = () => resolve({ records, keys: keys.result, values: values.result });
        tx.onabort = () => reject(tx.error || new Error('无法读取备份'));
      });
      const workspaces = {};
      const counts = { orders: 0, poses: 0, images: 0, pending: 0 };
      for (const board of ['photo', 'makeup']) {
        const record = savedData.records[board];
        const snap = record.snapshot || freshSnapshot(board);
        const outbox = outboxForBackup(record.outbox || {});
        workspaces[board] = { snapshot: snap, outbox, tempSeq: record.config?.tempSeq || 0 };
        counts.orders += snap.orders.length;
        counts.poses += snap.poses.length;
        counts.pending += outbox.queue.length;
      }
      const files = [];
      const entries = [];
      for (let i = 0; i < savedData.keys.length; i++) {
        const rawKey = String(savedData.keys[i]);
        const board = rawKey.startsWith('makeup/') ? 'makeup' : 'photo';
        const key = board === 'makeup' ? rawKey.slice(7) : rawKey;
        const blob = savedData.values[i]?.blob;
        if (!blob || !/^(srv|local)\//.test(key) || key.includes('..')) continue;
        const bytes = new Uint8Array(await blob.arrayBuffer());
        files.push({ board, key, type: blob.type, size: bytes.length, check: checksumBytes(bytes) });
        entries.push({ key: board + '/' + key, data: bytes });
      }
      counts.images = entries.length;
      const data = { format: 'gato-backup', version: 2, app: 'shiguang-studio', createdAt: nowIso(), workspace, workspaces };
      const dataBytes = new TextEncoder().encode(JSON.stringify(data));
      const manifest = { format: data.format, version: 2, kind: 'full', app: data.app, appVersion: mobileInfo().version, createdAt: data.createdAt,
        checkAlg: 'gato-hash-v1', check: checksumBytes(dataBytes), counts, files };
      var manifestBytes = new TextEncoder().encode(JSON.stringify(manifest));
      var backupName = makeBackupName();
      if (native) {
        nativeCall('beginBackup', backupName);
        started = true;
      }
      var zip = new window.fflate.Zip(function (err, chunk) {
        if (err) throw err;
        if (!chunk || !chunk.length) return;
        bytes += chunk.length;
        if (native) nativeCall('writeBackupChunk', u8ToBase64(chunk));
        else parts.push(chunk);
      });
      function addEntry(entryName, entryData) {
        var entry = new window.fflate.ZipPassThrough(entryName);
        zip.add(entry);
        entry.push(entryData, true);
      }
      addEntry('manifest.json', manifestBytes);
      addEntry('data.json', dataBytes);
      addEntry('check.txt', new TextEncoder().encode(String(manifest.check)));
      for (var j = 0; j < entries.length; j++) addEntry('images/' + entries[j].key, entries[j].data);
      zip.end();
      var saved;
      if (native) {
        saved = nativeCall('endBackup').replace(/^OK:?/, '');
      } else {
        var blob = new Blob(parts, { type: 'application/zip' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = backupName;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ } }, 10000);
        saved = '浏览器下载目录/' + backupName;
      }
      return {
        name: backupName,
        saved: saved,
        orders: manifest.counts.orders,
        poses: manifest.counts.poses,
        images: manifest.counts.images,
        pending: manifest.counts.pending,
        bytes: bytes,
      };
    } catch (e) {
      if (started) {
        try {
          var n = nativeBridge();
          if (n && typeof n.cancelBackup === 'function') n.cancelBackup();
        } catch (e2) { /* ignore */ }
      }
      throw e;
    } finally {
      backingUp = false;
      scheduleSync(200);
    }
  }

  async function prepareBackupImport(file) {
    if (backingUp) throw new Error('正在处理备份，请稍候');
    if (!file) throw new Error('没有选择备份文件');
    if (!window.fflate || !window.fflate.unzipSync) throw new Error('备份组件没有加载出来，请重新打开 App');
    if (file.size > 1024 * 1024 * 1024) throw new Error('备份文件太大（超过 1GB）');
    if (syncPromise) { try { await syncPromise; } catch (e) { /* ignore */ } }
    backingUp = true;
    try {
      var buf = new Uint8Array(await file.arrayBuffer());
      var zip;
      try { zip = window.fflate.unzipSync(buf); } catch (e) { throw new Error('备份文件不是有效的 zip，或已经损坏'); }
      var mBytes = zip['manifest.json'];
      var dBytes = zip['data.json'];
      if (!mBytes || !dBytes) throw new Error('这不是 Gato 的本地备份文件');
      var manifest;
      var data;
      try {
        manifest = JSON.parse(new TextDecoder().decode(mBytes));
        data = JSON.parse(new TextDecoder().decode(dBytes));
      } catch (e) { throw new Error('备份文件内容损坏'); }
      if (!manifest || manifest.format !== 'gato-backup' || !data || data.format !== 'gato-backup' || ![1, 2].includes(data.version) || manifest.version !== data.version) {
        throw new Error('备份格式不正确，或版本过新');
      }
      if (manifest.check && checksumBytes(dBytes) !== manifest.check) throw new Error('备份校验失败，文件可能已损坏');
      const legacy = data.version === 1;
      const boards = legacy ? ['photo'] : ['photo', 'makeup'];
      const restores = {};
      const counts = { orders: 0, poses: 0, images: 0, pending: 0 };
      for (const board of boards) {
        const item = legacy ? data : data.workspaces?.[board];
        const snap = item?.snapshot;
        if (!snap || !['orders', 'poses', 'packages', 'collections'].every(k => Array.isArray(snap[k]))) throw new Error('备份里的业务数据不完整');
        restores[board] = { snapshot: snap, images: new Map(), tempSeq: Number(item.tempSeq) || 0,
          outbox: { queue: item.outbox?.queue || [], idMap: item.outbox?.idMap || emptyIdMap() } };
        counts.orders += snap.orders.length;
        counts.poses += snap.poses.length;
      }
      for (const file of manifest.files || []) {
        const board = legacy ? 'photo' : file.board;
        if (!boards.includes(board) || typeof file.key !== 'string' || !/^(srv|local)\//.test(file.key) || file.key.includes('..')) throw new Error('备份图片目录无效');
        const bytes = zip['images/' + (legacy ? '' : board + '/') + file.key];
        if (!bytes || bytes.length !== file.size || (file.check && checksumBytes(bytes) !== file.check)) throw new Error('备份图片缺失或损坏');
        restores[board].images.set(file.key, { blob: new Blob([bytes], { type: file.type || 'application/octet-stream' }) });
        counts.images++;
      }
      for (const board of boards) {
        const item = restores[board];
        for (const op of item.outbox.queue) {
          delete op.fileBlob;
          delete op.thumbBlob;
          if (op.op === 'uploadPose') {
            op.fileBlob = item.images.get('local/' + op.tempId + '/orig')?.blob;
            op.thumbBlob = item.images.get('local/' + op.tempId + '/thumb')?.blob;
            if (!op.fileBlob) throw new Error('备份缺少本机图片原图');
          }
        }
        counts.pending += item.outbox.queue.length;
      }
      pendingImport = { restores, selected: !legacy && ['photo', 'makeup'].includes(data.workspace) ? data.workspace : workspace };
      return { ...counts, legacy, createdAt: data.createdAt || manifest.createdAt || '', studioName: restores.photo.snapshot.settings?.studio_name || '' };
    } catch (e) {
      backingUp = false;
      pendingImport = null;
      throw e;
    }
  }

  async function applyBackupImport() {
    if (!pendingImport) throw new Error('没有待恢复的备份');
    backingUp = true;
    try {
      const { restores, selected } = pendingImport;
      await writes;
      await new Promise((resolve, reject) => {
        const tx = db.transaction(['kv', 'images'], 'readwrite');
        const kv = tx.objectStore('kv');
        const images = tx.objectStore('images');
        const keys = images.getAllKeys();
        keys.onsuccess = () => {
          for (const key of keys.result) {
            const board = String(key).startsWith('makeup/') ? 'makeup' : 'photo';
            if (restores[board]) images.delete(key);
          }
          for (const [board, item] of Object.entries(restores)) {
            for (const [key, image] of item.images) images.put(image, storeKey(key, board));
            const revKey = storeKey('revision', board);
            const previous = kv.get(revKey);
            previous.onsuccess = () => kv.put((previous.result || 0) + 1, revKey);
            kv.put(item.snapshot, storeKey('snapshot', board));
            kv.put(item.outbox, storeKey('outbox', board));
            const cfgKey = storeKey('config', board);
            const cfg = kv.get(cfgKey);
            cfg.onsuccess = () => kv.put({ ...cfg.result, tempSeq: item.tempSeq, lastSyncAt: 0 }, cfgKey);
          }
        };
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error || new Error('恢复失败，原数据已保留'));
      });
      try { localStorage.setItem('gato-workspace', selected); } catch {}
      pendingImport = null;
      try { sessionStorage.setItem('gato-backup-restored', '1'); } catch (e) { /* ignore */ }
      setTimeout(function () { window.location.reload(); }, 120);
      return true;
    } catch (e) {
      backingUp = false;
      throw e;
    }
  }

  function discardBackupImport() {
    pendingImport = null;
    backingUp = false;
    scheduleSync(150);
  }

  window.SG_MOBILE = {
    enabled: true,
    api: api,
    init: init,
    whenIdle: async function () {
      if (backingUp) throw new Error('请等待备份操作结束');
      await writes;
    },
    kick: kick,
    syncNow: syncNow,
    getStatus: getStatus,
    getServer: function () { return config.serverUrl || ''; },
    setServer: setServer,
    normalizeServer: normalizeServer,
    exportBackup: exportBackup,
    prepareBackupImport: prepareBackupImport,
    applyBackupImport: applyBackupImport,
    discardBackupImport: discardBackupImport,
  };
})();
