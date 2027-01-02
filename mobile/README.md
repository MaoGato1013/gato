# 手机离线版（Android）

## 结构

```
mobile/
├─ src/offline.js       手机离线数据层（核心：离线 API、同步队列、AI 转发、本机备份/恢复）
├─ vendor/fflate.js     本地备份 zip 读写（MIT，含 LICENSE；由构建脚本复制到 www/vendor）
├─ www/                 构建出的手机网页资源（index.html、app.js、styles.css、offline.js、vendor…）
├─ android/             Android WebView 壳工程
│  ├─ app/src/main/java/com/shiguang/studio/MainActivity.java（WebView 壳、GatoNative 桥、更新器、语音/相册/截屏桥）
│  ├─ app/src/main/java/com/shiguang/studio/OverlayService.java（悬浮图源前台服务）
│  ├─ app/src/main/assets/www/     由 scripts/build-mobile-web.mjs 同步过来的网页资源（含 vendor/human、vendor/libarchive 等离线资源）
│  ├─ app/src/main/res/            图标、主题、应用名
│  ├─ keystore/shiguang.keystore   发布签名（密码由本地维护，别名 shiguang）
│  ├─ build.gradle / settings.gradle / app/build.gradle
└─ README.md
```

APK 成品在 `../apk/Gato-v2.8.0.apk`；`../public/download/gato.apk` 是同一份，供电脑端提供手机下载。

## 工作方式

- **本地页面**：WebView 加载 `http://app.local/index.html`，由 `MainActivity.shouldInterceptRequest` 从 APK 的 `assets/www` 返回文件；因此页面来源是固定的 `http://app.local`，不依赖电脑，也能正常使用 IndexedDB。
- **本地数据**：`offline.js` 用 IndexedDB（库名 `shiguang-mobile`）保存：
  - `kv/snapshot`：业务数据快照（设置、套餐、排单、动作元数据、动作集；不含 blob URL）
  - `kv/outbox`：待同步操作队列 + 临时 ID → 真实 ID 映射
  - `kv/config`：电脑地址、临时 ID 序号、最近同步时间
  - `images`：动作原图/缩略图 Blob（服务端图片 key 为 `srv/<filename>`，手机离线新建的为 `local/<临时id>/orig|thumb`）
- **离线 mini 后端**：`offline.js` 内部按电脑端相同 API 语义处理所有写操作（排单、收款、套餐、动作上传、动作集、设置），并追加同步操作。
- **同步循环**：约每 5 秒检查一次，本地写操作后约 0.3 秒尝试同步：
  1. `GET /api/info` 判断是否连上电脑（已在线时跳过）；
  2. 按队列顺序重放操作（临时 ID 通过映射替换；4xx 冲突会跳过并计数，网络错误/5xx 保留重试）；
  3. 若当前没有打开的弹窗/编辑表单，拉取 `GET /api/bootstrap`，下载缺失的动作图片到 IndexedDB；
  4. 用电脑端快照替换本地快照，重置映射，通知 `app.js` 重新加载界面。
- **界面**：直接复用 `public/` 的 `app.js / styles.css`。`window.SG_MOBILE` 存在时 `app.js` 进入手机模式：
  - 所有 API 调用走 `SG_MOBILE.api`；图片 URL 由 `offline.js` 物化为 `blob:` URL；
  - 设置页显示「电脑同步」「本机备份」卡片，不显示 AI Key 输入、二维码；
  - 顶部显示同步状态芯片；电脑端 AI 调用由 `offline.js` 转发到电脑端 `/api/poses/:id/ai-tag`；
  - 动作口令（体态/手部道具/视线/机位建议）在查看页可编辑，随 `PUT /api/poses/:id` 同步；AI 只补全空白口令；「现在拍」是纯前端模式，数据来自排单已关联的动作；查看页的抖音/小红书链接在手机里由系统浏览器打开；
  - `window.SG_HANDLE_BACK()` 供 Android 返回键调用。
