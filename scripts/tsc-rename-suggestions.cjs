#!/usr/bin/env node
/**
 * Rewrite consumer files by following tsc 'Did you mean X?' suggestions.
 *
 * - Runs `tsc --noEmit` in the given workspace.
 * - For every TS2551 / TS2561 error of shape:
 *     file(line,col): error TSxxxx: Property 'foo' does not exist on type 'X'. Did you mean 'Foo'?
 *   it replaces the identifier at (line, col) — only if the identifier exactly matches `foo`.
 * - Idempotent. Safe to run multiple times.
 */
const { execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const WORKSPACE = process.argv[2] || process.cwd();
const TSC_CMD = process.argv[3] || 'pnpm tsc --noEmit';

const errRe = /^(.+?)\((\d+),(\d+)\): error TS(?:2551|2561): (?:Property|Object literal may only specify known properties, but) '([^']+)' (?:does not exist on type|does not exist in type) '[^']*'\. Did you mean (?:to write )?'([^']+)'\?$/;

function run() {
  let raw = '';
  try {
    raw = execSync(TSC_CMD, { cwd: WORKSPACE, stdio: ['ignore', 'pipe', 'pipe'] }).toString();
  } catch (e) {
    raw = (e.stdout?.toString() || '') + (e.stderr?.toString() || '');
  }
  return raw.split('\n');
}

const lines = run();
const fixes = new Map(); // file -> Array<{line,col,old,nu}>
let parsed = 0;
for (const ln of lines) {
  const m = ln.match(errRe);
  if (!m) continue;
  parsed++;
  const [, file, lineStr, colStr, oldName, newName] = m;
  const abs = path.isAbsolute(file) ? file : path.join(WORKSPACE, file);
  if (!fixes.has(abs)) fixes.set(abs, []);
  fixes.get(abs).push({
    line: parseInt(lineStr, 10),
    col: parseInt(colStr, 10),
    old: oldName,
    nu: newName,
  });
}

console.log(`Parsed ${parsed} suggestions across ${fixes.size} files`);

let totalChanges = 0;
for (const [file, edits] of fixes) {
  if (!fs.existsSync(file)) {
    console.warn(`skip missing: ${file}`);
    continue;
  }
  const src = fs.readFileSync(file, 'utf8');
  const fileLines = src.split('\n');
  // Sort by line desc, col desc so column positions remain valid as we mutate.
  edits.sort((a, b) => (b.line - a.line) || (b.col - a.col));
  let touched = 0;
  for (const { line, col, old, nu } of edits) {
    const idx = line - 1;
    if (idx < 0 || idx >= fileLines.length) continue;
    const orig = fileLines[idx];
    const start = col - 1;
    const slice = orig.slice(start, start + old.length);
    if (slice !== old) {
      // Maybe already replaced; check if `nu` is there.
      if (orig.slice(start, start + nu.length) === nu) continue;
      // Skip silently — best-effort.
      continue;
    }
    fileLines[idx] = orig.slice(0, start) + nu + orig.slice(start + old.length);
    touched++;
  }
  if (touched > 0) {
    fs.writeFileSync(file, fileLines.join('\n'));
    totalChanges += touched;
    console.log(`  ${path.relative(WORKSPACE, file)}: ${touched} edits`);
  }
}
console.log(`Total edits applied: ${totalChanges}`);
