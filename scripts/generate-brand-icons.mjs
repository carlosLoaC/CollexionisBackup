#!/usr/bin/env node
/**
 * Brand icon generator — single source of truth: Cx-removebg.png (repo root).
 *
 * NO synthetic SVG drawing. NO fake logos. The real 3D metallic C+X mark is
 * the ONLY input. Transparent padding is trimmed so every asset contains the
 * logo at its TRUE optical size (not bloated canvas).
 */

import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const SRC = path.join(root, 'Cx-removebg.png');

if (!fs.existsSync(SRC)) {
  console.error('[brand-icons] Source image not found:', SRC);
  process.exit(1);
}

const BG_TOP = '#0A1A24';
const BG_BOT = '#05101A';
const TRANSPARENT = { r: 0, g: 0, b: 0, alpha: 0 };

function ensureDir(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
}

async function loadTrimmedSquareMaster() {
  const trimmed = await sharp(SRC).trim({ threshold: 2 }).toBuffer({ resolveWithObject: true });
  const { data, info } = trimmed;
  const side = Math.max(info.width, info.height);
  const padX = Math.floor((side - info.width) / 2);
  const padY = Math.floor((side - info.height) / 2);
  return sharp(data)
    .extend({
      top: padY,
      bottom: side - info.height - padY,
      left: padX,
      right: side - info.width - padX,
      background: TRANSPARENT,
    })
    .png()
    .toBuffer();
}

async function renderLogo(masterBuf, size, padding, outPath) {
  ensureDir(outPath);
  const inner = Math.round(size * (1 - padding * 2));
  const resized = await sharp(masterBuf)
    .resize({ width: inner, height: inner, fit: 'contain', background: TRANSPARENT })
    .toBuffer();
  const padTop = Math.floor((size - inner) / 2);
  const padLeft = Math.floor((size - inner) / 2);
  await sharp({
    create: { width: size, height: size, channels: 4, background: TRANSPARENT },
  })
    .composite([{ input: resized, top: padTop, left: padLeft }])
    .png({ compressionLevel: 9 })
    .toFile(outPath);
}

function buildIco(pngPaths, outPath) {
  ensureDir(outPath);
  const pngs = pngPaths.map((p) => {
    const data = fs.readFileSync(p);
    const width = data.readUInt32BE(16);
    return { size: width, data };
  });
  const DIR = 6;
  const ENTRY = 16;
  const header = Buffer.alloc(DIR + ENTRY * pngs.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  let offset = header.length;
  pngs.forEach((png, i) => {
    const eo = DIR + i * ENTRY;
    const dim = png.size >= 256 ? 0 : png.size;
    header.writeUInt8(dim, eo);
    header.writeUInt8(dim, eo + 1);
    header.writeUInt8(0, eo + 2);
    header.writeUInt8(0, eo + 3);
    header.writeUInt16LE(1, eo + 4);
    header.writeUInt16LE(32, eo + 6);
    header.writeUInt32LE(png.data.length, eo + 8);
    header.writeUInt32LE(offset, eo + 12);
    offset += png.data.length;
  });
  fs.writeFileSync(outPath, Buffer.concat([header, ...pngs.map((p) => p.data)]));
}

async function buildOgImage(masterBuf, outPath) {
  ensureDir(outPath);
  const W = 1200;
  const H = 630;
  const logoSize = 360;
  const bgSvg = Buffer.from(`
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${BG_TOP}"/>
      <stop offset="100%" stop-color="${BG_BOT}"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="45%" r="55%">
      <stop offset="0%" stop-color="#E6D7B8" stop-opacity="0.12"/>
      <stop offset="100%" stop-color="#E6D7B8" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#g)"/>
  <rect width="${W}" height="${H}" fill="url(#glow)"/>
  <text x="${W / 2}" y="${H - 70}" text-anchor="middle"
        font-family="Helvetica, Arial, sans-serif"
        font-size="28" font-weight="600" letter-spacing="6"
        fill="#FFFFFF" fill-opacity="0.82">COLLEXIONIS</text>
  <text x="${W / 2}" y="${H - 36}" text-anchor="middle"
        font-family="Helvetica, Arial, sans-serif"
        font-size="14" letter-spacing="4"
        fill="#FFFFFF" fill-opacity="0.55">collexionis.com</text>
</svg>`);
  const logoBuf = await sharp(masterBuf)
    .resize({ width: logoSize, height: logoSize, fit: 'contain', background: TRANSPARENT })
    .toBuffer();
  await sharp(bgSvg)
    .composite([
      {
        input: logoBuf,
        top: Math.round((H - logoSize) / 2) - 40,
        left: Math.round((W - logoSize) / 2),
      },
    ])
    .png({ compressionLevel: 9 })
    .toFile(outPath);
}

async function main() {
  console.log('[brand-icons] Loading real master:', path.relative(root, SRC));
  const master = await loadTrimmedSquareMaster();

  const favicons = [
    { size: 16,  out: 'web/public/favicon-cx-16.png'  },
    { size: 32,  out: 'web/public/favicon-cx-32.png'  },
    { size: 48,  out: 'web/public/favicon-cx-48.png'  },
    { size: 64,  out: 'web/public/favicon-cx-64.png'  },
    { size: 96,  out: 'web/public/favicon-cx-96.png'  },
    { size: 192, out: 'web/public/favicon-cx-192.png' },
    { size: 512, out: 'web/public/favicon-cx-512.png' },
    { size: 512, out: 'web/public/favicon-cx.png'     },
  ];
  for (const f of favicons) {
    await renderLogo(master, f.size, 0, path.join(root, f.out));
    console.log('  OK', f.out, `(${f.size}x${f.size})`);
  }

  await renderLogo(master, 180, 0.06, path.join(root, 'web/public/apple-touch-icon.png'));
  console.log('  OK web/public/apple-touch-icon.png (180, 6% safe area)');

  buildIco(
    [16, 32, 48].map((s) => path.join(root, `web/public/favicon-cx-${s}.png`)),
    path.join(root, 'web/public/favicon.ico')
  );
  console.log('  OK web/public/favicon.ico (16/32/48)');

  await renderLogo(master, 1024, 0, path.join(root, 'web/public/brand/logo-cx.png'));
  console.log('  OK web/public/brand/logo-cx.png (1024)');

  await renderLogo(master, 64, 0, path.join(root, 'mobile/assets/images/favicon-cx.png'));
  await renderLogo(master, 1024, 0, path.join(root, 'mobile/assets/images/logo-cx.transparent.png'));
  await renderLogo(master, 1024, 0.12, path.join(root, 'mobile/assets/images/icon-cx.prepad.png'));
  console.log('  OK mobile/assets/images/{favicon-cx,logo-cx.transparent,icon-cx.prepad}.png');

  await buildOgImage(master, path.join(root, 'web/public/og-image.png'));
  console.log('  OK web/public/og-image.png (1200x630)');

  console.log('[brand-icons] Done.');
}

main().catch((err) => {
  console.error('[brand-icons] FAILED:', err);
  process.exit(1);
});
