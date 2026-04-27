/* eslint-env node */
/* global process, console */
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const srcDir = path.join(root, 'src');

async function walk(dir, out = []) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await walk(full, out);
      continue;
    }
    if (entry.isFile() && entry.name.endsWith('.spec.ts')) {
      out.push(full);
    }
  }
  return out;
}

async function exists(dir) {
  try {
    const s = await stat(dir);
    return s.isDirectory();
  } catch {
    return false;
  }
}

const hasSrc = await exists(srcDir);
if (!hasSrc) {
  console.log('[email][guard:test-structure] src/ not found; skipping');
  process.exit(0);
}

const specFiles = await walk(srcDir);
if (specFiles.length > 0) {
  console.error('[email][guard:test-structure] FAIL - found *.spec.ts files under src/:');
  for (const file of specFiles) {
    console.error(` - ${path.relative(root, file)}`);
  }
  process.exit(1);
}

console.log('[email][guard:test-structure] OK - no *.spec.ts files under src/');