- **跨域**：电脑端只放行 `http://app.local`、`https://app.local`、`localhost/127.0.0.1` 及环境变量 `STUDIO_CORS_ORIGINS` 中列出的来源；`OPTIONS` 预检返回 204。
- **APK 壳**：`MainActivity` 仅做 WebView、资源拦截、文件选择（相册多选限制 JPG/PNG/WebP/GIF/AVIF；`.zip` 备份文件走文档模式）、外链/电话跳转、返回键处理、`GatoNative` 备份写入桥；无第三方 Android 依赖。新增的 `GatoNative` 桥方法：
  - `beginBackup(name)`：在「下载/GatoBackup」创建 zip 输出流（Android 10+ 用 MediaStore Downloads + `IS_PENDING`；Android 8–9 用 App 专属外部下载目录），返回 `OK` / `ERR:...`；
  - `writeBackupChunk(base64)`：按块写入，返回 `OK:<字节数>`；
  - `endBackup()`：收尾并返回 `OK:<保存位置>`；`cancelBackup()`：失败时删除半成品。

## v2.1.0 新增原生能力

- **语音排单**：`GatoNative.startVoiceInput()` / `stopVoiceInput()` 使用系统 `SpeechRecognizer`（中文，支持部分结果），结果通过 `window.__gatoVoiceResult(text, isFinal)`、错误通过 `window.__gatoVoiceError(msg)` 回调页面；首次使用申请 `RECORD_AUDIO`（`REQUEST_VOICE`），权限结果回调里自动开始识别。语音识别可用性、离线语言包取决于手机系统；未打包第三方离线语音模型。
- **保存图片到相册**：`GatoNative.saveImageToGallery(base64, name)`：Android 10+ 写入 `MediaStore.Images`（`Pictures/Gato`，`IS_PENDING`），Android 8–9 写应用图片目录并 MediaScanner 扫描；返回 `{ok, saved}` 或 `{ok:false, error}`。
- **悬浮图源**：`GatoNative.startOverlay()` 检查 `Settings.canDrawOverlays`，未授权时打开「显示在其他应用上层」设置并返回说明；授权后 `startForegroundService(OverlayService)`。悬浮条包含 Gato / 抖音 / 小红书 / ×，可拖动；通知常驻（Android 8+ 通知渠道 `gato_overlay`）。`stopOverlay()` 停止服务；通知/悬浮条 × 也可停止。Manifest 增加 `SYSTEM_ALERT_WINDOW`、`FOREGROUND_SERVICE`、`FOREGROUND_SERVICE_SPECIAL_USE`、`POST_NOTIFICATIONS`，服务声明 `foregroundServiceType="specialUse"`。
- **截屏收集**：`GatoNative.getRecentScreenshots(limit)`：首次申请相册权限（Android 13+ `READ_MEDIA_IMAGES`，≤12 `READ_EXTERNAL_STORAGE`），按 `DATE_ADDED DESC` 查询 MediaStore，只保留名称含 `Screenshot` / `截屏` 或所在路径含 `Screenshot` 的图片；读取字节以 Base64 返回 `{ok:true, items:[{name,mime,dataBase64}]}`（单张 ≤12MB，最多 12 张）。权限结果通过 `window.__gatoMediaPermission(granted)` 回调页面，授权后自动继续读取。
- **文件选择器**：接受 `zip / rar / 7z / json` 时进入文档模式（MIME 包含 zip、rar、7z），图片仍为相册多选；供压缩包导入与备份恢复使用。
- **压缩包解压**：页面内 `libarchive.js`（WebAssembly）在 WebView 中本地解压 ZIP/RAR/7z，`worker-bundle.js` 与 `libarchive.wasm` 由 `shouldInterceptRequest` 从 assets/热更新目录提供；`MainActivity.guessMime` 增加 `.mjs`（JS）、`.wasm`（application/wasm）。
- **本地姿态分析**：`vendor/human/human.esm.js`（2MB）+ `models/movenet-lightning.json/.bin`（4.6MB）随 APK/热更新包分发，纯前端 CPU 推理，不需要网络与 Key。
- **App 内搜索直达（v2.1.1，v2.1.2 修复包可见性）**：`GatoNative.openSearchApp(platform, query)`：`douyin` 尝试 `snssdk1128://search?keyword=...` / `snssdk1128://search/result?keyword=...`（优先 `com.ss.android.ugc.aweme`，再尝试极速版）；`xhs` 尝试 `xhsdiscover://search/result?keyword=...` / `xhsdiscover://search?keyword=...` / `xhsdiscover://home/search_result?keyword=...`（`com.xingin.xhs`）。深链无法解析时打开已安装 App 并把搜索词写入系统剪贴板；App 未安装时回退浏览器。返回 `{ok, via: search|app|web, message}`。Android 11+ 必须在 Manifest 的 `<queries>` 中声明 `com.ss.android.ugc.aweme`、`com.ss.android.ugc.aweme.lite`、`com.xingin.xhs` 与 `snssdk1128` / `xhsdiscover` scheme，否则系统会隐藏已安装 App，导致只能退回浏览器；v2.1.2 已补上。
- **界面 v2.12.0（52）** 摄影与约妆的有单日历、当日计数；摄影同日多时段和多角色。
- **界面 v2.11.0（51）** 摄影排单可按日期查看，并显示当天的总单数和剩余待拍数。
- **界面 v2.10.3（50）** 退回已定档后，页面留在拍后处理列表。
- **界面 v2.10.2（49）** 标记已拍摄后停留在待拍摄列表，可继续处理下一单。
- **界面 v2.10.1（48）** 摄影卡片逐级切换、自动跟随。交付尾款计入当月收入。
- **界面 v2.10.0（47）** 摄影排单卡片支持快速改状态、交付收尾款和退回。
- **界面 v2.9.1（46）** 新增约妆自动计算尾款，编辑约妆时扣除累计已收款。
- **界面 v2.9.0（45）** 工作台顶部 Gato 右侧可切换摄影接单和妆娘接单，下次打开会进入上次选择的板块。两边分别保存订单、客户记录、收款、服务项目和素材。新版手机备份同时保存两边的图片和资料，旧版备份仅恢复到摄影板块。APK v2.8.0（15）。
- **界面 v2.8.1（44）**：打开「新增排单」时可以先浏览表单，点输入框时才弹出键盘。安装包为 v2.8.0（15）。
- **v2.8.0 新 UI**：整合谷歌修改的 macOS 风格前端（程序坞/流体底栏、顶栏、分组侧栏、命令面板、全局数据脱敏默认开启）；重新内置云端更新地址并用原签名重建 APK；移除 Google Fonts 在线依赖；保留离线 AI/语音/云端更新。
- **v2.7.0 离线 AI 标签**：内置 MobileCLIP-S0 轻量模型（vision fp16 22MB）+ onnxruntime-web WASM（15MB）+ 79 个标签词表；不联网；动作/作品查看页「离线 AI 识别」；APK 约 74MB；模型/运行库只在 APK，热更新包排除；纯手机单机版。
- **界面 v2.6.1（热更新，APK v2.4.0）**：纯手机单机版——移除手机端电脑同步、在线/离线/待同步显示、手机端 AI 走电脑入口；`SG_STANDALONE` 忽略旧电脑地址、不发起同步；数据只在本机；保留本机备份、云端更新、更新弹窗；修云端清单缓存与上传顺序（manifest 最后上传）。
- **界面 v2.5.0（热更新，APK v2.4.0）**：打开 App 有更新时弹窗推送（立即更新/暂不更新）；暂不更新本次不再弹，下次打开再提示；自动检查不再静默应用热更新，改为用户选择；下载仍显示进度框。
- **v2.4.0 下载进度界面**：原生 `downloadVerified` 进度回调 + AlertDialog 进度框（标题/进度条/已下载 MB/总大小/百分比）；热更新与 APK 更新都显示；下载完成提示校验或打开安装器；APK 需安装一次。
- **界面 v2.3.1（热更新，APK v2.3.0）**：随机动作页点击搜索标签/清空/语音/切分类以及角色库「搜动作」不再聚焦搜索框、不弹输入法；仅点击搜索框才弹。
- **v2.3.0 隐私保护**：APK 默认电脑地址为空（不再内置 IP）；界面/离线同步错误提示中的 IP 示例改为「电脑IP」；更新日志清理个人 GitHub 账号；分享给朋友不会自动连你的电脑；云端 Release v2.3.0。
- **界面 v2.2.2（热更新，APK v2.2.1）**：应用更新页只显示云端更新（去掉云端地址输入、连电脑提示和电脑端来源显示）；电脑端更新保留为隐藏兜底；电脑同步不变。
- **v2.2.0 云端更新**：`GatoNative.fetchText(url)` 原生读取 HTTPS 更新清单；设置→应用更新可填云端地址（优先云端、回退电脑端）；`publish-update.mjs --github owner/repo` 生成 `release-cloud/`；`upload-github-release.mjs` 用 `GITHUB_TOKEN` 创建 Release 并上传；详见 GITHUB-云端更新.md。
- **界面 v2.1.27（热更新，APK v2.1.11）**：底栏「动作」直接进入随机动作页（原在线图源）；本地动作库从顶部「动作库」标签进入；在线图源统一改名「随机动作」（底栏按钮仍叫「动作」）。
- **界面 v2.1.26（热更新，APK v2.1.11）**：在线图源新版（搜索框含清空/离线语音麦克风、拍照姿势/漫展场照/角色立绘三类、搜抖音/搜小红书、分组搜索标签+换一批；角色标签用自己的角色库+通用角色）。
- **界面 v2.1.25（热更新，APK v2.1.11）**：防复制修正——输入框聚焦时复制页面其他文字也拦截；复制按钮降级（非安全上下文）仍可用。
- **界面 v2.1.24（热更新，APK v2.1.11）**：全站非输入区域禁止选择/复制/长按菜单（CSS user-select + JS selectstart/contextmenu/copy/cut/dragstart）；输入框/文本域保持可选可复制粘贴；复制按钮仍可用。
- **界面 v2.1.23（热更新，APK v2.1.11）**：场照被占用时段只做变暗+划线视觉提示，仍可选择并带入时间（不再 disabled）；选中高亮。
- **界面 v2.1.22（热更新，APK v2.1.11）**：场照模糊时段中，当天已被其他排单占用的时段变暗+划线并禁用（同日、未取消、时间重叠；编辑排除自身；已取消不占；编辑时准确时间匹配时段自动高亮）。
- **界面 v2.1.21（热更新，APK v2.1.11）**：场照模糊时间改为 10:00–17:00 的 25 分钟时段（17 段，最后 16:40–17:00）；点时段同时带入准确时间；场照精准标签移除预设时间；正片保持原预设。`timeFuzzy` 校验允许 `HH:MM–HH:MM` 时段；时段与准确时间相同时列表/详情只显示一次范围。
- **界面 v2.1.20（热更新，APK v2.1.11）**：新增「正片 / 场照」两种排单模式（右上角切换、记住上次类型）；正片显示套餐、地点只存 location；场照隐藏并清空套餐、活动/地点按 / 拆分、状态|全款、定金|尾款；列表/详情/复盘有类型徽章，排单页可按类型筛选；订单新增 `orderType` 字段（SQLite/离线同步）。
- **界面 v2.1.19（热更新，APK v2.1.11）**：客户称呼+角色/CN 合并为整行「客户 / 角色 / CN」，活动/漫展+拍摄地点合并为整行「活动 / 漫展 / 拍摄地点」；按 `/` 分隔后保存时分别写回原字段；不写斜杠分别按客户称呼 / 拍摄地点处理；编辑时自动拼回。
- **界面 v2.1.18（热更新，APK v2.1.11）**：新增排单方案 A——窄屏强制两列（覆盖 ≤360px 折叠规则），客户称呼|角色、拍摄日期|紧凑时间格（模糊+准确两行）、活动|地点、状态|套餐、全款|定金、尾款|更多；更多展开为整行备注/QQ微信。
- **界面 v2.1.17（热更新，APK v2.1.11）**：新增排单「订单金额」改为可输入「全款」；填全款和定金，尾款只读自动 = 全款 − 定金；套餐带入全款；编辑同样自动重算。
- **界面 v2.1.16（热更新，APK v2.1.11）**：活动/漫展与拍摄地点并排、角色/CN 与状态并排；新增排单去掉订单金额输入，只留定金（左）|尾款（右），订单金额自动=定金+尾款（选套餐按套餐价自动带出尾款）；编辑仍可改订单金额。
- **界面 v2.1.15（热更新，APK v2.1.11）**：新增排单「备注」「QQ / 微信」收进底部「更多」折叠区（默认收起，编辑已有内容时自动展开，折叠提交不丢数据）。
- **界面 v2.1.14（热更新，APK v2.1.11）**：排单表单定金/尾款并排（定左尾右，自动联动订单金额）；修复表单弹层无法纵向滚动（`form[data-form="order"]` 改为 flex 纵向布局，`.modal-body` 触摸滚动，footer 固定）。
- **界面 v2.1.13（热更新，APK v2.1.11）**：排单表单去掉手机号，「QQ / 微信」移到最下面；拍摄时间两个入口合并为一行，点开底部面板用「模糊 / 精准」标签选择，两个字段仍独立保存。
- **界面 v2.1.12（热更新，APK v2.1.11）**：订单新增独立 `timeFuzzy` 字段（SQLite `orders.time_fuzzy`）；表单改为「模糊时间」「准确时间」两个入口，底部面板仍为模糊/精确标签，两者互不覆盖、分别保存；列表/详情/复盘/手机离线 `cleanOrderPayload` 同步支持。
- **界面 v2.1.10（热更新，APK 仍为 v2.1.6）**：拍摄时间改为底部面板「模糊 | 精确」；模糊含上午/中午/下午/晚上/全天；精确为开始/截止时:分滚轮（截止可不选，默认 +90 分钟）与预设时间；确认后才写回表单；Esc/Android 返回关闭面板。
- **界面 v2.1.9（热更新，APK 仍为 v2.1.6）**：精准时间模块移到模糊时间上方，两个小模块相邻显示；小时/分钟下拉与模糊预设功能不变。
- **界面 v2.1.8（热更新，APK 仍为 v2.1.6）**：精准时间改为小时/分钟四个下拉框（00–23 时、00–59 分），保留模糊时间与自动带入；套餐自动结束时间支持任意分钟。
- **界面 v2.1.7（热更新，APK 仍为 v2.1.6）**：排单表单的模糊时间与精准时间拆成两个独立模块；精准时间始终可见可改，手动修改会取消模糊时段选中；状态移到拍摄地点同一行。
- **v2.1.6 离线语音（需要新 APK）**：`vendor/vosk/` 内置 `vosk.js`（vosk-browser 0.0.8，Apache-2.0）与 `model.bin`（Vosk 中文小模型 `vosk-model-small-cn-0.22`，Apache-2.0，42MB）。新增原生桥 `GatoNative.startPcmCapture()` / `stopPcmCapture()`：`AudioRecord` 以 16k 单声道 PCM16 采集，按 200ms 块以 Base64 通过 `window.__gatoPcmChunk` 推给页面；页面用 `recognizer.acceptWaveformFloat` 离线识别，结果写入识别框；模型或麦克风不可用时退回系统语音。模型只在 APK assets 提供，`scripts/publish-update.mjs` 打包热更新时排除 `vendor/vosk/`，因此新版 APK 需要安装（约 50MB），界面热更新包仍约 6.5MB；WebView 对热更新目录缺失的 `/vendor/vosk/...` 自动回退 APK assets。`AudioRecord`、离线模型在真机 WebView 的加载/性能未实测。
- **v2.1.6 时间选择**：排单表单新增 上午/中午/下午/全天 模糊时段与 30 分钟步进下拉框，替代 `<input type="time">`。
- **界面 v2.1.5（热更新，APK 仍为 v2.1.2）**：排单与日历融合，两个页面顶部「排单 | 日历」标签切换；手机底栏 工作台 / 排单 / 动作 / 更多；作品入口移到「更多 → 个人作品」；进入日历仍高亮「排单」，进入作品高亮「更多」。
- **界面 v2.1.4（热更新，APK 仍为 v2.1.2）**：手机底栏合并为 工作台 / 排单 / 日历 / 动作 / 作品 / 更多；在线图源与角色库从「动作」工作区顶部标签进入并保持「动作」高亮；在线图源「清空」按钮改浅底深字。
- **界面 v2.1.3（热更新，APK 仍为 v2.1.2）**：动作库 / 在线图源 / 角色库 在侧边栏、手机底栏和页面顶部标签中集中分组；手机底栏变为 工作台 / 排单 / 日历 / 动作 / 在线 / 角色 / 更多；角色库点角色或「搜动作」追加到在线搜索词；在线搜索支持多标签追加、已选高亮与清空（12 个灵感标签）。
- **v2.1.2 小红书按钮配色**：`xhs-btn`（红底白字 #ff2442）。
- **v2.1.1 已移除内置示例动作**：服务端不再播种示例动作，生产数据库中的 16 张示例动作与图片已删除；新装或新数据从空动作库开始。
- **v2.1.0/v2.1.6 尚未真机验证**：以上 Java 原生能力已通过 Gradle 编译并打包，但当前环境没有 Android 真机/模拟器；系统语音、悬浮窗权限与通知、相册读写权限、MediaStore 截图读取、保存到相册、文件选择器需要安装后在真机确认。JS 侧语音/悬浮窗/截屏导入已用模拟 `GatoNative` 验证。

