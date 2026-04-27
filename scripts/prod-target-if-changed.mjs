import { spawnSync } from 'node:child_process';
import { getChangedScope } from './git-changes.mjs';

const logger = globalThis.console;

const run = (command, args) => {
  const result = spawnSync(command, args, {
    cwd: process.cwd(),
    env: process.env,
    stdio: 'inherit',
  });

  if (result.status !== 0) process.exit(result.status ?? 1);
};

const [target, service] = process.argv.slice(2);

if (!target) {
  logger.error('Usage: node scripts/prod-target-if-changed.mjs <web|mobile|service> [serviceName]');
  process.exit(1);
}

const changed = getChangedScope();

if (target === 'web') {
  if (!changed.web) {
    logger.log('No changes detected for web. Skipping production.');
    process.exit(0);
  }

  logger.log('Changes detected for web. Running production flow...');
  run('bash', ['-lc', 'set -e; pnpm run prod:predeploy; pnpm run prod:deploy']);
  run('node', ['../scripts/git-auto-push-main.mjs']);
  process.exit(0);
}

if (target === 'mobile') {
  if (!changed.mobile) {
    logger.log('No changes detected for mobile. Skipping production.');
    process.exit(0);
  }

  logger.log('Changes detected for mobile. Running production flow...');
  run('bash', ['-lc', 'set -e; pnpm run prod:predeploy; pnpm run prod:deploy']);
  run('node', ['../scripts/git-auto-push-main.mjs']);
  process.exit(0);
}

if (target === 'service') {
  if (!service) {
    logger.error('Usage for service: node scripts/prod-target-if-changed.mjs service <serviceName>');
    process.exit(1);
  }

  if (!changed.directServices.includes(service)) {
    logger.log(`No changes detected for service '${service}'. Skipping production.`);
    process.exit(0);
  }

  logger.log(`Changes detected for service '${service}'. Running production flow...`);
  run('node', ['scripts/prod-service.mjs', service]);
  process.exit(0);
}

logger.error(`Unknown target: ${target}`);
process.exit(1);
