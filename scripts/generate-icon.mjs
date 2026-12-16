import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function createPulseFlowPng(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  const rOuter = size * 0.46;

  const pts = [
    [-0.58, 0.05],
    [-0.28, 0.05],
    [-0.12, -0.42],
    [0.08, 0.42],
    [0.26, -0.15],
    [0.40, 0.05],
    [0.58, 0.05],
  ];

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);

      if (dist <= rOuter) {
        const alpha = dist > rOuter - 1 ? Math.max(0, Math.min(255, Math.round((rOuter - dist) * 255))) : 255;
        const nx = dx / rOuter;
        const ny = dy / rOuter;

        let isWhite = false;
        for (let i = 0; i < pts.length - 1; i++) {
          const d = distToSegment(nx, ny, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
          if (d <= 0.11) {
            isWhite = true;
            break;
          }
        }

        if (isWhite) {
          raw[idx] = 255;
          raw[idx + 1] = 255;
          raw[idx + 2] = 255;
          raw[idx + 3] = alpha;
        } else {
          const t = (x + y) / (2 * size);
          raw[idx] = Math.round(37 * (1 - t) + 6 * t);
          raw[idx + 1] = Math.round(99 * (1 - t) + 182 * t);
          raw[idx + 2] = Math.round(235 * (1 - t) + 212 * t);
          raw[idx + 3] = alpha;
        }
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;

  const compressed = zlib.deflateSync(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function createIcoFromPngs(sizes) {
  const images = sizes.map((s) => ({ size: s, buf: createPulseFlowPng(s) }));
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // ICO type
  header.writeUInt16LE(images.length, 4);

  const dirEntries = [];
  let offset = 6 + images.length * 16;

  for (const img of images) {
    const entry = Buffer.alloc(16);
    entry[0] = img.size >= 256 ? 0 : img.size;
    entry[1] = img.size >= 256 ? 0 : img.size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(img.buf.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += img.buf.length;
  }

  return Buffer.concat([header, ...dirEntries, ...images.map((i) => i.buf)]);
}

const buildDir = path.resolve('build');
fs.mkdirSync(buildDir, { recursive: true });
fs.writeFileSync(path.join(buildDir, 'icon.png'), createPulseFlowPng(256));
fs.writeFileSync(path.join(buildDir, 'icon.ico'), createIcoFromPngs([16, 32, 48, 64, 256]));
console.log('Generated build/icon.png and build/icon.ico');
