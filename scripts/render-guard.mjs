import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const rootDir = process.cwd();
const domainsDir = join(rootDir, 'services', 'domains');

function rel(path) {
  return relative(rootDir, path).replaceAll('\\', '/');
}

function read(path) {
  return readFileSync(path, 'utf8');
}

function parseArrayLiteral(source, variableName) {
  const regex = new RegExp(`const\\s+${variableName}\\s*=\\s*\\[(.*?)\\];`, 's');
  const match = source.match(regex);
  if (!match) return [];
  return [...match[1].matchAll(/name:\s*'([^']+)'|'([^']+)'/g)]
    .map((entry) => entry[1] || entry[2])
    .filter(Boolean);
}

function parseObjectKeys(source, variableName) {
  const regex = new RegExp(`const\\s+${variableName}\\s*=\\s*\\{(.*?)\\};`, 's');
  const match = source.match(regex);
  if (!match) return [];
  return [...match[1].matchAll(/\n\s*([a-zA-Z0-9_-]+):/g)].map((entry) => entry[1]);
}

const activeServices = readdirSync(domainsDir)
  .map((name) => ({ name, dir: join(domainsDir, name) }))
  .filter((entry) => statSync(entry.dir).isDirectory())
  .filter((entry) => existsSync(join(entry.dir, 'src', 'main.ts')))
  .map((entry) => entry.name)
  .sort();

const violations = [];

const prodServiceSource = read(join(rootDir, 'scripts', 'prod-service.mjs'));
const buildTargetSource = read(join(rootDir, 'scripts', 'build-target.mjs'));
const relaunchSource = read(join(rootDir, 'scripts', 'prod-relaunch-check.mjs'));
const gitChangesSource = read(join(rootDir, 'scripts', 'git-changes.mjs'));

const prodServiceKeys = parseObjectKeys(prodServiceSource, 'SERVICE_MAP').sort();
const buildTargetKeys = parseObjectKeys(buildTargetSource, 'SERVICE_FILTER').sort();
const relaunchNames = parseArrayLiteral(relaunchSource, 'SERVICE_MAP').sort();
const changedServices = parseArrayLiteral(gitChangesSource, 'ALL_SERVICES').sort();

for (const service of activeServices) {
  if (!prodServiceKeys.includes(service)) {
    violations.push(`scripts/prod-service.mjs missing active service '${service}'`);
  }
  if (!buildTargetKeys.includes(service)) {
    violations.push(`scripts/build-target.mjs missing active service '${service}'`);
  }
  if (!relaunchNames.includes(service)) {
    violations.push(`scripts/prod-relaunch-check.mjs missing active service '${service}'`);
  }
  if (!changedServices.includes(service)) {
    violations.push(`scripts/git-changes.mjs missing active service '${service}'`);
  }

  const healthPath = join(domainsDir, service, 'src', 'health.controller.ts');
  const metricsPath = join(domainsDir, service, 'src', 'metrics.controller.ts');
  const mainPath = join(domainsDir, service, 'src', 'main.ts');
  const pkgPath = join(domainsDir, service, 'package.json');

  if (!existsSync(healthPath) || !existsSync(metricsPath)) {
    violations.push(`${service} missing health or metrics controller`);
    continue;
  }

  const health = read(healthPath);
  const metrics = read(metricsPath);
  const main = read(mainPath);
  const pkg = JSON.parse(read(pkgPath));

  if (!/@Controller\('health'\)|@Controller\(\)\s*[\s\S]*@Get\('health'\)/.test(health)) {
    violations.push(`${rel(healthPath)} must expose canonical /health route`);
  }
  if (!/@Controller\('metrics'\)|@Controller\(\)\s*[\s\S]*@Get\('metrics'\)/.test(metrics)) {
    violations.push(`${rel(metricsPath)} must expose canonical /metrics route`);
  }
  if (!/SwaggerModule\.setup\('docs'/.test(main)) {
    violations.push(`${rel(mainPath)} must mount docs at /docs`);
  }
  if (!/logger\.log\(`❤️\s+Health check:/.test(main) && !/logger\.log\(`❤️  Health check:/.test(main)) {
    violations.push(`${rel(mainPath)} should log canonical /health endpoint`);
  }
  if (!/logger\.log\(`📊 Metrics:/.test(main)) {
    violations.push(`${rel(mainPath)} should log canonical /metrics endpoint`);
  }
  if (!pkg.scripts?.start || !pkg.scripts?.build || !pkg.scripts?.prod) {
    violations.push(`${rel(pkgPath)} must define start/build/prod scripts`);
  }
}

if (violations.length > 0) {
  console.error('Render guard failed.');
  for (const violation of violations) {
    console.error(`- ${violation}`);
  }
  process.exit(1);
}

console.log(`Render guard passed. Active services audited: ${activeServices.length}`);
