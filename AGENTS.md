# AGENTS.md — Gato 开发/交接说明（给 Codex 和自动化代理）

本文件是给 Codex、AI 代理和接手开发者看的项目说明书。开始改代码前请先读完，并优先遵守这里的约束。

## 项目是什么

Gato 是一个摄影排单 + 动作参考 App，包含：

- **电脑端**：Node 24 + SQLite（`node:sqlite`），`server.mjs`，默认端口 `3777`，无 npm 依赖。
- **手机端**：Android WebView 壳（`com.shiguang.studio`，minSdk 26、targetSdk 34、compileSdk 35），离线网页在 `mobile/www`，本地数据在 IndexedDB（`shiguang-mobile`）。
- **云端更新**：GitHub Releases（仓库 `MaoGato1013/paydan`），APK + 界面热更新 zip + `manifest.json`。
- **未来云端**：只计划给「共享动作库 / 共享角色库」用；排单、客户、套餐、收款、作品等基本数据必须留在各自手机本地，**不要再引入电脑同步或云同步这些基本数据**。

当前版本（2027-01-01）：**界面 v2.10.1 / webVersionCode 48，APK v2.8.0 / versionCode 15**。

## 重要目录与地址

| 用途 | 位置 |
|---|---|
| 本机私有工作目录 | `D:\dfy\gato-next`（含签名 keystore 和完整 git 历史；**不要把此 git 历史直接推公开**） |
| 公开源码仓库 | https://github.com/MaoGato1013/gato （干净导出；main） |
| 云端更新/Release 仓库 | https://github.com/MaoGato1013/paydan |
| 最新 Release | https://github.com/MaoGato1013/paydan/releases/tag/v2.10.1 |
| 线上运行目录（PC） | `D:\dfy\shiguang-studio` |
| 生产数据 | `D:\dfy\shiguang-studio\data\studio.db` + `data\uploads`（**不要删除/重置/塞测试数据**） |
| 测试数据 | `D:\dfy\gato-next\.test-data` |
| 测试脚本/发布产物 | `D:\dfy\_work`（Playwright 脚本、APK、release-cloud、公开源码导出） |
| 发布签名 keystore | `mobile/android/keystore/shiguang.keystore`（只在本地，绝不入库；密码见本地被忽略的说明/你本地记录） |
| 本机 GitHub token | `D:\dfy\_work\.github-token`（仅本机，绝不入库/不入聊天） |
| 公开源码导出脚本 | `D:\dfy\_work\export-public.py`（从私有工作目录生成干净 `D:\dfy\_work\gato-public`） |

## 当前功能/约束（不要回退）

- 维护流程先给方案，等用户明确确认后再修改、验证和发布。
- v2.9.0 加入摄影 / 妆娘两个工作台。旧手机数据继续使用 IndexedDB 原键，妆娘使用同库的 makeup/ 前缀。桌面按请求区分原数据库和独立妆娘数据库。两边只共享冲突时段。备份 v2 保存两个板块，恢复 v1 仅替换摄影板块。

- **纯手机单机版**：手机端 `SG_STANDALONE = true`（`scripts/build-mobile-web.mjs` 注入），`mobile/src/offline.js` 会忽略旧电脑地址、不发起同步；手机端没有「电脑同步」入口，也没有走电脑的 AI 入口。
- **云端更新**：构建时必须内置 `SG_CLOUD_UPDATE_BASE=https://github.com/MaoGato1013/paydan/releases/latest/download`。应用更新只显示云端更新；打开 App 有更新时弹窗（立即更新/暂不更新）；下载有进度框。
- **离线 AI 标签**：v2.7.0 起内置 MobileCLIP-S0（`public/vendor/offline-ai/`：`vision_model_fp16.onnx` + `ort-wasm-simd-threaded.wasm` + `ort.js` + `tags.json`，约 22MB 模型 + 15MB 运行库）。只在 APK 里，**不进入热更新 zip**（`scripts/publish-update.mjs` 排除 `vendor/offline-ai/` 与 `vendor/vosk/`）。动作/作品查看页「离线 AI 识别」只补充标签、标题为空时给建议；不覆盖已有标签/口令；不做角色识别、不做动作口令。
- **离线语音**：Vosk 中文小模型 `public/vendor/vosk/model.bin`，原生 `AudioRecord` 采集 PCM，`GatoNative.startPcmCapture` 等；同样只在 APK，不进热更新包。
- **UI**：v2.8.0 整合了用户用 Google 改的 macOS 风格前端（程序坞/流体底栏、顶栏、分组侧栏、命令面板 `Ctrl/⌘+K`、全局数据脱敏）。**全局数据脱敏默认开启**（`localStorage: gato-privacy`；默认 true），只影响显示、不改数据；顶部/设置里可切换。
- **不要重新加入 Google Fonts 或其它在线字体/CDN**；离线必须可用。
- 手机默认电脑地址为空；APK 内不能出现任何电脑 IP、签名密码、用户数据。
- 手机端不要重新加回「AI 走电脑」/「电脑同步」；桌面端保留这些旧功能代码可以，但手机端必须隐藏/禁用。
- 隐私保护：公开源码不能包含 keystore、签名密码、token、APK、用户数据、预览截图（`预览图/`）、`.test-data`、生成目录（`mobile/www`、`mobile/android/app/src/main/assets/www`）。

