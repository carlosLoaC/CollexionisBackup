#!/usr/bin/env node
/**
 * DB Schema Audit — Collexionis
 *
 * Strategy:
 *   1. Parse `lib/src/prisma/shared.prisma`. Extract every model and every
 *      scalar/relation field (skip pure relation declarations? — no: keep
 *      them, they're real columns/joins and we want to know if any code
 *      reads/writes them).
 *   2. Walk service code (services/**, lib/src/**, mobile/**, web/src/**)
 *      and grep for occurrences of each `Model` and `Model.field`. We use
 *      cheap regex over the raw source — false positives are OK because
 *      a fantasma column is one with ZERO hits, not "few hits".
 *   3. Report to docs/db-audit-2026-05-06.md as three tables:
 *        - models with zero usage (candidates: drop table)
 *        - fields with zero usage (candidates: drop column)
 *        - fields written but never read (counters that nobody consumes)
 *
 * The script does NOT mutate the schema. It only emits the report.
 *
 * Usage:
 *   node scripts/db-audit.mjs
 */

import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const SCHEMA_PATH = join(ROOT, 'lib/src/prisma/shared.prisma');
const OUT_PATH = join(ROOT, 'docs/db-audit-2026-05-06.md');

const SOURCE_DIRS = [
  'services',
  'lib/src',
  'mobile/components',
  'mobile/common',
  'mobile/app',
  'mobile/hooks',
  'mobile/contexts',
  'mobile/utils',
  'web/src',
];

const SOURCE_EXTS = new Set(['.ts', '.tsx', '.mts', '.cts', '.mjs', '.js']);
const IGNORE_DIRS = new Set([
  'node_modules', 'dist', 'build', '.turbo', '.next', '.expo',
  'generated', 'coverage', '__snapshots__',
]);

// Models we never want to flag as dead (Prisma internals or seed-only):
const ALWAYS_KEEP_MODELS = new Set([
  // (none — let the report show everything; we'll review)
]);

// ── 1) Parse schema ────────────────────────────────────────────────────────
function parseSchema(src) {
  const models = new Map(); // name → { fields: Map<name, {type, raw}> }
  const enums = new Map();  // name → values[]
  let i = 0;
  while (i < src.length) {
    // Skip whitespace + comments
    while (i < src.length && (src[i] === ' ' || src[i] === '\t' || src[i] === '\n' || src[i] === '\r')) i++;
    if (src.startsWith('//', i)) { i = src.indexOf('\n', i); if (i < 0) break; continue; }
    if (src.startsWith('model ', i)) {
      i += 6;
      const nameStart = i;
      while (i < src.length && src[i] !== ' ' && src[i] !== '\t' && src[i] !== '{') i++;
      const name = src.slice(nameStart, i).trim();
      while (i < src.length && src[i] !== '{') i++;
      i++; // skip {
      const bodyStart = i;
      let depth = 1;
      while (i < src.length && depth > 0) {
        if (src[i] === '{') depth++;
        else if (src[i] === '}') depth--;
        if (depth > 0) i++;
      }
      const body = src.slice(bodyStart, i);
      i++; // skip }
      const fields = new Map();
      body.split('\n').forEach((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('@@')) return;
        // Field line: "name Type ..." (Type may be Type? Type[] etc)
        const m = /^([A-Za-z_][A-Za-z0-9_]*)\s+([A-Za-z_][A-Za-z0-9_\[\]\?]*)/.exec(trimmed);
        if (!m) return;
        const fieldName = m[1];
        const fieldType = m[2];
        fields.set(fieldName, { type: fieldType, raw: trimmed });
      });
      models.set(name, { fields });
      continue;
    }
    if (src.startsWith('enum ', i)) {
      i += 5;
      const nameStart = i;
      while (i < src.length && src[i] !== ' ' && src[i] !== '\t' && src[i] !== '{') i++;
      const name = src.slice(nameStart, i).trim();
      while (i < src.length && src[i] !== '{') i++;
      i++;
      const bodyStart = i;
      let depth = 1;
      while (i < src.length && depth > 0) {
        if (src[i] === '{') depth++;
        else if (src[i] === '}') depth--;
        if (depth > 0) i++;
      }
      const body = src.slice(bodyStart, i);
      i++;
      const values = body
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('//'))
        .map((l) => l.split(/\s+/)[0])
        .filter(Boolean);
      enums.set(name, values);
      continue;
    }
    i++;
  }
  return { models, enums };
}

