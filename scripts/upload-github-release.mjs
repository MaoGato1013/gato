/**
 * 把 release-cloud 目录上传到 GitHub Releases（需要 GITHUB_TOKEN 环境变量）。
 * 用法：
 *   GITHUB_TOKEN=ghp_xxx node scripts/upload-github-release.mjs --repo 用户名/仓库 --tag v2.2.0 --dir release-cloud
 * 权限：fine-grained token 需要目标仓库的 Contents: Read and write；classic token 需要 repo 权限。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function arg(name, fallback = '') {
  const i = process.argv.indexOf(name);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : fallback;
}
const repo = arg('--repo').replace(/^https?:\/\/github\.com\//i, '').replace(/^\/+|\/+$/g, '').replace(/\.git$/i, '');
const tag = arg('--tag');
const dirArg = arg('--dir', 'release-cloud');
const dir = path.isAbsolute(dirArg) ? dirArg : path.join(ROOT, dirArg);
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
const notes = arg('--notes', `Gato ${tag} 云端更新`);

if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('需要 --repo owner/repo');
if (!tag) throw new Error('需要 --tag，例如 v2.2.0');
if (!token) throw new Error('需要环境变量 GITHUB_TOKEN（GitHub → Settings → Developer settings → Personal access tokens）');
if (!fs.existsSync(dir)) throw new Error('找不到发布目录：' + dir);
const files = fs.readdirSync(dir).filter((f) => fs.statSync(path.join(dir, f)).isFile()).sort((a, b) => (a === 'manifest.json' ? 1 : b === 'manifest.json' ? -1 : a.localeCompare(b)));
if (!files.length) throw new Error('发布目录为空：' + dir);

const apiBase = 'https://api.github.com';
async function gh(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'gato-release-uploader',
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { res, data };
}

console.log(`仓库：${repo}  标签：${tag}  目录：${dir}`);
const existing = await gh(`${apiBase}/repos/${repo}/releases/tags/${encodeURIComponent(tag)}`);
let release = null;
if (existing.res.status === 200) {
  release = existing.data;
  console.log(`已存在 Release #${release.id}，将替换同名附件`);
} else if (existing.res.status === 404) {
  const created = await gh(`${apiBase}/repos/${repo}/releases`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tag_name: tag, name: tag, body: notes, draft: false, prerelease: false, make_latest: 'true' }),
  });
  if (created.res.status !== 201) throw new Error(`创建 Release 失败：HTTP ${created.res.status} ${JSON.stringify(created.data)}`);
  release = created.data;
  console.log(`已创建 Release #${release.id}`);
} else {
  throw new Error(`查询 Release 失败：HTTP ${existing.res.status} ${JSON.stringify(existing.data)}`);
}

const assetsRes = await gh(`${apiBase}/repos/${repo}/releases/${release.id}/assets?per_page=100`);
const existingAssets = Array.isArray(assetsRes.data) ? assetsRes.data : [];
const byName = new Map(existingAssets.map((a) => [a.name, a]));
for (const name of files) {
  const full = path.join(dir, name);
  const old = byName.get(name);
  if (old) {
    const del = await gh(`${apiBase}/repos/${repo}/releases/assets/${old.id}`, { method: 'DELETE' });
    if (del.res.status !== 204) throw new Error(`删除旧附件 ${name} 失败：HTTP ${del.res.status}`);
  }
  const buf = fs.readFileSync(full);
  const up = await fetch(`https://uploads.github.com/repos/${repo}/releases/${release.id}/assets?name=${encodeURIComponent(name)}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': name.endsWith('.json') ? 'application/json' : 'application/octet-stream',
      'Content-Length': String(buf.length),
      'User-Agent': 'gato-release-uploader',
    },
    body: buf,
  });
  const upText = await up.text();
  if (!up.ok) throw new Error(`上传 ${name} 失败：HTTP ${up.status} ${upText.slice(0, 300)}`);
  console.log(`已上传 ${name}（${(buf.length / 1024).toFixed(1)} KB）`);
}

console.log(`Release 页面：${release.html_url}`);
console.log(`固定更新地址：https://github.com/${repo}/releases/latest/download`);
