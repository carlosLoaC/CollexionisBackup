import fs from 'fs';
import path from 'path';

const root = process.cwd();
const srcRoot = path.join(root, 'src');

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
    } else {
      out.push(full);
    }
  }
  return out;
}

if (!fs.existsSync(srcRoot)) {
  console.error('[storage][guard:test-structure] Missing src directory');
  process.exit(1);
}

const specFilesInSrc = walk(srcRoot)
  .filter((file) => file.endsWith('.spec.ts'))
  .map((file) => path.relative(root, file));

if (specFilesInSrc.length > 0) {
  console.error('[storage][guard:test-structure] Test/source separation violated. Move these files to test/ mirror:');
  for (const file of specFilesInSrc) {
    console.error(` - ${file}`);
  }
  process.exit(1);
}

console.log('[storage][guard:test-structure] OK - no *.spec.ts files under src/');