## 版本号规则（每次发版同时改）

1. `package.json`：`version`、`webVersionCode`（递增）
2. `server.mjs`：`VERSION`
3. `mobile/src/offline.js`：默认版本 fallback
4. `mobile/android/app/build.gradle`：`versionCode`、`versionName`
5. `mobile/android/app/src/main/java/com/shiguang/studio/MainActivity.java`：`GatoApp/x.y.z`（UA，两处）
6. `public/app.js` 顶部更新日志 `CHANGELOG` 加一条
7. 文档：`README.md`、`使用说明.txt`（保持 CRLF）、`mobile/README.md`、`参考分析-摄影助手.md`、`CREDITS.md`（如有新组件）

当前界面为 2.10.1（webVersionCode 48），APK 为 2.8.0（versionCode 15）。

## 构建环境（本机）

- Node：`D:\dfy\gato-next\node\node.exe`（Node 24；全局有 `node` 时可直接用 `node`）
- JDK：`C:\Program Files\Microsoft\jdk-21.0.6.7-hotspot`
- Android SDK：`D:\dfy\_android\sdk`
- Gradle：`D:\dfy\_android\gradle\gradle-8.11.1\bin\gradle.bat`
- Playwright/Edge：`C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe`
- Python（带 numpy/Pillow）：`C:\Users\罗润林\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe`

（换机器时这些路径要改成新机器的；项目运行本身**无 npm 依赖**，但 Codex CLI 需要 Node 20+ / npm。）

## 构建 / 发布流程

在 `D:\dfy\gato-next`（Git Bash 示例；当前机器用 `./node/node.exe`）：

```bash
# 1) 生成手机网页（必须保留云端更新地址；默认不内置电脑地址 + 单机模式）
SG_DEFAULT_SERVER="" \
SG_CLOUD_UPDATE_BASE="https://github.com/MaoGato1013/paydan/releases/latest/download" \
./node/node.exe scripts/build-mobile-web.mjs

# 2) 构建 APK（会带上 public/vendor/offline-ai、vosk 等）
export JAVA_HOME="/c/Program Files/Microsoft/jdk-21.0.6.7-hotspot"
cd mobile/android
cmd.exe //c "D:\\dfy\\_android\\gradle\\gradle-8.11.1\\bin\\gradle.bat" assembleRelease --console=plain
cd ../..

# 3) 打包热更新 + 云端发布目录（release-cloud/：gato.apk、web-XX.zip、manifest.json）
./node/node.exe scripts/publish-update.mjs --github MaoGato1013/paydan \
  --notes "Gato vX.Y.Z：..." --web-notes "vX.Y.Z：..."

# 只发界面（不改 APK）：加 --web-only
./node/node.exe scripts/publish-update.mjs --web-only --github MaoGato1013/paydan --web-notes "..."

# 4) 上传 GitHub Release（token 从本机文件/环境读取，不要打印）
GITHUB_TOKEN="$(cat /d/dfy/_work/.github-token)" \
./node/node.exe scripts/upload-github-release.mjs --repo MaoGato1013/paydan --tag vX.Y.Z --dir release-cloud

# 5) 部署到线上运行目录（D:\dfy\shiguang-studio）
# 先停 3777（以及测试端口 3800，避免 start.mjs 误判已在运行），再同步：
python _work/sync-prod.py   # 脚本在 D:\dfy\_work
cd /d/dfy/shiguang-studio && ./node/node.exe start.mjs
# 验证：curl http://127.0.0.1:3777/api/info 与 /update/manifest.json
```

注意：