## 本机备份 / 恢复

`offline.js` 提供 `SG_MOBILE.exportBackup()`、`prepareBackupImport(file)`、`applyBackupImport()`、`discardBackupImport()`：

- 导出 zip：`manifest.json`（格式 `gato-backup`、`checkAlg: gato-hash-v1`、`check`、计数、图片文件表）、`data.json`（完整快照 + 去掉 Blob 的待同步队列 + 临时 ID 映射 + `tempSeq`）、`check.txt`、`images/<key>`（`srv/...` 与 `local/<tempId>/orig|thumb`）。
- 待同步队列里 `uploadPose` 的 `fileBlob`/`thumbBlob` 不写进 JSON，而是由 `images/local/<tempId>/orig|thumb` 保存；恢复时再挂回队列，因此**备份→恢复后仍能继续把离线创建的动作/排单同步到电脑**。
- 校验使用同步纯 JS 哈希（不依赖 `crypto.subtle`，因为 App 页面来源 `http://app.local` 不是安全上下文）；导入时校验格式/版本/清单/校验值/关键数组与未同步动作的原图。
- 恢复会写入 IndexedDB（保留当前电脑地址），设置一次性标记后 `location.reload()`；恢复后若已配对电脑，同步循环会按现有规则与电脑对齐（电脑端数据可能覆盖恢复结果，UI 中已提示）。
- 未设置 `window.GatoNative` 时（手机浏览器/PWA）退回浏览器下载；导出/恢复期间暂停同步循环，避免快照与队列不一致。
- 备份未加密，也没有「纯排单轻量备份」；参考 APK 的做法与取舍见根目录 `参考分析-摄影助手.md`。

