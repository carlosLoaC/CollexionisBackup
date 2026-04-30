import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';

const rootDir = process.cwd();
const servicesDir = join(rootDir, 'services');
const domainsDir = join(servicesDir, 'domains');

const ALLOWED_ROOT_SERVICE_FOLDERS = new Set([
  // Final topology roots
  'domains',
  'platform',
]);

const ALLOWED_ACTOR_CREATE_PREFIXES = [
  'services/domains/auth/src/',
];

const ALLOWED_NOTIFICATION_PERSIST_PREFIXES = [
  'services/domains/notifications/src/',
];

const ALLOWED_INTERNAL_DISPATCH_URL_PATHS = new Set([
  'lib/src/nestjs/notifications/dispatch-system-notification.ts',
]);

const INTERNAL_URL_TOKEN = /(URL|API_URL|SERVICE_URL)/;
const EXTERNAL_URL_TOKENS = ['EXPO_', 'SUPABASE', 'PWNEDPASSWORDS'];
const MIN_INTERNAL_TIMEOUT_MS = 90_000;

function parseMsLiteral(value) {
  if (!value) return null;
  const normalized = String(value).replaceAll('_', '').trim();
  const parsed = Number.parseInt(normalized, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function isExternalTargetToken(token) {
  return EXTERNAL_URL_TOKENS.some((marker) => token.includes(marker));
}

function collectInternalFetchViolations(relPath, content) {
  const violations = [];
  const regex = /fetch\s*\(\s*`[^`]*\$\{([^}]*)\}[^`]*`\s*,/g;
  let match;

  while ((match = regex.exec(content)) !== null) {
    const callStart = match.index;
    const call = content.slice(callStart, Math.min(content.length, callStart + 2200));
    const targetToken = String(match[1] || '');

    if (!INTERNAL_URL_TOKEN.test(targetToken) || isExternalTargetToken(targetToken)) {
      continue;
    }

    if (!/signal\s*:|timeoutMs\s*:/.test(call)) {
      violations.push('internal fetch() call missing timeout/signal guard');
      continue;
    }

    const abortMatch = call.match(/AbortSignal\.timeout\(([^)]+)\)/);
    if (abortMatch) {
      const ms = parseMsLiteral(abortMatch[1]);
      if (ms !== null && ms < MIN_INTERNAL_TIMEOUT_MS) {
        violations.push(`internal fetch() AbortSignal timeout too low (${ms}ms < ${MIN_INTERNAL_TIMEOUT_MS}ms)`);
      }
    }

    const timeoutMsMatch = call.match(/timeoutMs\s*:\s*([^,}\n]+)/);
    if (timeoutMsMatch) {
      const ms = parseMsLiteral(timeoutMsMatch[1]);
      if (ms !== null && ms < MIN_INTERNAL_TIMEOUT_MS) {
        violations.push(`internal fetch() timeoutMs too low (${ms}ms < ${MIN_INTERNAL_TIMEOUT_MS}ms)`);
      }
    }
  }

  return violations.map((violation) => ({ file: relPath, violation }));
}

function collectInternalHttpServiceViolations(relPath, content) {
  const violations = [];
  const regex = /httpService\.(get|post|put|patch|delete)\s*\(/g;
  let match;

  while ((match = regex.exec(content)) !== null) {
    const callStart = match.index;
    const call = content.slice(callStart, Math.min(content.length, callStart + 2200));
    if (!/\$\{[^}]*?(URL|API_URL|SERVICE_URL)[^}]*?\}/.test(call)) {
      continue;
    }

    if (/\$\{[^}]*?(EXPO_|SUPABASE|PWNEDPASSWORDS)[^}]*?\}/.test(call)) {
      continue;
    }

    const timeoutMatch = call.match(/timeout\s*:\s*([^,}\n]+)/);
    if (!timeoutMatch) {
      violations.push('internal httpService call missing timeout');
      continue;
    }

    const ms = parseMsLiteral(timeoutMatch[1]);
    if (ms !== null && ms < MIN_INTERNAL_TIMEOUT_MS) {
      violations.push(`internal httpService timeout too low (${ms}ms < ${MIN_INTERNAL_TIMEOUT_MS}ms)`);
    }
  }

  return violations.map((violation) => ({ file: relPath, violation }));
}

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === 'dist' || entry === '.turbo' || entry === '.next') {
      continue;
    }
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      walk(full, out);
      continue;
    }
    if (extname(full) === '.ts') {
      out.push(full);
    }
  }
  return out;
}

