#!/usr/bin/env node
/**
 * Wires `ResilientHttpModule.forRoot()` into every microservice's root module.
 *
 * Idempotent: skips files that already import ResilientHttpModule.
 *
 * Strategy:
 *  1. Add `ResilientHttpModule` to the `@collexionis/lib/nestjs` import (or
 *     create that import line if absent).
 *  2. Locate `@Module({ imports: [ ConfigModule.forRoot({ ... }), ... ] })`
 *     and insert `ResilientHttpModule.forRoot(),` right AFTER the closing
 *     `}),` of `ConfigModule.forRoot(...)` — using a paren-balanced scan
 *     so spread expressions like `...({ envFilePath: [...] })` inside the
 *     options object don't confuse the matcher.
 */
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const repoRoot = '/home/loa/CollexionisAPP';

const targets = execSync(
  `find ${repoRoot}/services/domains -type f \\( -name "app.module.ts" -o -name "email.module.ts" -o -name "search.module.ts" \\) -not -path "*/dist/*" -not -path "*/node_modules/*"`,
  { encoding: 'utf8' },
)
  .trim()
  .split('\n')
  .filter(Boolean)
  .filter((f) => {
    if (f.endsWith('app.module.ts')) return true;
    const txt = readFileSync(f, 'utf8');
    return /@Module\s*\(/.test(txt) && /export\s+class\s+\w*Module\b/.test(txt);
  });

console.log(`Target root modules (${targets.length}):`);
targets.forEach((t) => console.log('  -', t.replace(repoRoot + '/', '')));

let modified = 0;
let skipped = 0;
let warnings = 0;

for (const file of targets) {
  let src = readFileSync(file, 'utf8');

  if (src.includes('ResilientHttpModule')) {
    skipped++;
    continue;
  }

  // ── Step 1: import injection ───────────────────────────────────────────
  const libImportRegex = /import\s*\{([^}]+)\}\s*from\s*'@collexionis\/lib\/nestjs'\s*;/;
  if (libImportRegex.test(src)) {
    src = src.replace(libImportRegex, (_m, body) => {
      const names = body.split(',').map((s) => s.trim()).filter(Boolean);
      if (!names.includes('ResilientHttpModule')) names.push('ResilientHttpModule');
      names.sort();
      return `import { ${names.join(', ')} } from '@collexionis/lib/nestjs';`;
    });
  } else {
    src = `import { ResilientHttpModule } from '@collexionis/lib/nestjs';\n` + src;
  }

  // ── Step 2: insert into @Module imports array ──────────────────────────
  const startIdx = src.indexOf('ConfigModule.forRoot(');
  if (startIdx === -1) {
    console.warn(`! Skipped array injection in ${file}: no ConfigModule.forRoot`);
    warnings++;
    writeFileSync(file, src, 'utf8');
    continue;
  }
  const openParen = src.indexOf('(', startIdx);
  const endParen = findMatchingParen(src, openParen);
  if (endParen === -1) {
    console.warn(`! Skipped array injection in ${file}: unmatched paren`);
    warnings++;
    writeFileSync(file, src, 'utf8');
    continue;
  }
  let cursor = endParen + 1;
  while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
  if (src[cursor] !== ',') {
    console.warn(`! Skipped array injection in ${file}: no trailing comma after ConfigModule.forRoot`);
    warnings++;
    writeFileSync(file, src, 'utf8');
    continue;
  }
  const insertAt = src.indexOf('\n', cursor) + 1;
  const lineStart = src.lastIndexOf('\n', startIdx) + 1;
  const indent = src.slice(lineStart, startIdx).match(/^\s*/)[0];
  const insertion = `${indent}ResilientHttpModule.forRoot(),\n`;
  src = src.slice(0, insertAt) + insertion + src.slice(insertAt);

  writeFileSync(file, src, 'utf8');
  modified++;
  console.log(`✓ patched ${file.replace(repoRoot + '/', '')}`);
}

console.log(`\nDone — modified=${modified}, skipped=${skipped}, warnings=${warnings}, total=${targets.length}`);

/** Returns index of `)` matching `(` at openIdx, or -1. JS-aware (skips strings/comments). */
function findMatchingParen(text, openIdx) {
  if (text[openIdx] !== '(') return -1;
  let depth = 0;
  let i = openIdx;
  let s = 0; // 0=code 1=' 2=" 3=` 4=// 5=/*
  while (i < text.length) {
    const ch = text[i];
    const nx = text[i + 1];
    if (s === 4) { if (ch === '\n') s = 0; i++; continue; }
    if (s === 5) { if (ch === '*' && nx === '/') { s = 0; i += 2; continue; } i++; continue; }
    if (s === 1) { if (ch === '\\') { i += 2; continue; } if (ch === "'") s = 0; i++; continue; }
    if (s === 2) { if (ch === '\\') { i += 2; continue; } if (ch === '"') s = 0; i++; continue; }
    if (s === 3) { if (ch === '\\') { i += 2; continue; } if (ch === '`') s = 0; i++; continue; }
    if (ch === '/' && nx === '/') { s = 4; i += 2; continue; }
    if (ch === '/' && nx === '*') { s = 5; i += 2; continue; }
    if (ch === "'") { s = 1; i++; continue; }
    if (ch === '"') { s = 2; i++; continue; }
    if (ch === '`') { s = 3; i++; continue; }
    if (ch === '(') depth++;
    else if (ch === ')') { depth--; if (depth === 0) return i; }
    i++;
  }
  return -1;
}