## 应用内更新（热更新）

电脑端提供两个静态更新地址（`app.local` 页面通过 CORS 访问）：

- `/update/manifest.json`：更新清单（`app: 'shiguang-studio'`），格式见 `public/update/manifest.json`：
  - `apk`: `versionName / versionCode / url / size / sha256 / notes`
  - `web`: `versionName / versionCode / url / size / sha256 / builtAt / notes`
- `/update/web-<webVersionCode>.zip`：手机网页 `mobile/www` 的热更新包（由 `scripts/publish-update.mjs` 用 `lib/zip.mjs` 打包）。

### JS 端（`public/app.js`，随网页一起热更新）

- 启动后约 1.2 秒（仅 App 内、有 `GatoNative.applyWebUpdate/getAppVersion`）自动请求电脑端清单；`loadWebInfo()` 从 `build-info.json` 读取当前生效的界面版本 `webVersionCode`（热更新目录里的 build-info 优先于 APK 内置）。
- 自动检查：若 `manifest.web.versionCode > 当前界面版本`，直接调用 `GatoNative.applyWebUpdate(url, sha256, versionCode)` 并 `location.reload()`；同一会话用 `sessionStorage['gato-hot-tried-<code>']` 只尝试一次，失败不循环。若 `apk.versionCode > getAppVersion().versionCode`，只弹一次 toast 提示，不自动下载。
- 手动「检查更新」：显示「发现界面热更新」按钮（`mobile-apply-web-update`）与「发现新版 App」按钮（`mobile-install-update`）；安装按钮调用 `GatoNative.downloadAndInstallApk(url, sha256)`。
- 所有版本比较独立：界面版本看 `webVersionCode`，APK 版本看原生 `getAppVersion()`；热更新不会改变 APK 的 versionCode。
- 失败/未发布清单（HTTP 404）在自动检查时静默；手动检查会给出提示。

