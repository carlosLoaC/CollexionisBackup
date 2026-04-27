import { spawnSync } from 'node:child_process';
import process from 'node:process';
import { getChangedScope } from './git-changes.mjs';

const logger = globalThis.console;
const changed = getChangedScope();
const services = changed.directServices;

if (services.length === 0) {
  logger.log('No direct service changes detected.');
  process.exit(0);
}

logger.log(`Detected services: ${services.join(', ')}`);

const run = spawnSync('node', ['scripts/prod-service.mjs', services.join(',')], {
  stdio: 'inherit',
  cwd: process.cwd(),
  env: process.env,
});

process.exit(run.status ?? 1);
