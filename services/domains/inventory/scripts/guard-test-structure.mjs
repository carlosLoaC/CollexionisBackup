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
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath);
    } else if (entry.name.endsWith('.spec.ts')) {
      console.error(`[inventory][guard:test-structure] ✗ Found spec in src/: ${path.relative(DOMAIN_DIR, fullPath)}`);
      hasSpecsInSrc = true;
    }
  }
}

walk(SRC_DIR);

if (hasSpecsInSrc) {
  console.error('[inventory][guard:test-structure] FAIL - Move all *.spec.ts files from src/ to test/');
  process.exit(1);
}

console.log('[inventory][guard:test-structure] OK - no *.spec.ts files under src/');
process.exit(0);