### 原生端（`MainActivity` / `UpdateProvider`）

- `shouldInterceptRequest` 优先从 `filesDir/webhot/current` 读取文件（校验路径不越界），缺失文件回退 `assets/www`。
- `GatoNative.getAppVersion()`：返回 `{versionName, versionCode}`。
- `GatoNative.applyWebUpdate(url, sha256, versionCode)`：下载 zip（≤60MB）→ SHA-256 校验 → 安全解压到 `webhot/staging`（拒绝 `..`、绝对路径、冒号、超 2000 项/100MB）→ 校验必需文件与 `build-info.json.webVersionCode` → 旧 `current` 移到 `prev`、staging 换成 `current`，失败回滚 → 返回 JSON。
- `GatoNative.downloadAndInstallApk(url, sha256)`：先检查 `canRequestPackageInstalls()`，未授权时打开系统「安装未知应用」设置页并返回 `{ok:false,needPermission:true}`；已授权时下载 APK（≤200MB）→ SHA-256 校验 → 存到 `filesDir/updates/gato-update.apk` → 通过 `UpdateProvider`（authority `com.shiguang.studio.updates`，只读、仅授权 URI）把安装包交给系统安装器。
- Manifest 增加 `REQUEST_INSTALL_PACKAGES` 权限与 `UpdateProvider` 声明（不导出、`grantUriPermissions`）。没有新增存储/相册权限。
- **热更新只覆盖界面资源**。Java/权限/原生桥改动必须发新版 APK；发布新版 APK 后旧热更新目录会继续优先于 APK 内置资源，直到 App 检查到更高 `webVersionCode` 的更新包并替换（或清理 App 数据）。

