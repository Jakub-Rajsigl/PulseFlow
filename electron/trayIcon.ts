import { nativeImage, NativeImage } from 'electron';
import zlib from 'zlib';

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/**
 * Generates a vibrant gradient PNG icon for PulseFlow (violet -> cyan circle with white pulse wave).
 */
export function createAppIcon(size = 32, paused = false): NativeImage {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  const rOuter = size * 0.46;

  // Pulse wave polyline points normalized to [-1, 1]
  const pts: Array<[number, number]> = [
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
        if (!paused) {
          for (let i = 0; i < pts.length - 1; i++) {
            const d = distToSegment(nx, ny, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
            if (d <= 0.11) {
              isWhite = true;
              break;
            }
          }
        } else {
          if (Math.abs(ny) <= 0.42 && (Math.abs(nx + 0.2) <= 0.12 || Math.abs(nx - 0.2) <= 0.12)) {
            isWhite = true;
          }
        }

        if (isWhite) {
          raw[idx] = 255;
          raw[idx + 1] = 255;
          raw[idx + 2] = 255;
          raw[idx + 3] = alpha;
        } else if (paused) {
          // Amber -> Orange gradient
          const t = (x + y) / (2 * size);
          raw[idx] = Math.round(245 - t * 20);
          raw[idx + 1] = Math.round(158 - t * 40);
          raw[idx + 2] = Math.round(11 + t * 20);
          raw[idx + 3] = alpha;
        } else {
          // Royal Blue (#2563eb) -> Cyan (#06b6d4) diagonal gradient
          const t = (x + y) / (2 * size);
          raw[idx] = Math.round(37 * (1 - t) + 6 * t);
          raw[idx + 1] = Math.round(99 * (1 - t) + 182 * t);
          raw[idx + 2] = Math.round(235 * (1 - t) + 212 * t);
          raw[idx + 3] = alpha;
        }
      } else {
        raw[idx] = 0;
        raw[idx + 1] = 0;
        raw[idx + 2] = 0;
        raw[idx + 3] = 0;
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;

  const compressed = zlib.deflateSync(raw);
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);

  return nativeImage.createFromBuffer(png);
}
