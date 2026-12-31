# Gato 云端更新（GitHub Releases）使用说明

从 **v2.2.1 / versionCode 11** 起，Gato 支持从 GitHub Releases 获取更新：手机不需要和电脑在同一个 Wi-Fi，电脑关机也能更新。旧版 APK（v2.1.x 及更早）没有云端更新地址和原生清单读取能力，需要先安装一次 `Gato-v2.2.1.apk`。

## 一次性准备

1. 注册/登录 GitHub（https://github.com）。
2. 新建一个公开仓库，本机当前使用的仓库是 **`MaoGato1013/paydan`**（公开仓库；需要你在 GitHub 上创建它；可以只建空仓库，不需要初始化 README）。
3. 记下固定更新地址：

   ```
   https://github.com/MaoGato1013/paydan/releases/latest/download
   ```

   例如：`https://github.com/MaoGato1013/paydan/releases/latest/download`。

## 生成云端发布文件

在 `D:\dfy\gato-next` 下执行（需要本地已构建 APK）：

```bat
cd /d D:\dfy\gato-next
node scripts\publish-update.mjs --github MaoGato1013/paydan --notes "Gato v2.2.1" --web-notes "界面更新说明"
```

或在 Git Bash 中：

```bash
cd /d/dfy/gato-next
./node/node.exe scripts/publish-update.mjs --github MaoGato1013/paydan --notes "Gato v2.2.1" --web-notes "界面更新说明"
```

会生成：

- `release-cloud/manifest.json`（已写入 GitHub 绝对下载地址）
- `release-cloud/web-34.zip`
- `release-cloud/gato.apk`（完整包才有）
- 控制台会打印 **Release 标签**（例如 `v2.2.1`）和需要上传的文件列表

以后只发界面热更新时：

```bash
./node/node.exe scripts/publish-update.mjs --web-only --github MaoGato1013/paydan --web-notes "界面更新说明"
```

此时 `release-cloud/` 只有 `manifest.json` 和 `web-XX.zip`；APK 下载地址仍指向之前上传过 `gato.apk` 的 Release，所以不要删除带 `gato.apk` 的旧 Release。

## 上传到 GitHub Releases

### 方式一：网页手动上传（最简单，免费）

1. 打开仓库 → Releases → **Draft a new release**。
2. Tag 填控制台打印的标签，例如 `v2.2.1`（必须一致；以后发界面更新用新界面版本号，如 `v2.2.1`）。
3. Title 随意；把 `release-cloud/` 里的 **manifest.json、web-34.zip、gato.apk** 全部拖进附件区。
4. 确认不是 Draft，点 **Publish release**。
5. 等几十秒，访问 `https://github.com/MaoGato1013/paydan/releases/latest/download/manifest.json` 能看到 JSON 即可。

### 方式二：命令行自动上传

1. GitHub → Settings → Developer settings → Personal access tokens → 生成一个有目标仓库 **Contents: Read and write** 权限的 token。
2. 执行：

```bash
GITHUB_TOKEN=ghp_xxx ./node/node.exe scripts/upload-github-release.mjs --repo MaoGato1013/paydan --tag v2.2.1 --dir release-cloud
```

脚本会自动创建/复用该 tag 的 Release、替换同名附件并上传；token 只在本机环境变量中使用。

## 让 App 使用云端更新

### 推荐：把云端地址内置进 APK

构建手机网页和 APK 时设置环境变量：

```bash
SG_CLOUD_UPDATE_BASE="https://github.com/MaoGato1013/paydan/releases/latest/download" \
SG_DEFAULT_SERVER="http://电脑IP:3777" \
./node/node.exe scripts/build-mobile-web.mjs
```

然后重新执行 Gradle `assembleRelease` 并 `publish-update`。这样所有安装这个 APK 的手机默认都从云端检查更新，无需设置。

### 也可以装好后在 App 里填

1. 安装 `Gato-v2.2.1.apk`（电脑上的 `apk/Gato-v2.2.1.apk` 或桌面 `Gato-v2.2.1.apk`）。
2. 打开 Gato → 设置 → 应用更新 → **云端更新地址**：
   填入 `https://github.com/MaoGato1013/paydan/releases/latest/download` → 保存。
3. 点「检查更新」。以后每次启动 App 都会先从云端检查；有界面热更新会自动应用；新版 APK 会提示下载安装。
4. 云端更新地址留空时，回退到原来的电脑端更新。

## 以后每次更新的流程

1. 改代码、改界面。
2. 如果只改界面：执行 `publish-update.mjs --web-only --github 用户名/仓库 ...`，把 `release-cloud/` 里的 `manifest.json`、`web-XX.zip` 传到新 tag 的 Release。
3. 如果改了原生/APK：重新构建 APK，执行 `publish-update.mjs --github 用户名/仓库 ...`（不加 `--web-only`），把 `manifest.json`、`web-XX.zip`、`gato.apk` 传到新 Release。
4. 手机启动时自动检查云端；无需电脑在同一 Wi-Fi。

## 注意

- Release 标签要与脚本打印的一致；`releases/latest` 只指向**最新发布且非 draft** 的 Release。
- 附件名必须保持 `manifest.json`、`gato.apk`、`web-<webVersionCode>.zip`。
- 更新清单通过 App 原生网络读取（`GatoNative.fetchText`），不受 WebView 跨域限制；APK/界面包仍用 SHA-256 校验。
- GitHub 在国内部分网络可能较慢或不稳定；如果实际不可用，可在 App 里把云端地址换成对象存储/自建服务器地址，清单格式相同。
- 如果 APP 未内置地址，需要每台手机在设置里填一次云端更新地址；建议最终把地址内置进分发的 APK。
- APK 已内置 `https://github.com/MaoGato1013/paydan/releases/latest/download`。仓库 `MaoGato1013/paydan` 与 Release `v2.2.1` 已创建并上传完成（gato.apk、web-34.zip、manifest.json）；之后发版按上面的步骤生成并上传新 Release 即可。上传用的临时 token 已删除；如需再次自动上传，可重新授权/生成 token。