- `scripts/publish-update.mjs --github` 会生成 `release-cloud/`，云端清单里的 URL 会带 `?v=版本`（避免 GitHub 资源缓存）；本地 `public/update/manifest.json` 仍是相对地址。
- `upload-github-release.mjs` 先上传其它附件，**最后上传 `manifest.json`**；网络可能超时，重试即可。上传后必须检查 `https://github.com/MaoGato1013/paydan/releases/latest/download/manifest.json` 的版本和附件下载（尤其 web zip 是否 200）。
- APK 必须用本地原 keystore 签名；否则老手机无法覆盖安装。**绝不要用 Google 或其他外部生成的 APK 直接发更新**——先提取前端、合并回源码、用本项目重新构建。
- 当前构建脚本默认云端地址来自环境变量；公开源码仓库里没有内置地址（构建时必须传）。
- 生产环境不要重启/覆盖测试数据；当前线上数据（截至 v2.8.0）：排单 2、动作 0、套餐 2（用户可能在用，以实际查询为准，不要假设数量固定）。

## 测试

- 测试脚本在 `D:\dfy\_work\*.mjs`，用 Playwright-core + 本机 Edge。
- 手机页面静态服务：`node _work/static-server.mjs`（3901 端口，服务 `mobile/www`）；服务会锁 `mobile/www`，**重新 build-mobile-web 前必须停掉**。
- 测试移动端设置：`gato-onboarding-v1=1`；mock `window.GatoNative`（`getAppVersion` / `fetchText` / `applyWebUpdate` / `downloadAndInstallApk`）。
- 回归重点：离线 AI（`window.__offlineAITag(dataUrl)`）、云端更新弹窗、离线语音入口、纯手机单机（无 `#mobileSyncChip`/无电脑同步）、隐私脱敏、命令面板、程序坞/底栏导航。
- 测试时不要向生产写数据；线上检查用只读 API（`/api/info`、`/api/bootstrap`）或 3800 staging（`.test-data`）。

## 同步公开源码

公开仓库 `MaoGato1013/gato` 是**干净导出**，不是私有工作目录的 git 历史（私有历史里有 keystore/密码）。

```bash
python D:\dfy\_work\export-public.py      # 生成 D:\dfy\_work\gato-public（排除密钥/APK/数据/生成目录/预览图）
cd D:\dfy\_work\gato-public
git init -b main && git add -A && git commit -m "..."
# 用 token 的 Basic 头推送到 gato（不要把 token 写进 URL/日志）
GITHUB_TOKEN="$(cat /d/dfy/_work/.github-token)"
AUTH="$(printf 'x-access-token:%s' "$GITHUB_TOKEN" | base64 -w0)"
git -c http.extraheader="Authorization: Basic ${AUTH}" push -f https://github.com/MaoGato1013/gato.git main:main
```

如换机器：把 `mobile/android/keystore/shiguang.keystore`、签名密码/alias、`_work/.github-token`（或新 token）、以及线上 `data` 备份**私密**带过去；不要放进公开仓库。

## 当前待办/后续方向

1. **共享动作库 / 共享角色库云端**：尚未实现；需要真正的云端后端（GitHub Releases 只能放更新，不能收用户上传和检索）。设计建议：手机本地动作/角色库保持私有，另加“共享”入口；只上传动作图/角色图及标题、标签、口令、角色信息；所有人可见；本人/管理员可删；基本数据（排单/客户/套餐/收款/作品）绝不上云。需先定云端服务器/对象存储（用户在国内，考虑轻量云服务器或国内对象存储）。
2. **离线 AI**：当前仅 MobileCLIP-S0 标签+标题建议；不识别角色/动作口令。可扩充标签词表或换同级轻量模型，但不要引入 1.5–4GB 大模型（用户明确要求轻量、APK 不宜更大）。
3. 桌面端旧功能（电脑同步/AI 走电脑）仍在电脑版代码里，手机端已隐藏禁用；除非用户要求，不要重新在手机端启用。
4. 用户已把源码公开在 `MaoGato1013/gato`；更新仓库 `paydan` 公开。不要泄露 token/keystore/生产数据。

## 给 Codex 的第一条指令建议

> 打开 `D:\dfy\gato-next`，先读 `AGENTS.md`、`README.md`、`mobile/README.md`；检查当前版本和 `git status`；不要动 `mobile/android/keystore` 和 `data`；不要重新引入电脑同步或在线字体；改动后按 AGENTS.md 的构建/发布流程验证并更新 `MaoGato1013/gato` 公开源码。
