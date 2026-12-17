import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { deflateRawSync } from 'node:zlib';

const DIST_DIR = resolve(process.cwd(), 'dist');
const OUT_ZIP = resolve(process.cwd(), 'gridlock-blitz-itch.zip');

// Precompute standard CRC-32 lookup table
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function collectFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      results.push(...collectFiles(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

const files = collectFiles(DIST_DIR);
if (!files.some((f) => relative(DIST_DIR, f) === 'index.html')) {
  throw new Error('dist/index.html not found. Run "npm run build" first.');
}

const localChunks: Buffer[] = [];
const centralChunks: Buffer[] = [];
let offset = 0;

for (const filePath of files) {
  // Always normalize to POSIX forward slashes for itch.io Linux extraction servers!
  const relPosix = relative(DIST_DIR, filePath).replace(/\\/g, '/');
  const nameBuf = Buffer.from(relPosix, 'utf8');
  const rawData = readFileSync(filePath);
  const compressed = deflateRawSync(rawData, { level: 9 });
  const checksum = crc32(rawData);

  // Local File Header (30 bytes + filename)
  const localHeader = Buffer.alloc(30);
  localHeader.writeUInt32LE(0x04034b50, 0); // Signature
  localHeader.writeUInt16LE(20, 4); // Version needed (2.0)
  localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
  localHeader.writeUInt16LE(8, 8); // Compression method: Deflate (8)
  localHeader.writeUInt16LE(0, 10); // Mod time
  localHeader.writeUInt16LE(0x5921, 12); // Mod date
  localHeader.writeUInt32LE(checksum, 14);
  localHeader.writeUInt32LE(compressed.length, 18);
  localHeader.writeUInt32LE(rawData.length, 22);
  localHeader.writeUInt16LE(nameBuf.length, 26);
  localHeader.writeUInt16LE(0, 28);

  // Central Directory Header (46 bytes + filename)
  const centralHeader = Buffer.alloc(46);
  centralHeader.writeUInt32LE(0x02014b50, 0); // Signature
  centralHeader.writeUInt16LE(20, 4); // Version made by
  centralHeader.writeUInt16LE(20, 6); // Version needed
  centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
  centralHeader.writeUInt16LE(8, 10); // Deflate
  centralHeader.writeUInt16LE(0, 12);
  centralHeader.writeUInt16LE(0x5921, 14);
  centralHeader.writeUInt32LE(checksum, 16);
  centralHeader.writeUInt32LE(compressed.length, 20);
  centralHeader.writeUInt32LE(rawData.length, 24);
  centralHeader.writeUInt16LE(nameBuf.length, 28);
  centralHeader.writeUInt16LE(0, 30); // Extra len
  centralHeader.writeUInt16LE(0, 32); // Comment len
  centralHeader.writeUInt16LE(0, 34); // Disk start
  centralHeader.writeUInt16LE(0, 36); // Internal attrs
  centralHeader.writeUInt32LE(0, 38); // External attrs
  centralHeader.writeUInt32LE(offset, 42); // Local header offset

  localChunks.push(localHeader, nameBuf, compressed);
  centralChunks.push(centralHeader, nameBuf);
  offset += localHeader.length + nameBuf.length + compressed.length;
}

const centralDirBuf = Buffer.concat(centralChunks);
const eocd = Buffer.alloc(22);
eocd.writeUInt32LE(0x06054b50, 0); // EOCD Signature
eocd.writeUInt16LE(0, 4);
eocd.writeUInt16LE(0, 6);
eocd.writeUInt16LE(files.length, 8);
eocd.writeUInt16LE(files.length, 10);
eocd.writeUInt32LE(centralDirBuf.length, 12);
eocd.writeUInt32LE(offset, 16);
eocd.writeUInt16LE(0, 20);

const finalZip = Buffer.concat([...localChunks, centralDirBuf, eocd]);
writeFileSync(OUT_ZIP, finalZip);

console.log(`[ITCH.IO PACKAGER] Created ${OUT_ZIP} (${(finalZip.length / 1024).toFixed(1)} KB)`);
for (const f of files) {
  console.log(`  + ${relative(DIST_DIR, f).replace(/\\/g, '/')}`);
}
