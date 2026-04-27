#!/usr/bin/env node
/**
 * Regenerate all brand-derived PNGs from the canonical masters at repo root:
 *   - Cx-removebg.png      (Cx monogram, transparent, 500x500 master)
 *   - Cx.png               (Cx monogram, 1024x1024 high-res alt master)
 *   - Wordmark-removebg.png (wordmark, 794x314 transparent)
 *
 * This produces all favicons, OG image, mobile assets, and brand assets
 * deterministically. Use `node scripts/regenerate-brand-images.mjs` whenever
 * the masters change or when derivatives become corrupted.
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const py = `
import os
from PIL import Image, ImageDraw

ROOT = ${JSON.stringify(root)}
CX = Image.open(os.path.join(ROOT, 'Cx-removebg.png')).convert('RGBA')
CX_HI = Image.open(os.path.join(ROOT, 'Cx.png')).convert('RGBA')
WM = Image.open(os.path.join(ROOT, 'Wordmark-removebg.png')).convert('RGBA')

LANCZOS = Image.Resampling.LANCZOS

# ---- Web favicons (square, transparent) ----
WEB_PUB = os.path.join(ROOT, 'web', 'public')
os.makedirs(WEB_PUB, exist_ok=True)
favicon_sizes = [(16,'favicon-cx-16.png'),(32,'favicon-cx-32.png'),(48,'favicon-cx-48.png'),
                 (64,'favicon-cx-64.png'),(96,'favicon-cx-96.png'),(192,'favicon-cx-192.png'),
                 (512,'favicon-cx-512.png')]
for size, name in favicon_sizes:
    src = CX_HI if size >= 192 else CX
    img = src.resize((size, size), LANCZOS)
    img.save(os.path.join(WEB_PUB, name), 'PNG', optimize=True)
    print(f'  -> web/public/{name} ({size}x{size})')

# main 512 favicon-cx.png
CX_HI.resize((512,512), LANCZOS).save(os.path.join(WEB_PUB, 'favicon-cx.png'), 'PNG', optimize=True)
print('  -> web/public/favicon-cx.png (512x512)')

# apple-touch-icon (180x180, MUST have solid background — Apple does not
# support transparency for home-screen icons; use brand-dark)
apple = Image.new('RGBA', (180,180), (10,20,32,255))
mark = CX_HI.resize((158,158), LANCZOS)
apple.alpha_composite(mark, ((180-158)//2, (180-158)//2))
apple.convert('RGB').save(os.path.join(WEB_PUB, 'apple-touch-icon.png'), 'PNG', optimize=True)
print('  -> web/public/apple-touch-icon.png (180x180, dark bg)')

# favicon.ico (multi-resolution: 16, 32, 48)
ico_sizes = [(16,16),(32,32),(48,48)]
ico_imgs = [CX.resize(s, LANCZOS) for s in ico_sizes]
ico_imgs[0].save(os.path.join(WEB_PUB, 'favicon.ico'), format='ICO', sizes=ico_sizes)
print('  -> web/public/favicon.ico (16,32,48)')

# OG image 1200x630 (Twitter & Facebook spec) — branded composition
og = Image.new('RGBA', (1200,630), (10,20,32,255))
# soft radial-ish gradient using ImageDraw alpha ramp
grad = Image.new('RGBA', (1200,630), (0,0,0,0))
gd = ImageDraw.Draw(grad)
for r in range(700, 0, -8):
    a = int(min(120, (700-r)*0.18))
    gd.ellipse((600-r, 315-r, 600+r, 315+r), fill=(60,27,11, a))
og.alpha_composite(grad)
mark_og = CX_HI.resize((360,360), LANCZOS)
og.alpha_composite(mark_og, (190, 135))
wm_resize = WM.resize((640, int(640*WM.size[1]/WM.size[0])), LANCZOS)
og.alpha_composite(wm_resize, (590, (630 - wm_resize.size[1]) // 2))
og.convert('RGB').save(os.path.join(WEB_PUB, 'og-image.png'), 'PNG', optimize=True)
print('  -> web/public/og-image.png (1200x630)')

# ---- Web brand folder ----
BRAND = os.path.join(WEB_PUB, 'brand')
os.makedirs(BRAND, exist_ok=True)
CX_HI.save(os.path.join(BRAND, 'logo-cx.png'), 'PNG', optimize=True)
WM.save(os.path.join(BRAND, 'wordmark-removebg.png'), 'PNG', optimize=True)

# wordmark-tight: trim transparent margins
bbox = WM.getbbox()
WM.crop(bbox).save(os.path.join(BRAND, 'wordmark-tight.png'), 'PNG', optimize=True)
print(f'  -> web/public/brand/wordmark-tight.png ({WM.crop(bbox).size})')

# ---- Mobile assets ----
MA = os.path.join(ROOT, 'mobile', 'assets', 'images')
os.makedirs(MA, exist_ok=True)

# logo-cx.transparent.png (1024) — used by all native screens
CX_HI.save(os.path.join(MA, 'logo-cx.transparent.png'), 'PNG', optimize=True)
print('  -> mobile/assets/images/logo-cx.transparent.png (1024x1024)')

# favicon-cx.png 64
CX.resize((64,64), LANCZOS).save(os.path.join(MA, 'favicon-cx.png'), 'PNG', optimize=True)

# icon-cx.prepad.png (1024 — used by build for adaptive)
CX_HI.save(os.path.join(MA, 'icon-cx.prepad.png'), 'PNG', optimize=True)

# adaptive foreground 1024x1024 (transparent monogram, padded)
af = Image.new('RGBA', (1024,1024), (0,0,0,0))
mfg = CX_HI.resize((640,640), LANCZOS)
af.alpha_composite(mfg, ((1024-640)//2, (1024-640)//2))
af.save(os.path.join(MA, 'icon-cx-adaptive-foreground.png'), 'PNG', optimize=True)

# adaptive monochrome 1024x1024 (white silhouette)
am = Image.new('RGBA', (1024,1024), (0,0,0,0))
gray = CX_HI.resize((640,640), LANCZOS)
# replace RGB with white but keep alpha
mono = Image.new('RGBA', gray.size, (255,255,255,0))
mono.putalpha(gray.split()[3])
am.alpha_composite(mono, ((1024-640)//2, (1024-640)//2))
am.save(os.path.join(MA, 'icon-cx-adaptive-monochrome.png'), 'PNG', optimize=True)

# wordmark for mobile
WM.save(os.path.join(MA, 'wordmark-removebg.png'), 'PNG', optimize=True)
WM.crop(bbox).save(os.path.join(MA, 'wordmark-tight.png'), 'PNG', optimize=True)
print('  -> mobile wordmarks regenerated')

print()
print('All brand images regenerated successfully.')
`;

const r = spawnSync('python3', ['-c', py], { stdio: 'inherit' });
process.exit(r.status ?? 1);
