/**
 * Gato · 极简 ZIP 写入器（无第三方依赖）
 * 用于「导出完整备份」，生成标准 PKZIP 文件，Windows 资源管理器 / macOS 均可直接解压。
 */
import fs from 'node:fs';
import zlib from 'node:zlib';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function dosDateTime(date = new Date()) {
  const time = ((date.getHours() & 0x1f) << 11) | ((date.getMinutes() & 0x3f) << 5) | (Math.floor(date.getSeconds() / 2) & 0x1f);
  const day = (((date.getFullYear() - 1980) & 0x7f) << 9) | (((date.getMonth() + 1) & 0x0f) << 5) | (date.getDate() & 0x1f);
  return { time, day };
}

/**
 * @param {string} outPath 输出的 zip 路径
 * @param {{name:string, data?:Buffer, path?:string, compress?:boolean}[]} entries
 */
export function writeZip(outPath, entries) {
  const fd = fs.openSync(outPath, 'w');
  const central = [];
  const { time, day } = dosDateTime();
  let offset = 0;

  const write = (buf) => {
    fs.writeSync(fd, buf);
    offset += buf.length;
  };

  try {
    for (const entry of entries) {
      const raw = entry.data ?? fs.readFileSync(entry.path);
      const nameBuf = Buffer.from(entry.name.replace(/\\/g, '/'), 'utf8');
      const isText = /\.(json|txt|md|csv|html|js|css|webmanifest)$/i.test(entry.name);
      const wantDeflate = entry.compress === true || (entry.compress !== false && isText && raw.length > 64);
      let data = raw;
      let method = 0;
      if (wantDeflate) {
        const deflated = zlib.deflateRawSync(raw, { level: 9 });
        if (deflated.length < raw.length) {
          data = deflated;
          method = 8;
        }
      }
      const crc = crc32(raw);
      const local = Buffer.alloc(30);
      local.writeUInt32LE(0x04034b50, 0);
      local.writeUInt16LE(20, 4);
      local.writeUInt16LE(0x0800, 6); // UTF-8 文件名
      local.writeUInt16LE(method, 8);
      local.writeUInt16LE(time, 10);
      local.writeUInt16LE(day, 12);
      local.writeUInt32LE(crc, 14);
      local.writeUInt32LE(data.length, 18);
      local.writeUInt32LE(raw.length, 22);
      local.writeUInt16LE(nameBuf.length, 26);
      local.writeUInt16LE(0, 28);

      const localOffset = offset;
      write(local);
      write(nameBuf);
      write(data);

      const cd = Buffer.alloc(46);
      cd.writeUInt32LE(0x02014b50, 0);
      cd.writeUInt16LE(20, 4);
      cd.writeUInt16LE(20, 6);
      cd.writeUInt16LE(0x0800, 8);
      cd.writeUInt16LE(method, 10);
      cd.writeUInt16LE(time, 12);
      cd.writeUInt16LE(day, 14);
      cd.writeUInt32LE(crc, 16);
      cd.writeUInt32LE(data.length, 20);
      cd.writeUInt32LE(raw.length, 24);
      cd.writeUInt16LE(nameBuf.length, 28);
      cd.writeUInt16LE(0, 30);
      cd.writeUInt16LE(0, 32);
      cd.writeUInt16LE(0, 34);
      cd.writeUInt16LE(0, 36);
      cd.writeUInt32LE(0, 38);
      cd.writeUInt32LE(localOffset, 42);
      central.push(Buffer.concat([cd, nameBuf]));
    }

    const centralStart = offset;
    let centralSize = 0;
    for (const record of central) {
      write(record);
      centralSize += record.length;
    }
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(central.length, 8);
    eocd.writeUInt16LE(central.length, 10);
    eocd.writeUInt32LE(centralSize, 12);
    eocd.writeUInt32LE(centralStart, 16);
    eocd.writeUInt16LE(0, 20);
    write(eocd);
  } finally {
    fs.closeSync(fd);
  }
}
