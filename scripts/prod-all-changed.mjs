import { spawnSync } from 'node:child_process';
import { getChangedScope } from './git-changes.mjs';

const logger = globalThis.console;
const args = process.argv.slice(2);
const forceAll = args.includes('--all') || process.env.PROD_FORCE_ALL === '1';

const run = (command, args) => {
  const result = spawnSync(command, args, {
    cwd: process.cwd(),
    env: process.env,
    stdio: 'inherit',
  });

  if (result.status !== 0) process.exit(result.status ?? 1);
};

const changed = getChangedScope();

const targets = {
  services: forceAll ? [] : changed.directServices,
  web: forceAll ? true : changed.web,
  mobile: forceAll ? true : changed.mobile,
};

if (forceAll) {
  logger.log('Forced mode enabled: deploying web + mobile only.');
  logger.log('Services are intentionally skipped in --all mode to prevent massive Render deploys.');
}

if (targets.services.length === 0 && !targets.web && !targets.mobile) {
  logger.log('No changes detected in services, web, or mobile. Nothing to deploy.');
  logger.log('Tip: use "pnpm prod -- --all" to force web/mobile deploy only.');
  process.exit(0);
}

if (targets.services.length > 0) {
  const services = targets.services.join(',');
  logger.log(`Services changed: ${services} (predeploy local)`);
  run('node', ['scripts/prod-service.mjs', services, '--predeploy-only']);
}

if (targets.web) {
  logger.log('Web changed: running local predeploy.');
  run('pnpm', ['--filter', '@collexionis/web', 'run', 'prod:predeploy']);
}

if (targets.mobile) {
  logger.log('Mobile changed: running local predeploy.');
  run('pnpm', ['--filter', '@collexionis/mobile', 'run', 'prod:predeploy']);
}

logger.log('All local predeploy checks passed. Starting deploy phases...');
if (targets.services.length > 0) {
  const services = targets.services.join(',');
  logger.log(`Services deploy phase: ${services}`);
  run('node', ['scripts/prod-service.mjs', services, '--deploy-only']);
}

if (targets.web) {
  logger.log('Web deploy phase.');
  run('pnpm', ['--filter', '@collexionis/web', 'run', 'prod:deploy']);
}

if (targets.mobile) {
  logger.log('Mobile deploy phase.');
  run('pnpm', ['--filter', '@collexionis/mobile', 'run', 'prod:deploy']);
}

logger.log('All local deploy phases passed. Pushing to origin/main...');
run('node', ['scripts/git-auto-push-main.mjs']);
