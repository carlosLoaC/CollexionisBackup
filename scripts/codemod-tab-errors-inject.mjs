#!/usr/bin/env node
/**
 * Inject errors.tab.<tabKey>.<slot> tree into mobile/locales/translations.ts
 * for es/en/pt. Idempotent: if the `errors: { tab: {` block already exists
 * in a locale, skips that locale.
 *
 * Reads scripts/.tab-errors-manifest.json (populated by codemod-tab-errors-i18n.mjs)
 * and inserts a block right after the `common: {...},` block in each locale.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const TRANS = path.join(ROOT, 'mobile', 'locales', 'translations.ts');
const MANIFEST = path.join(__dirname, '.tab-errors-manifest.json');

const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));

function renderBlock(locale) {
  const prefix = locale === 'en' ? '[EN] ' : locale === 'pt' ? '[PT] ' : '';
  const lines = ['\t\terrors: {', '\t\t\ttab: {'];
  const tabKeys = Object.keys(manifest).sort();
  for (const tabKey of tabKeys) {
    lines.push(`\t\t\t\t${tabKey}: {`);
    for (const [slot, es] of Object.entries(manifest[tabKey])) {
      const value = `${prefix}${es}`.replace(/'/g, "\\'");
      lines.push(`\t\t\t\t\t${slot}: '${value}',`);
    }
    lines.push('\t\t\t\t},');
  }
  lines.push('\t\t\t},');
  lines.push('\t\t},');
  return lines.join('\n') + '\n';
}

function findLocaleOpen(src, locale) {
  const re = new RegExp(`^\\t${locale}: \\{`, 'm');
  const m = re.exec(src);
  return m ? m.index + m[0].length : -1;
}

function findCommonBlockEnd(src, from) {
  // look for `\n\t\tcommon: {` after `from`
  const openIdx = src.indexOf('\n\t\tcommon: {', from);
  if (openIdx < 0) return -1;
  // walk braces
  let depth = 0;
  let i = openIdx;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        // expect `},` next
        const after = src.indexOf(',', i);
        if (after >= 0 && after - i < 3) return after + 1; // position right after `},`
        return i + 1;
      }
    }
    i += 1;
  }
  return -1;
}

function hasErrorsTabBlock(src, from, to) {
  const slice = src.slice(from, to);
  return /\berrors:\s*\{\s*\n\s*tab:\s*\{/.test(slice);
}

let src = fs.readFileSync(TRANS, 'utf8');
const locales = ['es', 'en', 'pt'];
const localeBounds = {};
for (const loc of locales) {
  const start = findLocaleOpen(src, loc);
  localeBounds[loc] = start;
}
// determine ends (next locale start or end-of-file)
const ordered = locales
  .map((l) => ({ loc: l, start: localeBounds[l] }))
  .sort((a, b) => a.start - b.start);
for (let i = 0; i < ordered.length; i += 1) {
  ordered[i].end = i + 1 < ordered.length ? ordered[i + 1].start : src.length;
}

// apply insertions from the LAST locale to the FIRST to preserve offsets
for (let i = ordered.length - 1; i >= 0; i -= 1) {
  const { loc, start, end } = ordered[i];
  if (hasErrorsTabBlock(src, start, end)) {
    console.log(`[${loc}] already has errors.tab block; skipping`);
    continue;
  }
  const afterCommon = findCommonBlockEnd(src, start);
  if (afterCommon < 0 || afterCommon > end) {
    console.error(`[${loc}] could not locate common block end`);
    continue;
  }
  const block = '\n' + renderBlock(loc);
  src = src.slice(0, afterCommon) + block + src.slice(afterCommon);
  console.log(`[${loc}] injected errors.tab block`);
}

fs.writeFileSync(TRANS, src, 'utf8');
console.log('translations.ts updated');