function hasAllowedPrefix(path, prefixes) {
  return prefixes.some((prefix) => path.startsWith(prefix));
}

function safeReadJson(filePath) {
  try {
    return JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function collectPackageManifests(baseDir) {
  if (!existsSync(baseDir)) return [];

  const manifests = [];
  for (const entry of readdirSync(baseDir)) {
    const full = join(baseDir, entry);
    const st = statSync(full);
    if (!st.isDirectory()) continue;
    const packageJsonPath = join(full, 'package.json');
    if (!existsSync(packageJsonPath)) continue;

    const json = safeReadJson(packageJsonPath);
    manifests.push({
      dirName: entry,
      packageJsonPath,
      packageName: json?.name,
    });
  }

  return manifests;
}

function checkFile(relPath, content) {
  const violations = [];

  if (/\bactor\.create\s*\(/.test(content) && !hasAllowedPrefix(relPath, ALLOWED_ACTOR_CREATE_PREFIXES)) {
    violations.push('actor.create outside auth service');
  }

  if (/\bnotification\.create(?:Many)?\s*\(/.test(content) && !hasAllowedPrefix(relPath, ALLOWED_NOTIFICATION_PERSIST_PREFIXES)) {
    violations.push('notification persistence outside notifications service');
  }

  if (content.includes('/api/notifications/internal/dispatch') && !ALLOWED_INTERNAL_DISPATCH_URL_PATHS.has(relPath)) {
    violations.push('direct internal notification dispatch URL usage outside shared dispatcher');
  }

  for (const item of collectInternalFetchViolations(relPath, content)) {
    violations.push(item.violation);
  }

  for (const item of collectInternalHttpServiceViolations(relPath, content)) {
    violations.push(item.violation);
  }

  return violations;
}

const files = [
  ...walk(servicesDir),
  ...walk(join(rootDir, 'lib')),
];

const allViolations = [];
for (const filePath of files) {
  const relPath = relative(rootDir, filePath).replaceAll('\\', '/');
  const content = readFileSync(filePath, 'utf8');
  const violations = checkFile(relPath, content);
  if (violations.length > 0) {
    for (const violation of violations) {
      allViolations.push({ file: relPath, violation });
    }
  }
}

// Structural guardrails: no ambiguous service topology.
const serviceRootEntries = readdirSync(servicesDir)
  .filter((entry) => statSync(join(servicesDir, entry)).isDirectory());

for (const folderName of serviceRootEntries) {
  if (!ALLOWED_ROOT_SERVICE_FOLDERS.has(folderName)) {
    allViolations.push({
      file: `services/${folderName}`,
      violation: 'unknown top-level services folder (update architecture policy or move folder)',
    });
  }
}

const rootServicePackages = collectPackageManifests(servicesDir)
  .filter((pkg) => pkg.dirName !== 'domains' && pkg.dirName !== 'platform');
const domainServicePackages = collectPackageManifests(domainsDir);

const rootByDirName = new Map(rootServicePackages.map((pkg) => [pkg.dirName, pkg]));
for (const domainPkg of domainServicePackages) {
  if (rootByDirName.has(domainPkg.dirName)) {
    allViolations.push({
      file: relative(rootDir, domainPkg.packageJsonPath).replaceAll('\\', '/'),
      violation: `duplicate service directory '${domainPkg.dirName}' exists in both services/ and services/domains/`,
    });
  }
}

const packageNameToPaths = new Map();
for (const pkg of [...rootServicePackages, ...domainServicePackages]) {
  if (!pkg.packageName) continue;
  const rel = relative(rootDir, pkg.packageJsonPath).replaceAll('\\', '/');
  const paths = packageNameToPaths.get(pkg.packageName) ?? [];
  paths.push(rel);
  packageNameToPaths.set(pkg.packageName, paths);
}

for (const [pkgName, paths] of packageNameToPaths.entries()) {
  if (paths.length > 1) {
    allViolations.push({
      file: paths.join(' | '),
      violation: `duplicate workspace package name '${pkgName}'`,
    });
  }
}

if (!existsSync(join(servicesDir, 'platform', 'shared'))) {
  allViolations.push({
    file: 'services/platform',
    violation: 'missing services/platform/shared (required internal backend shared layer)',
  });
}

if (allViolations.length > 0) {
  console.error('Architecture guard failed. Violations found:');
  for (const item of allViolations) {
    console.error(`- ${item.file}: ${item.violation}`);
  }
  process.exit(1);
}

console.log('Architecture guard passed.');
