#!/usr/bin/env node
// Audit each workspace for bare-module imports not declared in its package.json.
// Detects "phantom hoisted" deps that work locally but break on clean Vercel/Render installs.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(process.cwd());
const NODE_BUILTINS = new Set([
  'fs', 'path', 'os', 'crypto', 'http', 'https', 'url', 'stream', 'util',
  'events', 'buffer', 'child_process', 'process', 'querystring', 'zlib',
  'net', 'tls', 'dns', 'assert', 'cluster', 'module', 'readline', 'string_decoder',
  'timers', 'tty', 'vm', 'worker_threads', 'perf_hooks', 'async_hooks',
  'constants', 'console', 'fs/promises', 'stream/web', 'stream/promises',
  'stream/consumers', 'timers/promises', 'dns/promises', 'util/types',
]);

const WORKSPACES = ['web', 'mobile', 'lib'];
// auto-detect services
const SERVICES_DIR = join(ROOT, 'services/domains');
if (existsSync(SERVICES_DIR)) {
  for (const d of readdirSync(SERVICES_DIR)) {
    const p = join(SERVICES_DIR, d);
    if (existsSync(join(p, 'package.json'))) WORKSPACES.push(`services/domains/${d}`);
  }
}

const IMPORT_RE = /(?:^|[\s;{(])(?:import|export)\s+(?:[^'"`]+?\s+from\s+)?['"]([^'"`./][^'"`]*?)['"]/gm;
const REQUIRE_RE = /require\(\s*['"]([^'"`./][^'"`]*?)['"]\s*\)/gm;

function* walk(dir) {
  const skip = new Set(['node_modules', '.next', 'dist', 'build', '.turbo', '.expo', 'android', 'ios', 'coverage', '__tests__']);
  for (const entry of readdirSync(dir)) {
    if (skip.has(entry) || entry.startsWith('.')) continue;
    const full = join(dir, entry);
    let st;
    try { st = statSync(full); } catch { continue; }
    if (st.isDirectory()) yield* walk(full);
    else if (/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(entry)) yield full;
  }
}

function pkgRoot(pkg) {
  // '@scope/name/sub' -> '@scope/name' ; 'name/sub' -> 'name'
  if (pkg.startsWith('@')) {
    const parts = pkg.split('/');
    return parts.slice(0, 2).join('/');
  }
  return pkg.split('/')[0];
}

let totalIssues = 0;
for (const ws of WORKSPACES) {
  const wsPath = join(ROOT, ws);
  const pkgPath = join(wsPath, 'package.json');
  if (!existsSync(pkgPath)) continue;
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const declared = new Set([
    ...Object.keys(pkg.dependencies || {}),
    ...Object.keys(pkg.devDependencies || {}),
    ...Object.keys(pkg.peerDependencies || {}),
    ...Object.keys(pkg.optionalDependencies || {}),
  ]);
  // workspace siblings via pnpm-workspace are also OK
  declared.add('@collexionis/lib');

  const srcDir = existsSync(join(wsPath, 'src')) ? join(wsPath, 'src') : wsPath;
  const missing = new Map(); // pkg -> Set<file>
  for (const file of walk(srcDir)) {
    let content;
    try { content = readFileSync(file, 'utf8'); } catch { continue; }
    for (const re of [IMPORT_RE, REQUIRE_RE]) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(content)) !== null) {
        const root = pkgRoot(m[1]);
        if (NODE_BUILTINS.has(root)) continue;
        if (root.startsWith('node:')) continue;
        if (declared.has(root)) continue;
        if (!missing.has(root)) missing.set(root, new Set());
        missing.get(root).add(file.replace(ROOT + '/', ''));
      }
    }
  }
  if (missing.size === 0) {
    console.log(`✅ ${ws}: clean`);
  } else {
    console.log(`❌ ${ws}: ${missing.size} undeclared imports`);
    for (const [p, files] of missing) {
      const sample = [...files].slice(0, 2).join(', ');
      const more = files.size > 2 ? ` (+${files.size - 2})` : '';
      console.log(`   - ${p}  →  ${sample}${more}`);
      totalIssues++;
    }
  }
}
process.exit(totalIssues > 0 ? 1 : 0);
