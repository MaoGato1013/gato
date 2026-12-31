/**
 * Gato · 启动器
 * 1. 如果Gato已经在运行（本机 3777–3806 端口），直接打开浏览器
 * 2. 否则启动本地服务，并自动打开默认浏览器
 */
import { spawn } from 'node:child_process';
import { startServer, shutdownServer } from './server.mjs';

const APP_ID = 'shiguang-studio';
const BASE_PORT = Number(process.env.PORT) || 3777;
const PROBE_COUNT = 30;

function openBrowser(url) {
  if (process.env.STUDIO_NO_OPEN === '1') return;
  try {
    if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
  } catch {
    /* 打不开浏览器也没关系，控制台里会打印地址 */
  }
}

async function findRunning() {
  for (let p = BASE_PORT; p < BASE_PORT + PROBE_COUNT; p++) {
    try {
      const res = await fetch(`http://127.0.0.1:${p}/api/info`, { signal: AbortSignal.timeout(350) });
      if (res.ok) {
        const data = await res.json();
        if (data && data.app === APP_ID) return data;
      }
    } catch {
      /* 端口空闲或不是Gato */
    }
  }
  return null;
}

const existing = await findRunning();
if (existing && existing.localUrl) {
  console.log('Gato 已经在运行，正在打开浏览器…');
  console.log(`  电脑访问：${existing.localUrl}`);
  for (const u of existing.lanUrls || []) console.log(`  手机访问：${u}`);
  openBrowser(existing.localUrl);
  setTimeout(() => process.exit(0), 500);
} else {
  try {
    const { port, dataDir, server } = await startServer({ port: BASE_PORT });
    const url = `http://127.0.0.1:${port}`;
    console.log('');
    console.log('  ┌──────────────────────────────────────────────┐');
    console.log('  │          Gato · 摄影工作台 已启动            │');
    console.log('  └──────────────────────────────────────────────┘');
    console.log('');
    console.log(`  电脑访问：${url}`);
    try {
      const res = await fetch(`${url}/api/info`);
      const info = await res.json();
      if (info.lanUrls && info.lanUrls.length) {
        for (const u of info.lanUrls) console.log(`  手机访问：${u}   （手机与电脑连接同一 Wi-Fi）`);
      } else {
        console.log('  手机访问：未检测到局域网地址，请确认电脑已连接 Wi-Fi / 网络');
      }
    } catch {
      /* ignore */
    }
    console.log(`  数据目录：${dataDir}`);
    console.log('');
    console.log('  正在打开浏览器… 关闭这个窗口即可停止服务（数据不会丢）。');
    console.log('');
    openBrowser(url);

    let stopping = false;
    const stop = () => {
      if (stopping) return;
      stopping = true;
      shutdownServer(server);
      console.log('\n  已停止服务，下次见。');
      setTimeout(() => process.exit(0), 120);
    };
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
  } catch (err) {
    console.error('启动失败：', err?.message || err);
    process.exit(1);
  }
}