### 发布步骤

```bash
# 只发界面热更新（不改 APK）：先提高 package.json 的 webVersionCode（或环境变量）
SG_WEB_VERSION=2.1.1 SG_WEB_VERSION_CODE=6 node scripts/build-mobile-web.mjs
node scripts/publish-update.mjs --web-only --web-notes "更新说明"

# APK + 界面一起发：改 app/build.gradle 的 versionCode/versionName 与 package.json，重新构建 APK 后
node scripts/build-mobile-web.mjs
# gradle assembleRelease ...
node scripts/publish-update.mjs --notes "APK 更新说明" --web-notes "界面更新说明"
```

`publish-update.mjs` 生成 `public/update/web-<code>.zip`、`public/update/manifest.json`，并同步 `public/download/gato.apk`、`apk/Gato-v<版本>.apk`、`apk/gato.apk`；`--web-only` 会沿用已发布的 APK 信息。注意 `webVersionCode` 必须递增（脚本会拒绝回退）。

## 重新构建

### 1. 重新生成手机网页资源

```bash
cd D:/dfy/shiguang-studio
SG_DEFAULT_SERVER=http://电脑IP:3777 node scripts/build-mobile-web.mjs
```

- 会复制 `public/` 的 `app.js / styles.css / icons / vendor`、`mobile/vendor`（fflate）与 `mobile/src/offline.js`；
- 生成 `mobile/www/index.html`（相对路径 + 注入默认电脑地址、`vendor/fflate.js` 与 `offline.js`），并同步到 `mobile/android/app/src/main/assets/www`；
- 默认电脑地址可改；如果电脑局域网 IP 变了，要么重新打包，要么在 App 里修改地址。

