#!/usr/bin/env node
/**
 * Codemod: replace hardcoded Spanish fallback error strings in mobile/app/(tabs)/*.tsx
 * with useI18n() t('errors.tab.<key>.<slot>') calls, and emit a manifest of
 * (key, Spanish) pairs to feed the translations.ts injector.
 *
 * Safe to re-run: if a file already uses useI18n AND its fallback is already a t() call,
 * it is skipped.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const TABS_DIR = path.join(ROOT, 'mobile', 'app', '(tabs)');
const MANIFEST = path.join(__dirname, '.tab-errors-manifest.json');

const FALLBACK_RE = /: ['"](No se (?:pudo|pudieron|pudimos)[^'"]+)['"]/g;

function camelFromFile(filename) {
  const base = filename.replace(/\.tsx$/, '');
  return base.charAt(0).toLowerCase() + base.slice(1);
}

function ensureUseI18nImport(src) {
  if (/from ['"]@\/contexts\/I18nContext['"]/.test(src)) return { src, changed: false };
  // insert after the first block of imports
  const lines = src.split('\n');
  let lastImportIdx = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (/^import /.test(lines[i])) lastImportIdx = i;
    else if (lastImportIdx >= 0 && lines[i].trim() === '') break;
  }
  if (lastImportIdx < 0) return { src, changed: false };
  lines.splice(lastImportIdx + 1, 0, `import { useI18n } from '@/contexts/I18nContext';`);
  return { src: lines.join('\n'), changed: true };
}

function ensureUseI18nCall(src) {
  if (/useI18n\s*\(\s*\)/.test(src)) return { src, changed: false };
  // find first "export default function Screen" or "function Screen" then inject after opening brace
  const m = src.match(/export default function \w+\s*\([^)]*\)\s*\{/);
  if (!m) return { src, changed: false };
  const idx = m.index + m[0].length;
  const injected = `\n  const { t } = useI18n();`;
  return { src: src.slice(0, idx) + injected + src.slice(idx), changed: true };
}

const manifest = {};
const files = fs
  .readdirSync(TABS_DIR)
  .filter((f) => f.endsWith('.tsx') && !f.startsWith('_'));

let totalReplacements = 0;
let filesTouched = 0;

for (const file of files) {
  const full = path.join(TABS_DIR, file);
  let src = fs.readFileSync(full, 'utf8');
  const original = src;
  const tabKey = camelFromFile(file);
  const tabManifest = {};
  let slotIdx = 0;

  src = src.replace(FALLBACK_RE, (match, spanish) => {
    const slot = slotIdx === 0 ? 'loadFailed' : `loadFailed${slotIdx}`;
    slotIdx += 1;
    tabManifest[slot] = spanish;
    totalReplacements += 1;
    return `: t('errors.tab.${tabKey}.${slot}')`;
  });

  if (src === original) continue;

  const i1 = ensureUseI18nImport(src);
  const i2 = ensureUseI18nCall(i1.src);
  src = i2.src;

  fs.writeFileSync(full, src, 'utf8');
  manifest[tabKey] = tabManifest;
  filesTouched += 1;
}

fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2), 'utf8');
console.log(`tab-errors codemod: ${filesTouched} files touched, ${totalReplacements} fallbacks replaced`);
console.log(`manifest → ${path.relative(ROOT, MANIFEST)}`);
