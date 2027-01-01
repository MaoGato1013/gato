/**
 * 组装手机离线版网页资源（供 Android WebView 使用，也可用于后续 PWA 部署）
 * 用法：
 *   node scripts/build-mobile-web.mjs
 *   SG_DEFAULT_SERVER="" node scripts/build-mobile-web.mjs   # 不内置电脑地址（默认）
 *   SG_WEB_VERSION=2.0.4 SG_WEB_VERSION_CODE=5 node scripts/build-mobile-web.mjs   # 只发布界面热更新时
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PUBLIC = path.join(ROOT, 'public');
const SRC = path.join(ROOT, 'mobile', 'src');
const WWW = path.join(ROOT, 'mobile', 'www');
const ASSETS = path.join(ROOT, 'mobile', 'android', 'app', 'src', 'main', 'assets', 'www');
const DEFAULT_SERVER = process.env.SG_DEFAULT_SERVER !== undefined ? String(process.env.SG_DEFAULT_SERVER).trim() : '';
const CLOUD_UPDATE_BASE = String(process.env.SG_CLOUD_UPDATE_BASE || '').trim().replace(/\/+$/, '');
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const WEB_VERSION = String(process.env.SG_WEB_VERSION || PKG.version || '0.0.0');
const WEB_VERSION_CODE = Number(process.env.SG_WEB_VERSION_CODE || PKG.webVersionCode || 0);
if (!Number.isInteger(WEB_VERSION_CODE) || WEB_VERSION_CODE <= 0) {
  throw new Error('webVersionCode 必须为正整数（package.json 的 webVersionCode 或环境变量 SG_WEB_VERSION_CODE）');
}

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

fs.rmSync(WWW, { recursive: true, force: true });
fs.mkdirSync(WWW, { recursive: true });

// 复用电脑端的界面与逻辑
for (const f of ['app.js', 'workspaces.mjs', 'makeup.mjs', 'photo-orders.mjs', 'styles.css', 'manifest.webmanifest']) {
  fs.copyFileSync(path.join(PUBLIC, f), path.join(WWW, f));
}
copyDir(path.join(PUBLIC, 'icons'), path.join(WWW, 'icons'));
copyDir(path.join(PUBLIC, 'vendor'), path.join(WWW, 'vendor'));
// 手机离线版额外依赖（fflate：本地备份/恢复用 zip 读写，MIT）
copyDir(path.join(ROOT, 'mobile', 'vendor'), path.join(WWW, 'vendor'));
// 离线数据层
fs.copyFileSync(path.join(SRC, 'offline.js'), path.join(WWW, 'offline.js'));

// 生成手机版 index.html：相对路径 + 注入离线数据层与默认电脑地址
let html = fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8');
html = html.replace(/\s*<link rel="manifest"[^>]*>/i, '');
html = html.replace(/(href|src)="\//g, '$1="');
const inject =
  `  <script>window.SG_MOBILE_DEFAULT_SERVER = ${JSON.stringify(DEFAULT_SERVER)}; window.SG_CLOUD_UPDATE_BASE = ${JSON.stringify(CLOUD_UPDATE_BASE)}; window.SG_STANDALONE = true;</script>\n` +
  `  <script src="vendor/fflate.js"></script>\n` +
  `  <script src="offline.js"></script>\n`;
html = html.replace(/(\s*)<script type="module" src="app\.js"><\/script>/, `$1${inject}  <script type="module" src="app.js"></script>`);
html = html.replace('<title>Gato · 摄影工作台</title>', '<title>Gato · 手机离线版</title>');
fs.writeFileSync(path.join(WWW, 'index.html'), html, 'utf8');
fs.writeFileSync(
  path.join(WWW, 'build-info.json'),
  JSON.stringify(
    {
      app: 'gato-studio',
      version: WEB_VERSION,
      webVersionCode: WEB_VERSION_CODE,
      builtAt: new Date().toISOString(),
      defaultServer: DEFAULT_SERVER,
      cloudUpdateBase: CLOUD_UPDATE_BASE,
      standalone: true,
    },
    null,
    2,
  ),
);

// 同步到 Android 工程的 assets
fs.rmSync(ASSETS, { recursive: true, force: true });
copyDir(WWW, ASSETS);

console.log(`手机离线版网页资源已生成：${WWW}`);
console.log(`界面版本：${WEB_VERSION}（webVersionCode ${WEB_VERSION_CODE}）`);
console.log(`默认电脑地址：${DEFAULT_SERVER}`);
console.log(`云端更新地址：${CLOUD_UPDATE_BASE || '（未内置，App 可在设置里填）'}`);
console.log(`Android assets：${ASSETS}`);
