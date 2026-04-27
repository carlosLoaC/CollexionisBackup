/* eslint-env node */
/* global process, console */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DOMAIN_DIR = path.resolve(__dirname, '..');
const SRC_DIR = path.join(DOMAIN_DIR, 'src');

let hasSpecsInSrc = false;

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath);
      continue;
    }
    if (entry.name.endsWith('.spec.ts')) {
      console.error(`[trading][guard:test-structure] Found spec in src/: ${path.relative(DOMAIN_DIR, fullPath)}`);
      hasSpecsInSrc = true;
    }
  }
}

walk(SRC_DIR);

if (hasSpecsInSrc) {
  console.error('[trading][guard:test-structure] FAIL - move all *.spec.ts files from src/ to test/');
  process.exit(1);
}

console.log('[trading][guard:test-structure] OK - no *.spec.ts files under src/');
