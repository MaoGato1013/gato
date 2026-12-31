# 示例动作图来源（Unsplash）

> 说明：自 **v2.1.1** 起，Gato 不再内置 / 导入示例动作，现有数据库中的 16 张示例动作也已移除。下面仅保留历史来源记录；`seed/` 目录已删除。

原先随应用导入的 16 张示例动作图来自 [Unsplash](https://unsplash.com)，遵循 [Unsplash License](https://unsplash.com/license)（可免费使用，包括商用；不得直接转售原图或用于搭建同类图库服务）。

| 文件 | 动作标题 | 来源图片 |
| --- | --- | --- |
| `sample-01.jpg` | 街头插兜站姿 | `photo-1515886657613-9f3515b0c78f` |
| `sample-02.jpg` | 暗调抬手撩发 | `photo-1524504388940-b1c1722653e1` |
| `sample-03.jpg` | 窗边侧脸 | `photo-1529626455594-4ff0802cfb7e` |
| `sample-04.jpg` | 蓝墙前侧身站立 | `photo-1517841905240-472988babdf9` |
| `sample-05.jpg` | 草地侧坐回眸 | `photo-1524250502761-1ac6f2e30d43` |
| `sample-06.jpg` | 抱头伸展 | `photo-1521577352947-9bb58764b69a` |
| `sample-07.jpg` | 侧身摸发 | `photo-1516726817505-f5ed825624d8` |
| `sample-08.jpg` | 楼梯白裙回望 | `photo-1515372039744-b8f02a3ae446` |
| `sample-09.jpg` | 户外逆光笑颜 | `photo-1508214751196-bcfd4ca60f91` |
| `sample-10.jpg` | 日落比心 | `photo-1516589178581-6cd7833ae3b2` |
| `sample-11.jpg` | 婚礼双人背影 | `photo-1511285560929-80b456fea0bc` |
| `sample-12.jpg` | 礼帽少年 | `photo-1539571696357-5a69c17a67c6` |
| `sample-13.jpg` | 暗调男士肖像 | `photo-1506794778202-cad84cf45f1d` |
| `sample-14.jpg` | 红裙大笑 | `photo-1494790108377-be9c29b29330` |
| `sample-15.jpg` | 粉墙单脚倚靠 | `photo-1503342217505-b0a15ec3261c` |
| `sample-16.jpg` | 台阶屈膝坐 | `photo-1512310604669-443f26c35f52` |

原图地址格式：`https://images.unsplash.com/<photo-id>`；建议通过 `https://unsplash.com/photos/<photo-id>` 查询摄影师与完整页面（如平台支持）。

---

其他第三方组件：

- **Node.js**（便携运行时 `node/node.exe`）：MIT License，见 `node/LICENSE.txt`。
- **qrcode-generator**（`public/vendor/qrcode.js`）：Copyright (c) 2009 Kazuhiko Arase，MIT License，许可证文本在文件头部。

- **exifr**（`public/vendor/exifr.js`，v7.1.3）：MIT License，Copyright (c) 2019 Mattias Wallander；许可证文本见 `public/vendor/exifr.LICENSE.txt`；用于读取个人作品 EXIF。
- **Human**（`public/vendor/human/human.esm.js`，@vladmandic/human 3.3.6）：MIT License；许可证见 `public/vendor/human/LICENSE`；依赖的 MoveNet Lightning 模型来自 TensorFlow Hub（Apache-2.0），转换与文件由 Human 项目分发（`models/movenet-lightning.json/.bin`）；用于本地离线姿态分析。
- **libarchive.js**（`public/vendor/libarchive/libarchive.js` + `worker-bundle.js` + `libarchive.wasm`，v2.0.2）：MIT License，Copyright (c) 2019 Google LLC / libarchive contributors；许可证见 `public/vendor/libarchive/LICENSE`；用于浏览器 / WebView 本地解压 ZIP / RAR / 7z。

- **vosk-browser**（`public/vendor/vosk/vosk.js`，0.0.8）：Apache-2.0 License，Copyright (c) 2020 Carlos Orellana / vosk-browser contributors；许可证见 `public/vendor/vosk/LICENSE-APACHE.txt`。
- **Vosk 中文小模型**（`public/vendor/vosk/model.bin`，`vosk-model-small-cn-0.22`）：来自 Vosk Models（https://alphacephei.com/vosk/models），Apache-2.0；文件实际是根目录 `model/` 的 gzip tar 包，为避免 Android aapt 把 `.gz/.tgz` 资源自动解压改名而保存为 `.bin`，vosk-browser 仍按 gzip 内容解压；说明见 `public/vendor/vosk/NOTICE.txt`。该模型只随 APK 分发，不进入界面热更新包。

## 离线 AI 标签（v2.7.0）

- **MobileCLIP-S0**（Apple ML MobileCLIP），ONNX 权重来自 Xenova/mobileclip_s0；许可文件：`public/vendor/offline-ai/LICENSE-mobileclip.txt`。
- **ONNX Runtime Web 1.31.1**（MIT）。
- 标签词表（79 个中文标签/英文提示词）由本项目自行编写，文本 embeddings 用 MobileCLIP 文本编码器在本地预先计算；识别在本机完成，不上传图片。
