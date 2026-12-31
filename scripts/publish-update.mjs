/**
 * 发布更新：把手机端网页资源打成热更新 zip，并把 APK/更新清单放到电脑端可访问的位置。
 *
 * 发布界面热更新（不改 APK）：
 *   SG_WEB_VERSION=2.0.4 SG_WEB_VERSION_CODE=5 node scripts/build-mobile-web.mjs
 *   node scripts/publish-update.mjs --web-only --web-notes "修复了动作口令的显示问题"
 *
 * 发布 App + 界面更新（先重新构建 APK）：
 *   node scripts/publish-update.mjs --notes "新增应用内更新" --web-notes "界面同步更新"
 *
 * 生成/更新：
 *   public/update/web-<webVersionCode>.zip          热更新包
 *   public/update/manifest.json                     App 检查更新用清单
 *   public/download/gato.apk                        手机浏览器/App 内下载地址
 *   apk/Gato-v<版本>.apk、apk/gato.apk              本地留档
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { writeZip } from '../lib/zip.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const WWW = path.join(ROOT, 'mobile', 'www');
const PUBLIC = path.join(ROOT, 'public');
const UPDATE_DIR = path.join(PUBLIC, 'update');
const APK_DIR = path.join(ROOT, 'apk');
const DOWNLOAD_APK = path.join(PUBLIC, 'download', 'gato.apk');

function arg(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : '';
}
const webOnly = process.argv.includes('--web-only');
const apkNotes = arg('--notes') || '';
const webNotes = arg('--web-notes') || '';
const apkArg = arg('--apk');
const githubArg = arg('--github');

function sha256File(file) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(file));
  return hash.digest('hex');
}
function walk(dir, base = '') {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const rel = base ? `${base}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, rel));
    else if (entry.isFile()) out.push({ name: rel, path: full });
  }
  return out;
}
function readJson(file, fallback = null) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

if (!fs.existsSync(path.join(WWW, 'build-info.json'))) {
  throw new Error('mobile/www 还没有构建。请先运行 node scripts/build-mobile-web.mjs');
}
const buildInfo = readJson(path.join(WWW, 'build-info.json'));
const webVersionCode = Number(buildInfo.webVersionCode);
const webVersion = String(buildInfo.version || '');
if (!Number.isInteger(webVersionCode) || webVersionCode <= 0) throw new Error('build-info.json 缺少有效的 webVersionCode');

const gradle = fs.readFileSync(path.join(ROOT, 'mobile', 'android', 'app', 'build.gradle'), 'utf8');
const nativeCode = Number((gradle.match(/versionCode\s+(\d+)/) || [])[1] || 0);
const nativeName = String((gradle.match(/versionName\s+'([^']+)'/) || [])[1] || '');
if (!nativeCode || !nativeName) throw new Error('无法从 mobile/android/app/build.gradle 读取原生 versionCode/versionName');

fs.mkdirSync(UPDATE_DIR, { recursive: true });
fs.mkdirSync(APK_DIR, { recursive: true });
const manifestPath = path.join(UPDATE_DIR, 'manifest.json');
const oldManifest = readJson(manifestPath, null);
if (oldManifest && oldManifest.web && Number(oldManifest.web.versionCode) > webVersionCode) {
  throw new Error(`界面版本回退：当前已发布 webVersionCode=${oldManifest.web.versionCode}，本次是 ${webVersionCode}`);
}

// 1) 界面热更新 zip
const webZipName = `web-${webVersionCode}.zip`;
const webZipPath = path.join(UPDATE_DIR, webZipName);
// 离线语音模型（vendor/vosk，约 48MB）与离线 AI 模型/运行库（vendor/offline-ai，约 37MB）只随 APK 内置资源分发，不放进界面热更新包；
// 新 APK 的 WebView 在热更新目录找不到这些文件时会回退读取 APK assets。
const entries = walk(WWW)
  .filter((e) => !e.name.startsWith('vendor/vosk/') && !e.name.startsWith('vendor/offline-ai/'))
  .map((e) => ({ name: e.name, path: e.path }));
writeZip(webZipPath, entries);
const webStat = fs.statSync(webZipPath);
const webSha = sha256File(webZipPath);
for (const f of fs.readdirSync(UPDATE_DIR)) {
  if (/^web-\d+\.zip$/.test(f) && f !== webZipName) fs.rmSync(path.join(UPDATE_DIR, f), { force: true });
}

// 2) APK
let apkInfo;
if (webOnly) {
  if (!oldManifest || !oldManifest.apk) throw new Error('--web-only 需要已有的 public/update/manifest.json（其中记录 APK 信息）');
  if (!fs.existsSync(DOWNLOAD_APK)) throw new Error('缺少 public/download/gato.apk，无法只发布界面更新');
  apkInfo = {
    ...oldManifest.apk,
    size: fs.statSync(DOWNLOAD_APK).size,
    sha256: sha256File(DOWNLOAD_APK),
    notes: apkNotes || oldManifest.apk.notes || '',
  };
  console.log(`仅发布界面更新，沿用已发布 APK：v${apkInfo.versionName}（${apkInfo.versionCode}）`);
} else {
  let src = apkArg;
  if (!src) {
    const built = path.join(ROOT, 'mobile', 'android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
    src = fs.existsSync(built) ? built : DOWNLOAD_APK;
  }
  if (!src || !fs.existsSync(src)) {
    throw new Error('找不到 APK。请先构建 APK，或用 --apk 指定安装包路径');
  }
  fs.mkdirSync(path.join(PUBLIC, 'download'), { recursive: true });
  fs.copyFileSync(src, DOWNLOAD_APK);
  for (const f of fs.readdirSync(APK_DIR)) {
    if (/^Gato-v.*\.apk$/i.test(f) && f !== `Gato-v${nativeName}.apk`) fs.rmSync(path.join(APK_DIR, f), { force: true });
  }
  fs.copyFileSync(src, path.join(APK_DIR, `Gato-v${nativeName}.apk`));
  fs.copyFileSync(src, path.join(APK_DIR, 'gato.apk'));
  apkInfo = {
    versionName: nativeName,
    versionCode: nativeCode,
    url: '/download/gato.apk',
    size: fs.statSync(DOWNLOAD_APK).size,
    sha256: sha256File(DOWNLOAD_APK),
    notes: apkNotes || oldManifest?.apk?.notes || '',
  };
}

const manifest = {
  app: 'shiguang-studio',
  generatedAt: new Date().toISOString(),
  apk: apkInfo,
  web: {
    versionName: webVersion,
    versionCode: webVersionCode,
    url: `/update/${webZipName}`,
    builtAt: String(buildInfo.builtAt || ''),
    size: webStat.size,
    sha256: webSha,
    notes: webNotes || oldManifest?.web?.notes || '',
  },
};
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log(`界面热更新：${webZipName}  ${(webStat.size / 1024).toFixed(1)} KB  webVersionCode=${webVersionCode}（${webVersion}）`);
console.log(`APK：v${apkInfo.versionName}（${apkInfo.versionCode}）  ${(apkInfo.size / 1024).toFixed(1)} KB`);
console.log(`更新清单：${manifestPath}`);
console.log('现在可以重启电脑端服务（或确认已在运行），手机 App 会在下次启动时检查/应用更新。');

// 3) 可选：生成 GitHub Releases 云端发布目录（云端清单使用绝对下载地址）
if (githubArg) {
  let repo = String(githubArg).trim().replace(/^https?:\/\/github\.com\//i, '').replace(/^\/+|\/+$/g, '');
  repo = repo.replace(/\.git$/i, '');
  const m = repo.match(/^([\w.-]+)\/([\w.-]+)$/);
  if (!m) throw new Error('--github 需要 owner/repo，例如 yourname/gato-updates');
  repo = `${m[1]}/${m[2]}`;
  const cloudDir = path.join(ROOT, 'release-cloud');
  fs.rmSync(cloudDir, { recursive: true, force: true });
  fs.mkdirSync(cloudDir, { recursive: true });
  const releaseTag = webOnly ? `v${webVersion}` : `v${apkInfo.versionName}`;
  const apkTag = `v${apkInfo.versionName}`;
  const dl = `https://github.com/${repo}/releases/download`;
  const cloudManifest = JSON.parse(JSON.stringify(manifest));
  cloudManifest.apk.url = `${dl}/${apkTag}/gato.apk?v=${apkInfo.versionName}`;
  cloudManifest.web.url = `${dl}/${releaseTag}/${webZipName}?v=${webVersion}`;
  fs.writeFileSync(path.join(cloudDir, 'manifest.json'), JSON.stringify(cloudManifest, null, 2) + '\n', 'utf8');
  fs.copyFileSync(webZipPath, path.join(cloudDir, webZipName));
  const cloudFiles = ['manifest.json', webZipName];
  if (!webOnly && fs.existsSync(DOWNLOAD_APK)) {
    fs.copyFileSync(DOWNLOAD_APK, path.join(cloudDir, 'gato.apk'));
    cloudFiles.push('gato.apk');
  }
  console.log('');
  console.log('=== GitHub Releases 云端发布 ===');
  console.log(`仓库：${repo}`);
  console.log(`Release 标签：${releaseTag}（APK 下载地址指向 ${apkTag} 的 gato.apk）`);
  console.log(`云端发布目录：${cloudDir}`);
  console.log(`需要上传的文件：${cloudFiles.join('、')}`);
  console.log(`固定更新地址：https://github.com/${repo}/releases/latest/download`);
  console.log(`固定清单地址：https://github.com/${repo}/releases/latest/download/manifest.json`);
  console.log('上传后把固定更新地址填到 App 的「设置 → 应用更新 → 云端更新地址」，或构建 APK 时用 SG_CLOUD_UPDATE_BASE 内置。');
  console.log('也可以在设置 GITHUB_TOKEN 后运行：node scripts/upload-github-release.mjs --repo ' + repo + ' --tag ' + releaseTag + ' --dir release-cloud');
}
