import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const rootDir = process.cwd();
const domainsDir = join(rootDir, 'services', 'domains');

function rel(path) {
  return relative(rootDir, path).replaceAll('\\', '/');
}

function has(text, pattern) {
  return pattern.test(text);
}

const violations = [];
const warnings = [];

const services = readdirSync(domainsDir)
  .map((name) => ({ name, path: join(domainsDir, name) }))
  .filter((entry) => statSync(entry.path).isDirectory())
  .map((entry) => ({
    ...entry,
    mainPath: join(entry.path, 'src', 'main.ts'),
  }))
  .filter((entry) => existsSync(entry.mainPath));

for (const service of services) {
  const content = readFileSync(service.mainPath, 'utf8');

  const checks = [
    {
      ok: has(content, /function\s+validateCriticalEnv\s*\(/),
      detail: 'missing validateCriticalEnv(...) function',
    },
    {
      ok: has(content, /validateCriticalEnv\(isProduction\)/),
      detail: 'bootstrap must call validateCriticalEnv(isProduction)',
    },
    {
      ok: has(content, /CORS_ORIGINS/),
      detail: 'bootstrap must validate/use CORS_ORIGINS',
    },
    {
      ok: has(content, /must not contain \"\*\" in production|must not contain "\*" in production/),
      detail: 'production CORS wildcard rejection message not found',
    },
    {
      ok: has(content, /assertHttpUrl\(\s*['"]SERVICE_IP|SERVICE_IP\//),
      detail: 'SERVICE_IP/SERVICE_URL strict URL validation not found',
    },
    {
      ok: has(content, /assertStrongSecret\(\s*['"]SYSTEM_API_KEY['"]/),
      detail: 'SYSTEM_API_KEY minimum strength check not found (recommended)',
      warningOnly: true,
    },
    {
      ok: has(content, /UPSTASH_REDIS_REST_URL/) && has(content, /UPSTASH_REDIS_REST_TOKEN/),
      detail: 'distributed rate limit env keys not found (recommended for production)',
      warningOnly: true,
    },
  ];

  for (const check of checks) {
    if (check.ok) continue;
    const item = { file: rel(service.mainPath), detail: check.detail };
    if (check.warningOnly) warnings.push(item);
    else violations.push(item);
  }
}

console.log('Security Guard Report');
console.log(`- Active services audited: ${services.length}`);
console.log(`- Critical violations: ${violations.length}`);
console.log(`- Warnings: ${warnings.length}`);

if (warnings.length > 0) {
  console.log('\nWarnings:');
  for (const warning of warnings) {
    console.log(`- ${warning.file}: ${warning.detail}`);
  }
}

if (violations.length > 0) {
  console.error('\nSecurity guard failed.');
  for (const violation of violations) {
    console.error(`- ${violation.file}: ${violation.detail}`);
  }
  process.exit(1);
}

console.log('\nSecurity guard passed.');
