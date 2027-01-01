import { MAKEUP_STYLES, MAKEUP_COLORS } from './workspaces.mjs';

export const MAKEUP_PAGES = {
  dashboard: '工作台', orders: '约妆', calendar: '日历', poses: '妆面参考',
  works: '妆造案例', packages: '妆造项目', clients: '客户档案', more: '更多', settings: '设置',
};

export function createMakeupViews({ state, esc, icon, pageHead, modalWrap, todayStr, fmtDateCN, money, centsToInput,
  maskName, maskNote, maskLocation, orderRowHTML, statuses, getOrderById, getPose }) {
  const filters = {
    poses: { query: '', style: '', color: '' },
    works: { query: '', style: '', color: '' },
  };
  const options = (values, selected) => values.map(v => `<option value="${esc(v)}"${v === selected ? ' selected' : ''}>${esc(v)}</option>`).join('');
  const nav = (route, label, glyph) => `<button class="btn ghost" data-action="nav" data-route="${route}">${icon(glyph)}${label}</button>`;
  const addOrder = '<button class="btn primary" data-action="new-order">新增约妆</button>';
  const close = `<button type="button" class="icon-btn" data-action="close-modal" aria-label="关闭">${icon('x')}</button>`;
  function dashboard() {
    const today = todayStr();
    const active = state.data.orders.filter(o => o.status !== 'cancelled');
    const ordered = [...active].sort((a,b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));
    const now = new Date().toTimeString().slice(0,5);
    const next = ordered.find(o => !['editing','delivered'].includes(o.status) && (o.date > today || (o.date === today && o.endTime > now)));
    const list = ordered.filter(o => o.date === today);
    const balance = active.reduce((sum, o) => sum + Math.max(0, o.balanceCents), 0);
    return `${pageHead({title:'妆娘工作台', eyebrow:'', actions:addOrder})}
      <section class="makeup-next"><div><p>${next ? (next.date === today && next.startTime <= now ? '当前约妆' : '下一位开妆') : fmtDateCN(today)}</p>
      <h2>${next ? esc(next.startTime) : '暂无待开妆预约'}</h2>
      ${next ? `<p>${esc(fmtDateCN(next.date))} · ${esc(maskName(next.clientName))} · ${esc(next.activity || next.packageName || '妆造')}<br>${esc(next.endTime)} 前完妆</p>` : ''}</div>
      ${next ? `<button class="btn" data-action="open-shoot" data-id="${next.id}">${icon('sparkles')}开始化妆</button>` : nav('calendar','查看日历','calendar')}</section>
      <div class="makeup-metrics"><div><span>今日约妆</span><strong>${list.length} 位</strong></div><div><span>待收尾款</span><strong>${money(balance)}</strong></div></div>
      <div class="makeup-links">${nav('poses','妆面参考','image')}${nav('works','妆造案例','works')}${nav('packages','妆造项目','tag')}</div>
      <div class="section-head"><h2>今日安排</h2>${nav('orders','全部约妆','book')}</div>
      ${list.length ? `<div class="order-list">${list.map(orderRowHTML).join('')}</div>` : '<div class="empty-state small"><p>今天还没有约妆。</p></div>'}`;
  }
  function form(m) {
    const o = m.id ? getOrderById(m.id) : null;
    const value = o || m.defaults || {};
    const roles = (value.roles || []).join('、');
    const serviceOptions = state.data.packages.filter(p => p.active || p.id === value.packageId).map(p =>
      `<option value="${p.id}"${p.id === value.packageId ? ' selected' : ''}>${esc(p.name)} · ${money(p.priceCents)}</option>`).join('');
    return modalWrap(`<form data-form="order" data-id="${o?.id ?? ''}">
      <div class="modal-head"><h2 id="orderFormTitle" tabindex="-1">${o ? '编辑约妆' : '新增约妆'}</h2>${close}</div>
      <div class="modal-body">
        <label class="field"><span>客户 / 角色 / CN <i>*</i></span><input id="orderClientRole" name="clientRole" required maxlength="240" autocomplete="off" value="${esc((value.clientName || '') + (roles ? ' / ' + roles : ''))}" placeholder="客户称呼，可在 / 后填角色"></label>
        <div class="form-grid two order-grid"><label class="field"><span>预约日期</span><input type="date" id="orderDate" name="date" required value="${esc(value.date || todayStr())}"></label>
        <label class="field"><span>妆面类型</span><input name="makeupStyle" list="makeupStyles" maxlength="80" value="${esc(value.activity || '')}" placeholder="选择或填写"><datalist id="makeupStyles">${options(MAKEUP_STYLES,'')}</datalist></label></div>
        <div class="form-grid two order-grid"><label class="field"><span>开妆时间</span><input type="time" id="orderStartTime" name="startTime" required value="${esc(value.startTime || '10:00')}"></label>
        <label class="field"><span>最晚完妆时间</span><input type="time" id="orderEndTime" name="endTime" required value="${esc(value.endTime || '11:30')}"></label></div>
        <div id="orderConflict" class="conflict hidden"></div>
        <label class="field"><span>化妆地点</span><input id="orderActivityLocation" name="activityLocation" maxlength="180" value="${esc(value.location || '')}" placeholder="到店地址或上门地点"></label>
        <div class="form-grid two order-grid"><label class="field"><span>妆造项目</span><select id="orderPackage" name="packageId"><option value="">自定义</option>${serviceOptions}</select></label>
        <label class="field"><span>状态</span><select name="status">${Object.entries(statuses).map(([key, item]) => `<option value="${key}" ${(value.status || 'pending') === key ? 'selected' : ''}>${item.label}</option>`).join('')}</select></label></div>
        <div class="form-grid two order-grid"><label class="field"><span>全款（元）</span><input type="number" inputmode="decimal" id="orderTotal" name="total" min="0" step="0.01" value="${o ? centsToInput(o.totalCents) : ''}"></label>
        <label class="field"><span>${o ? '已收（元）' : '定金（元）'}</span><input id="orderDeposit" name="deposit" type="number" inputmode="decimal" min="0" step="0.01" ${o ? 'readonly' : ''} value="${o ? centsToInput(o.paidCents) : ''}"></label></div>
        <label class="field"><span>待收尾款（元）</span><input id="orderBalance" class="order-auto-input" readonly tabindex="-1" value="${o ? centsToInput(Math.max(0, o.balanceCents)) : ''}" placeholder="自动计算"></label>
        <label class="field"><span>妆造要求</span><textarea name="notes" rows="2" maxlength="3000" placeholder="妆风、色系、造型或客人的特别要求">${esc(value.notes || '')}</textarea></label>
        <label class="field"><span>联系方式</span><input name="wechat" maxlength="40" value="${esc(value.wechat || '')}" placeholder="微信 / QQ"></label>
      </div><div class="modal-foot"><button type="button" class="btn ghost" data-action="close-modal">取消</button><button class="btn primary" type="submit">${o ? '保存修改' : '创建约妆'}</button></div></form>`, 'md');
  }
  function onsite(m) {
    const o = getOrderById(m.orderId);
    if (!o) return '';
    const refs = o.poseIds.map(getPose).filter(Boolean);
    return modalWrap(`<div class="modal-head"><div><p class="eyebrow">${esc(fmtDateCN(o.date))}</p><h2>开始化妆</h2></div>${close}</div>
      <div class="modal-body"><div class="makeup-next"><div><p>最晚完妆</p><h2>${esc(o.endTime)}</h2><p>${esc(maskName(o.clientName))} · ${esc(o.activity || o.packageName || '约妆')} · ${esc(o.startTime)} 开妆</p></div></div>
      <h3>妆造要求</h3><p class="makeup-notes">${esc(o.notes ? maskNote(o.notes) : '尚未填写妆造要求')}</p>
      ${o.location ? `<p>${icon('pin')} ${esc(maskLocation(o.location))}</p>` : ''}
      <div class="section-head"><h3>本单妆面参考</h3><button class="btn ghost sm" data-action="shoot-pick">选择参考图</button></div>
      <div class="ref-grid">${refs.map(p => `<button class="ref-card" data-action="makeup-inspect" data-id="${p.id}" data-order="${o.id}"><img src="${esc(p.thumbUrl)}" alt="${esc(p.title)}"><span>${esc(p.title)}</span></button>`).join('')}</div>
      ${!refs.length ? '<p class="hint">可从妆面参考库选图。</p>' : ''}</div>
      <div class="modal-foot"><button class="btn ghost" data-action="open-order" data-id="${o.id}">查看约妆</button><button class="btn primary" data-action="set-order-status" data-order-id="${o.id}" data-status="delivered">标记已完成</button></div>`,'lg');
  }
  function galleryItems() {
    const route = state.route === 'works' ? 'works' : 'poses';
    const f = filters[route], q = f.query.trim().toLowerCase();
    return state.data.poses.filter(p => (p.kind === 'work') === (route === 'works') && !p.deleted &&
      (!f.style || p.category === f.style) && (!f.color || p.poseType === f.color) &&
      (!q || [p.title,p.note,p.category,p.poseType,...(p.roles || []),...(p.tags || [])].join(' ').toLowerCase().includes(q)));
  }
  function galleryResults() {
    const found = galleryItems();
    return found.length ? `<div class="makeup-gallery">${found.map(p => `<button type="button" data-action="makeup-inspect" data-id="${p.id}">
      <img src="${esc(p.thumbUrl)}" alt="" loading="lazy"><strong>${esc(p.title)}</strong><small>${esc([p.category,p.poseType,...(p.roles || [])].filter(t => t && !['其它','其他'].includes(t)).join(' · '))}</small></button>`).join('')}</div>` :
      '<div class="empty-state"><p>这里还没有符合条件的图片。</p></div>';
  }
  function gallery() {
    const works = state.route === 'works', f = filters[state.route];
    return `${pageHead({eyebrow:'',title:MAKEUP_PAGES[state.route],actions:`<button class="btn primary" data-action="${works ? 'open-work-upload' : 'open-upload'}">${icon('upload')}${works ? '添加案例' : '添加参考图'}</button>`})}
      <div class="makeup-links">${nav('poses','妆面参考','image')}${nav('works','妆造案例','works')}${works && state.data.poses.some(p => p.kind === 'work' && p.deleted) ? '<button class="btn ghost" data-action="work-trash-open">案例回收站</button>' : ''}</div>
      <div class="makeup-filters"><label class="search-box">${icon('search')}<input type="search" data-library-filter="query" placeholder="搜索角色、标签或名称" aria-label="搜索参考或案例" value="${esc(f.query)}"></label>
      <select data-library-filter="style" aria-label="妆风"><option value="">全部妆风</option>${options(MAKEUP_STYLES,f.style)}</select>
      <select data-library-filter="color" aria-label="色系"><option value="">全部色系</option>${options(MAKEUP_COLORS,f.color)}</select></div><div id="makeupGalleryResults">${galleryResults()}</div>`;
  }
  function filter(el) {
    const f = filters[state.route], key = el.dataset.libraryFilter;
    if (!f || !Object.hasOwn(f,key)) return;
    f[key] = el.value;
    document.getElementById('makeupGalleryResults').innerHTML = galleryResults();
  }
  function viewer(m) {
    const p = getPose(m.poseId);
    if (!p) return '';
    return modalWrap(`<div class="modal-head"><h2>${p.kind === 'work' ? '妆造案例' : '妆面参考'}</h2><button class="btn ghost sm" data-action="viewer-back">返回</button></div>
      <div class="modal-body"><img class="makeup-preview" src="${esc(p.url)}" alt="${esc(p.title)}">
      <label class="field"><span>名称</span><input id="viewerTitle" maxlength="80" value="${esc(p.title)}"></label>
      <div class="form-grid two"><label class="field"><span>妆风</span><select id="viewerCategory">${options(MAKEUP_STYLES,p.category)}</select></label>
      <label class="field"><span>色系</span><select id="viewerPoseType">${options(MAKEUP_COLORS,p.poseType)}</select></label></div>
      <label class="field"><span>角色 / CN</span><input id="viewerRoles" value="${esc((p.roles || []).join('、'))}"></label>
      <label class="field"><span>标签</span><input id="makeupTags" value="${esc((p.tags || []).join('、'))}" placeholder="多个标签用顿号分隔"></label>
      <label class="field"><span>妆造笔记</span><textarea id="viewerNote" rows="2">${esc(p.note || '')}</textarea></label></div>
      <div class="modal-foot between"><button class="link-danger" data-action="viewer-delete">删除图片</button><button class="btn primary" data-action="viewer-save">保存修改</button></div>`,'lg');
  }
  function more() {
    return `${pageHead({eyebrow:'',title:'更多'})}<div class="makeup-tools">${[['calendar','日历','calendar'],['poses','妆面参考','image'],['works','妆造案例','works'],['clients','客户档案','users'],['packages','妆造项目','tag'],['settings','设置与备份','settings']].map(t => nav(...t)).join('')}</div>`;
  }
  function help(onboarding) {
    return modalWrap(`<div class="modal-head"><h2>妆娘工作台</h2></div><div class="modal-body"><p>在工作台的 Gato 右侧切换接单板块。新增约妆后，可在详情里记收款、选参考图。</p>
      <p>点「开始化妆」查看本单要求和完妆时限。「更多」中可以管理服务项目和客户档案。</p></div>
      <div class="modal-foot"><button class="btn primary" data-action="${onboarding ? 'onboarding-skip' : 'close-modal'}">知道了</button></div>`, 'sm');
  }
  return { dashboard, form, onsite, gallery, galleryItems, filter, viewer, more, help };
}