### 2. 构建 APK

需要 JDK 17+、Android SDK（platform 35、build-tools 35.0.0）和 Gradle 8.9+。本次构建使用：

- JDK 21（`C:\Program Files\Microsoft\jdk-21.0.6.7-hotspot`）
- Gradle 8.11.1
- Android SDK：手动解压 `platform-35_r02.zip`、`build-tools_r35_windows.zip`、`platform-tools_r37.0.4-win.zip` 到 `sdk/platforms/android-35`、`sdk/build-tools/35.0.0`、`sdk/platform-tools`
- Android Gradle Plugin 8.7.3（从 `google()` 与 `https://repo.maven.apache.org/maven2/` 下载）

```bash
cd mobile/android
export JAVA_HOME='C:\Program Files\Microsoft\jdk-21.0.6.7-hotspot'
export ANDROID_HOME='D:\dfy\_android\sdk'
# 如 local.properties 不存在，写入 sdk.dir=D\:\\dfy\\_android\\sdk
gradle assembleRelease --no-daemon
# 输出：app/build/outputs/apk/release/app-release.apk
```

> 本次构建用的 SDK / Gradle 下载目录是临时目录（`D:\dfy\_android`），交付时可以删除；重新构建时按上面版本重新准备即可。Android 工程本身不依赖其他第三方库。