// ── 2) Walk source ─────────────────────────────────────────────────────────
function* walk(dir) {
  let entries;
  try { entries = readdirSync(dir); } catch { return; }
  for (const e of entries) {
    if (IGNORE_DIRS.has(e)) continue;
    const full = join(dir, e);
    let st; try { st = statSync(full); } catch { continue; }
    if (st.isDirectory()) yield* walk(full);
    else if (st.isFile()) {
      const idx = e.lastIndexOf('.');
      if (idx >= 0 && SOURCE_EXTS.has(e.slice(idx))) yield full;
    }
  }
}

function loadSources() {
  const files = [];
  for (const d of SOURCE_DIRS) {
    for (const f of walk(join(ROOT, d))) {
      // Skip generated/dist/d.ts
      if (f.endsWith('.d.ts')) continue;
      if (f.includes('/generated/')) continue;
      if (f.includes('/dist/')) continue;
      try {
        const src = readFileSync(f, 'utf8');
        files.push({ path: relative(ROOT, f), src });
      } catch { /* skip */ }
    }
  }
  return files;
}

// ── 3) Cross-reference ─────────────────────────────────────────────────────
function buildFieldRegex(field) {
  // Match `.field` or `field:` (object key) or `'field'` / `"field"` with word boundary
  const f = field.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:[.\\[]\\s*${f}\\b|\\b${f}\\s*:|['"\`]${f}['"\`])`);
}

function buildModelRegex(model) {
  // Match `prisma.model` (lower or upper), `prismaService.model`, `Prisma.Model`,
  // or the type name itself in import/usage `Model`.
  const m = model.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const lower = m.charAt(0).toLowerCase() + m.slice(1);
  const lowerEsc = lower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:\\bprisma\\.${lowerEsc}\\b|\\bPrisma\\.${m}\\b|\\b${m}\\b)`);
}

function classifyAccess(line, fieldName) {
  // We don't try to distinguish reads vs writes with a single line — `field:`
  // can be a write (`data: { field: x }`) or a read (`select: { field: true }`)
  // and we can't tell from one line. Treat every hit as a generic "use".
  return 'use';
}

function audit() {
  const schemaSrc = readFileSync(SCHEMA_PATH, 'utf8');
  const { models, enums } = parseSchema(schemaSrc);
  const sources = loadSources();
  console.error(`[audit] schema: ${models.size} models, ${enums.size} enums`);
  console.error(`[audit] sources: ${sources.length} files`);

  const modelStats = new Map();
  for (const name of models.keys()) {
    modelStats.set(name, { hits: 0, files: new Set(), fields: new Map() });
    for (const f of models.get(name).fields.keys()) {
      modelStats.get(name).fields.set(f, { uses: 0, files: new Set() });
    }
  }

  for (const file of sources) {
    const lines = file.src.split('\n');
    for (const [modelName, info] of models.entries()) {
      const re = buildModelRegex(modelName);
      if (!re.test(file.src)) continue;
      const stat = modelStats.get(modelName);
      stat.hits += 1;
      stat.files.add(file.path);
      // For each field of this model, search.
      for (const fieldName of info.fields.keys()) {
        const fre = buildFieldRegex(fieldName);
        for (const line of lines) {
          if (!fre.test(line)) continue;
          if (file.path.endsWith('shared.prisma')) continue;
          const fs = stat.fields.get(fieldName);
          fs.files.add(file.path);
          fs.uses += 1;
        }
      }
    }
  }

  return { models, modelStats };
}

// ── 4) Render ──────────────────────────────────────────────────────────────
function render({ models, modelStats }) {
  const today = new Date().toISOString().slice(0, 10);
  const lines = [];
  lines.push(`# DB Schema Audit — ${today}`);
  lines.push('');
  lines.push('Generated by `scripts/db-audit.mjs`. **Read-only report.** No schema changes are applied here.');
  lines.push('');
  lines.push('Heuristic: regex hits across `services/`, `lib/src/`, `mobile/`, `web/src/`. False positives are tolerated. **Zero hits = candidate to drop.**');
  lines.push('');

  // 1) Dead models
  const dead = [];
  const usedModels = [];
  for (const [name, stat] of modelStats.entries()) {
    if (ALWAYS_KEEP_MODELS.has(name)) continue;
    if (stat.hits === 0) dead.push(name);
    else usedModels.push([name, stat]);
  }
  lines.push(`## 1) Models with zero references (${dead.length})`);
  lines.push('');
  if (dead.length === 0) lines.push('_(none)_');
  else dead.sort().forEach((n) => lines.push(`- \`${n}\``));
  lines.push('');

  // 2) Fields per model: zero hits
  lines.push(`## 2) Fields with zero references`);
  lines.push('');
  lines.push('Grouped by model. Only models that ARE used are shown — fields here are dead inside a live model. Relations (`Type[]` back-references) are excluded by default — back-references rarely appear by name in code but are required by Prisma for the inverse side.');
  lines.push('');
  let zeroFieldCount = 0;
  for (const [name, stat] of usedModels.sort((a, b) => a[0].localeCompare(b[0]))) {
    const zero = [];
    for (const [field, fs] of stat.fields.entries()) {
      if (fs.uses > 0) continue;
      const meta = models.get(name).fields.get(field);
      // Skip pure relation back-references (Type[] arrays) — they have no DB column.
      if (/\[\]$/.test(meta.type)) continue;
      zero.push(field);
    }
    if (zero.length === 0) continue;
    zeroFieldCount += zero.length;
    lines.push(`### ${name}`);
    zero.sort().forEach((f) => {
      const meta = models.get(name).fields.get(f);
      lines.push(`- \`${f}\` — \`${meta.type}\``);
    });
    lines.push('');
  }
  lines.push(`_Total dead fields (excluding relation arrays): ${zeroFieldCount}_`);
  lines.push('');

  // 3) Low-usage scalar fields (1 hit only — likely only the schema itself or one place)
  lines.push(`## 3) Scalar fields with exactly 1 reference`);
  lines.push('');
  lines.push('Likely defined and used in only one place — review whether they are necessary.');
  lines.push('');
  let oneHitCount = 0;
  for (const [name, stat] of usedModels.sort((a, b) => a[0].localeCompare(b[0]))) {
    const ones = [];
    for (const [field, fs] of stat.fields.entries()) {
      if (fs.uses !== 1) continue;
      const meta = models.get(name).fields.get(field);
      if (/\[\]$/.test(meta.type)) continue;
      ones.push([field, [...fs.files][0]]);
    }
    if (ones.length === 0) continue;
    oneHitCount += ones.length;
    lines.push(`### ${name}`);
    ones.sort((a, b) => a[0].localeCompare(b[0])).forEach(([f, file]) => {
      lines.push(`- \`${f}\` — only in \`${file}\``);
    });
    lines.push('');
  }
  lines.push(`_Total fields with exactly 1 reference: ${oneHitCount}_`);
  lines.push('');

  // 4) Summary stats per model
  lines.push(`## 4) Summary per model`);
  lines.push('');
  lines.push('| Model | Files referencing | Scalar/relation fields | Dead fields |');
  lines.push('|---|---:|---:|---:|');
  for (const [name, stat] of usedModels.sort((a, b) => a[0].localeCompare(b[0]))) {
    let dead = 0;
    for (const [field, fs] of stat.fields.entries()) {
      const meta = models.get(name).fields.get(field);
      if (/\[\]$/.test(meta.type)) continue;
      if (fs.uses === 0) dead++;
    }
    lines.push(`| ${name} | ${stat.files.size} | ${stat.fields.size} | ${dead} |`);
  }
  lines.push('');

  return lines.join('\n');
}

// ── main ───────────────────────────────────────────────────────────────────
const result = audit();
const md = render(result);
writeFileSync(OUT_PATH, md, 'utf8');
console.error(`[audit] wrote ${relative(ROOT, OUT_PATH)}`);
