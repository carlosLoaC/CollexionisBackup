#!/usr/bin/env python3
"""
Regenerate ALL brand image assets from the two master PNGs at the repo root:
  - Cx-removebg.png       (mark, transparent)
  - Wordmark-removebg.png (wordmark, transparent)

Outputs:
  - Cx.png                          (root, brand bg, 1024x1024)
  - web/public/favicon-cx-{16,32,48,64,96,192,512}.png
  - web/public/favicon-cx.png       (512, brand bg, maskable)
  - web/public/favicon.ico          (multi-size 16/32/48)
  - web/public/apple-touch-icon.png (180, brand bg)
  - web/public/og-image.png         (1200x630, brand bg + mark + wordmark)
  - web/public/site.webmanifest
  - web/public/brand/{logo-cx,wordmark-removebg,wordmark-tight}.png
  - mobile/assets/images/{logo-cx.transparent,icon-cx.prepad,
                           icon-cx-adaptive-foreground,icon-cx-adaptive-monochrome,
                           favicon-cx,wordmark-removebg,wordmark-tight}.png

Brand background: HSL 194 68% 14% (Petrolio).
Run from anywhere; paths are resolved relative to this script's repo root.
"""
import os, sys, colorsys
from PIL import Image

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))

# --- Brand color ---
H, S, L = 194/360, 0.68, 0.14
r, g, b = colorsys.hls_to_rgb(H, L, S)
BRAND_BG = (int(r*255), int(g*255), int(b*255), 255)
BRAND_HEX = '#{:02X}{:02X}{:02X}'.format(*BRAND_BG[:3])


