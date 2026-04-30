#!/usr/bin/env node
/**
 * Verifies that all PNG brand assets carry a valid PNG signature.
 *
 * Reason: in past sessions a CRLF→LF byte-patch corrupted IHDR on multiple
 * brand PNGs, causing Metro to fail with "unsupported file type: undefined"
 * and adaptive icons to render blank. This guard detects the corruption
 * before commit/build instead of discovering it on device.
 */
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { globSync } from 'node:fs';

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const ROOTS = [
  'mobile/assets/images',
  'web/public/brand',
  'web/public',
];

const EXTRA_FILES = [
  'Cx.png',
  'Wordmark-removebg.png',
];

function listPngs(dir) {
  if (!existsSync(dir)) return [];
  return globSync(`${dir}/**/*.png`);
}

function main() {
  const root = process.cwd();
  const errors = [];
  const checked = [];

  const targets = new Set();
  for (const r of ROOTS) {
    for (const p of listPngs(join(root, r))) targets.add(p);
  }
  for (const f of EXTRA_FILES) {
    const p = join(root, f);
    if (existsSync(p)) targets.add(p);
  }

  for (const file of targets) {
    let buf;
    try {
      buf = readFileSync(file);
    } catch (e) {
      errors.push(`${file}: cannot read (${e.message})`);
      continue;
    }
    if (buf.length < 8 || !buf.subarray(0, 8).equals(PNG_MAGIC)) {
      const got = Array.from(buf.subarray(0, 8))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join(' ');
      errors.push(`${file}: invalid PNG signature (got: ${got})`);
      continue;
    }
    checked.push(file);
  }

  if (errors.length > 0) {
    console.error('\n[guard:brand-png] FAIL: corrupt PNG asset(s) detected:');
    for (const e of errors) console.error(`  - ${e}`);
    console.error(
      '\n[guard:brand-png] Fix: regenerate from masters (python3 scripts/regenerate-brand-assets.py)',
    );
    console.error('[guard:brand-png] NEVER byte-patch PNGs (CRLF→LF strips break IHDR).');
    process.exit(1);
  }

  console.log(`[guard:brand-png] PASS — ${checked.length} PNG asset(s) verified.`);
}

main();
