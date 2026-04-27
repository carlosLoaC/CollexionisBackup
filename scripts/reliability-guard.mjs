import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const rootDir = process.cwd();
const domainsDir = join(rootDir, 'services', 'domains');

if (!existsSync(domainsDir)) {
  console.error('Reliability guard failed: services/domains not found.');
  process.exit(1);
}

function asRel(path) {
  return relative(rootDir, path).replaceAll('\\', '/');
}

function readText(filePath) {
  return readFileSync(filePath, 'utf8');
}

function has(content, pattern) {
  return pattern.test(content);
}

const warnings = [];
const violations = [];
const activeServices = [];
const inactiveServices = [];

const domainEntries = readdirSync(domainsDir)
  .map((name) => ({
    name,
    fullPath: join(domainsDir, name),
  }))
  .filter((entry) => statSync(entry.fullPath).isDirectory());

for (const service of domainEntries) {
  const packageJsonPath = join(service.fullPath, 'package.json');
  if (!existsSync(packageJsonPath)) {
    continue;
  }

  const mainPath = join(service.fullPath, 'src', 'main.ts');
  const healthControllerPath = join(service.fullPath, 'src', 'health.controller.ts');
  const metricsControllerPath = join(service.fullPath, 'src', 'metrics.controller.ts');

  if (!existsSync(mainPath)) {
    inactiveServices.push(service.name);
    warnings.push({
      file: asRel(service.fullPath),
      detail: `service '${service.name}' has no src/main.ts (treated as inactive placeholder)`,
    });
    continue;
  }

  activeServices.push(service.name);

  if (!existsSync(healthControllerPath)) {
    violations.push({
      file: asRel(mainPath),
      detail: 'missing health.controller.ts for active service',
    });
  }

  if (!existsSync(metricsControllerPath)) {
    violations.push({
      file: asRel(mainPath),
      detail: 'missing metrics.controller.ts for active service',
    });
  }

  const mainContent = readText(mainPath);

  const checks = [
    {
      ok: has(mainContent, /new\s+ValidationPipe\s*\(/),
      detail: 'missing global ValidationPipe',
    },
    {
      ok: has(mainContent, /whitelist\s*:\s*true/),
      detail: 'ValidationPipe whitelist:true is required',
    },
    {
      ok: has(mainContent, /forbidNonWhitelisted\s*:\s*true/),
      detail: 'ValidationPipe forbidNonWhitelisted:true is required',
    },
    {
      ok: has(mainContent, /transform\s*:\s*true/),
      detail: 'ValidationPipe transform:true is required',
    },
    {
      ok:
        has(mainContent, /setGlobalPrefix\s*\(/) &&
        has(mainContent, /path\s*:\s*['"]health['"]/) &&
        has(mainContent, /path\s*:\s*['"]metrics['"]/) &&
        has(mainContent, /path\s*:\s*['"]docs['"]/),
      detail: 'setGlobalPrefix with health/metrics/docs exclusions is required',
    },
    {
      ok: has(mainContent, /process\.on\(\s*['"]SIGTERM['"]/) && has(mainContent, /process\.on\(\s*['"]SIGINT['"]/),
      detail: 'graceful shutdown handlers (SIGTERM + SIGINT) are required',
    },
    {
      ok: has(mainContent, /SwaggerModule\.setup\(\s*['"]docs['"]/),
      detail: 'Swagger docs must be mounted at /docs',
    },
    {
      ok: has(mainContent, /app\.listen\([^\n]*['"]0\.0\.0\.0['"]/),
      detail: 'service must listen on 0.0.0.0',
    },
    {
      ok: has(mainContent, /initSentryForService\s*\(/),
      detail: 'initSentryForService(...) is required for backend observability bootstrap',
    },
    {
      ok: has(mainContent, /enableServiceObservability\s*\(/),
      detail: 'enableServiceObservability(...) is required for correlation-id and exception capture',
    },
  ];

  for (const check of checks) {
    if (!check.ok) {
      violations.push({
        file: asRel(mainPath),
        detail: check.detail,
      });
    }
  }

  const hasSentrySignal = has(mainContent, /SENTRY_DSN|@sentry\/|initSentryForService\s*\(/i);
  if (!hasSentrySignal) {
    warnings.push({
      file: asRel(mainPath),
      detail: 'Sentry bootstrap not detected (recommended for production observability)',
    });
  }
}

console.log('Reliability Guard Report');
console.log(`- Active services: ${activeServices.length}`);
console.log(`- Inactive placeholders: ${inactiveServices.length}`);
console.log(`- Critical violations: ${violations.length}`);
console.log(`- Warnings: ${warnings.length}`);

if (warnings.length > 0) {
  console.log('\nWarnings:');
  for (const warning of warnings) {
    console.log(`- ${warning.file}: ${warning.detail}`);
  }
}

if (violations.length > 0) {
  console.error('\nReliability guard failed.');
  for (const violation of violations) {
    console.error(`- ${violation.file}: ${violation.detail}`);
  }
  process.exit(1);
}

console.log('\nReliability guard passed.');