def square_with_bg(src, size, bg, padding_ratio=0.15):
    canvas = Image.new('RGBA', (size, size), bg)
    inner = int(size * (1 - 2*padding_ratio))
    s = src.copy()
    s.thumbnail((inner, inner), Image.LANCZOS)
    canvas.alpha_composite(s, ((size - s.size[0]) // 2, (size - s.size[1]) // 2))
    return canvas


def transparent_square(src, size, padding_ratio=0.05):
    canvas = Image.new('RGBA', (size, size), (0,0,0,0))
    inner = int(size * (1 - 2*padding_ratio))
    s = src.copy()
    s.thumbnail((inner, inner), Image.LANCZOS)
    canvas.alpha_composite(s, ((size - s.size[0]) // 2, (size - s.size[1]) // 2))
    return canvas


def tight_crop(src):
    bbox = src.getbbox()
    return src.crop(bbox) if bbox else src


def main():
    mark_path = os.path.join(REPO_ROOT, 'Cx-removebg.png')
    wm_path = os.path.join(REPO_ROOT, 'Wordmark-removebg.png')
    if not os.path.isfile(mark_path) or not os.path.isfile(wm_path):
        print('ERROR: master PNGs missing at repo root', file=sys.stderr)
        sys.exit(1)

    mark = Image.open(mark_path).convert('RGBA')
    wordmark = Image.open(wm_path).convert('RGBA')
    mark_tight = tight_crop(mark)
    wm_tight = tight_crop(wordmark)
    print(f'Brand: {BRAND_HEX} | mark {mark.size} | wordmark {wordmark.size}')

    # --- Root Cx.png ---
    square_with_bg(mark_tight, 1024, BRAND_BG, padding_ratio=0.10).save(
        os.path.join(REPO_ROOT, 'Cx.png'), optimize=True)

    # --- web/public ---
    WP = os.path.join(REPO_ROOT, 'web', 'public')
    os.makedirs(os.path.join(WP, 'brand'), exist_ok=True)
    for sz in [16, 32, 48, 64, 96, 192, 512]:
        transparent_square(mark_tight, sz, 0.05).save(
            os.path.join(WP, f'favicon-cx-{sz}.png'), optimize=True)
    square_with_bg(mark_tight, 512, BRAND_BG, 0.12).save(os.path.join(WP, 'favicon-cx.png'), optimize=True)
    square_with_bg(mark_tight, 180, BRAND_BG, 0.12).save(os.path.join(WP, 'apple-touch-icon.png'), optimize=True)
    transparent_square(mark_tight, 48, 0.05).save(
        os.path.join(WP, 'favicon.ico'), format='ICO', sizes=[(16,16),(32,32),(48,48)])

    og = Image.new('RGBA', (1200, 630), BRAND_BG)
    m = mark_tight.copy(); m.thumbnail((280, 280), Image.LANCZOS)
    og.alpha_composite(m, ((1200 - m.size[0]) // 2, 130))
    wm_w = 760
    wm = wm_tight.resize((wm_w, int(wm_tight.size[1] * wm_w / wm_tight.size[0])), Image.LANCZOS)
    og.alpha_composite(wm, ((1200 - wm.size[0]) // 2, 130 + 280 + 36))
    og.convert('RGB').save(os.path.join(WP, 'og-image.png'), optimize=True)

    square_with_bg(mark_tight, 1024, BRAND_BG, 0.12).save(os.path.join(WP, 'brand', 'logo-cx.png'), optimize=True)
    wordmark.save(os.path.join(WP, 'brand', 'wordmark-removebg.png'), optimize=True)
    wm_tight.save(os.path.join(WP, 'brand', 'wordmark-tight.png'), optimize=True)

    manifest = (
        '{\n'
        '  "name": "Collexionis",\n'
        '  "short_name": "Collexionis",\n'
        '  "description": "Collexionis es la plataforma profesional para coleccionistas: inventario verificable, trazabilidad de piezas y mercado de intercambio con reputación.",\n'
        '  "start_url": "/",\n'
        '  "scope": "/",\n'
        '  "display": "standalone",\n'
        '  "orientation": "portrait-primary",\n'
        f'  "theme_color": "{BRAND_HEX}",\n'
        f'  "background_color": "{BRAND_HEX}",\n'
        '  "icons": [\n'
        '    { "src": "/favicon-cx-16.png",  "sizes": "16x16",   "type": "image/png", "purpose": "any" },\n'
        '    { "src": "/favicon-cx-32.png",  "sizes": "32x32",   "type": "image/png", "purpose": "any" },\n'
        '    { "src": "/favicon-cx-64.png",  "sizes": "64x64",   "type": "image/png", "purpose": "any" },\n'
        '    { "src": "/favicon-cx-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any" },\n'
        '    { "src": "/favicon-cx-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any" },\n'
        '    { "src": "/favicon-cx.png",     "sizes": "512x512", "type": "image/png", "purpose": "maskable" }\n'
        '  ]\n'
        '}\n'
    )
    with open(os.path.join(WP, 'site.webmanifest'), 'w') as f:
        f.write(manifest)

    # --- mobile/assets/images ---
    MA = os.path.join(REPO_ROOT, 'mobile', 'assets', 'images')
    os.makedirs(MA, exist_ok=True)
    transparent_square(mark_tight, 1024, 0.05).save(os.path.join(MA, 'logo-cx.transparent.png'), optimize=True)
    square_with_bg(mark_tight, 1024, BRAND_BG, 0.12).save(os.path.join(MA, 'icon-cx.prepad.png'), optimize=True)
    transparent_square(mark_tight, 1024, 0.20).save(os.path.join(MA, 'icon-cx-adaptive-foreground.png'), optimize=True)

    mono = mark_tight.copy()
    px = mono.load()
    for y in range(mono.size[1]):
        for x in range(mono.size[0]):
            _, _, _, a = px[x, y]
            if a > 0:
                px[x, y] = (255, 255, 255, a)
    mono_canvas = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
    m2 = mono.copy(); m2.thumbnail((int(1024*0.6), int(1024*0.6)), Image.LANCZOS)
    mono_canvas.alpha_composite(m2, ((1024 - m2.size[0]) // 2, (1024 - m2.size[1]) // 2))
    mono_canvas.save(os.path.join(MA, 'icon-cx-adaptive-monochrome.png'), optimize=True)

    transparent_square(mark_tight, 64, 0.05).save(os.path.join(MA, 'favicon-cx.png'), optimize=True)
    wordmark.save(os.path.join(MA, 'wordmark-removebg.png'), optimize=True)
    wm_tight.save(os.path.join(MA, 'wordmark-tight.png'), optimize=True)

    print('Regenerated:', sorted(os.listdir(WP)))
    print('Mobile:', sorted(os.listdir(MA)))


if __name__ == '__main__':
    main()