### 3. 验证与发布

```bash
apksigner verify --verbose app/build/outputs/apk/release/app-release.apk
aapt2 dump badging app/build/outputs/apk/release/app-release.apk
# 发布更新清单 / 热更新包 / APK（见上一节）
node scripts/publish-update.mjs --notes "APK 更新说明" --web-notes "界面更新说明"
```

升级版本时修改 `app/build.gradle` 的 `versionCode` / `versionName` 与 `package.json` 的 `version` / `webVersionCode`，并**继续使用同一个 keystore**（`keystore/shiguang.keystore`，store/key 密码由本地维护，alias `shiguang`），否则手机无法覆盖安装。

## 已知限制

- 手机离线界面、同步逻辑、排单增强、个人作品、工坊、AI/本地姿态、压缩包导入、语音/悬浮窗/截屏收集的 JS 部分已在 Chromium 手机/电脑视口下完成自动化验证（备份用模拟 `GatoNative` 流式桥验证；语音/悬浮窗/截屏用模拟 `GatoNative` 验证；更新用模拟桥 + 拦截更新清单验证）；**APK 壳及 `GatoNative` 原生文件写入桥、语音识别、悬浮窗、相册/截屏权限、保存到相册、热更新下载/解压/切换、APK 系统安装器、Android 文件选择器未在实体 Android 设备上运行测试**（当前环境无真机/模拟器）。如安装后遇到问题，请把现象反馈回来。
- 热更新只替换界面资源；Java/权限/原生桥变更必须安装新版 APK。热更新包和 APK 校验 SHA-256，但更新清单没有数字签名，只应在可信局域网中使用；APK 安装必须由系统安装器确认。
- 同一账号多端同时离线编辑同一条记录时，后同步的一方覆盖；被电脑端删除的记录上的后续修改会被跳过并在同步完成后提示。
- 手机端 AI 需要连接电脑并使用电脑端 AI 配置；手机端没有 AI Key 输入。语音使用系统语音识别，不打包第三方离线语音模型，完全离线取决于手机是否带离线中文语言包。
- 角色库从排单/动作/作品自动汇总，不内置外部角色资料库；RAR 解压由 libarchive 支持，未用 RAR 样本单独验证。
- 本机备份只有完整整包，没有「仅排单」轻量备份；恢复会替换手机本地数据，且恢复后如连接电脑，会按电脑端数据继续同步（电脑数据可能覆盖恢复结果）。
- 备份文件不加密；Android 8–9 的备份保存在 App 专属外部下载目录（卸载 App 会一并删除该目录中的文件），建议 Android 10+ 使用「下载/GatoBackup」。

## 后续可做

- 同一套 `mobile/www` 部署为 PWA（需要 HTTPS 托管，并设置 `STUDIO_CORS_ORIGINS` 或同源访问；iPhone 上的 PWA 与电脑同步还受混合内容限制，需要 HTTPS 电脑地址）。
- 在同步中增加操作级冲突合并（目前为后写入覆盖 + 4xx 跳过）。
- APK 自动更新提示、应用内下载新版本。
