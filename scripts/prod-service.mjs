import { spawnSync } from 'node:child_process';
import process from 'node:process';

const logger = globalThis.console;

const SERVICE_MAP = {
  ads: '@collexionis/ads',
  auth: '@collexionis/auth',
  automatics: '@collexionis/automatics',
  billing: '@collexionis/billing',
  content: '@collexionis/content',
  email: '@collexionis/email',
  governance: '@collexionis/governance',
  inventory: '@collexionis/inventory',
  notifications: '@collexionis/notifications',
  profile: '@collexionis/profile',
  search: '@collexionis/search',
  social: '@collexionis/social',
  storage: '@collexionis/storage',
  trading: '@collexionis/trading',
  wiki: '@collexionis/wiki',
};

const predeployOnly = process.argv.includes('--predeploy-only');
const deployOnly = process.argv.includes('--deploy-only');

if (predeployOnly && deployOnly) {
  logger.error('Flags conflict: use only one of --predeploy-only or --deploy-only.');
  process.exit(1);
}

const rawArgs = process.argv
  .slice(2)
  .filter((arg) => arg !== '--' && arg !== '--predeploy-only' && arg !== '--deploy-only');
const input = rawArgs.join(',').trim().toLowerCase();
if (!input) {
  logger.error('Usage: pnpm prod:service -- <service[,service2,...]>');
  process.exit(1);
}

const requested = [...new Set(input.split(',').map((s) => s.trim()).filter(Boolean))];
for (const service of requested) {
  if (!SERVICE_MAP[service]) {
    logger.error(`Unknown service: ${service}`);
    process.exit(1);
  }
}

const run = (cmd, args) => {
  const result = spawnSync(cmd, args, { stdio: 'inherit', cwd: process.cwd(), env: process.env });
  if (result.status !== 0) process.exit(result.status ?? 1);
};

if (!deployOnly) {
  for (const service of requested) {
    const pkg = SERVICE_MAP[service];
    logger.log(`\n=== Predeploy ${service} (${pkg}) ===`);
    run('pnpm', ['--filter', pkg, 'build']);
    run('pnpm', ['--filter', pkg, '--if-present', 'test']);
  }
}

if (!predeployOnly) {
  const serviceList = requested.join(',');
  logger.log(`\n=== Local Render image deploy (build + push GHCR + PATCH + deploy): ${serviceList} ===`);
  // Canonical (and ONLY) deploy method for Render services: local docker build,
  // push to GHCR, PATCH the service imagePath, trigger a deploy, wait until live.
  run('node', ['scripts/render-image-deploy-local.mjs', '--services', serviceList]);

  logger.log(`\n=== Strict post-deploy health verification: ${serviceList} ===`);
  run('node', [
    'scripts/prod-relaunch-check.mjs',
    '--strict',
    '--skip-web',
    `--services=${serviceList}`,
  ]);
}

if (!predeployOnly && !deployOnly) {
  logger.log('\n=== Push after successful service deploy ===');
  run('node', ['scripts/git-auto-push-main.mjs']);
}
