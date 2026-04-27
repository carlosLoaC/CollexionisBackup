#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import process from 'node:process';

const logger = globalThis.console;

const ALL_SERVICES = [
  'ads',
  'auth',
  'automatics',
  'billing',
  'email',
  'governance',
  'inventory',
  'notifications',
  'profile',
  'search',
  'social',
  'storage',
  'trading',
  'wiki',
];

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: process.cwd(),
    env: process.env,
    stdio: 'inherit',
  });

  if (result.status !== 0) process.exit(result.status ?? 1);
}

function normalizeTarget(value) {
  if (!value) return '';
  return value.replace(/^:/, '').trim().toLowerCase();
}

const target = normalizeTarget(process.argv[2]);
if (!target) {
  logger.error('Usage: pnpm prod:force -- <web|mobile|services|all|serviceName>');
  process.exit(1);
}

if (target === 'web') {
  run('pnpm', ['--filter', '@collexionis/web', 'run', 'prod:run']);
  process.exit(0);
}

if (target === 'mobile') {
  run('pnpm', ['--filter', '@collexionis/mobile', 'run', 'prod:run']);
  process.exit(0);
}

if (target === 'services') {
  run('node', ['scripts/prod-service.mjs', ALL_SERVICES.join(',')]);
  process.exit(0);
}

if (target === 'all') {
  run('node', ['scripts/prod-service.mjs', ALL_SERVICES.join(',')]);
  run('pnpm', ['--filter', '@collexionis/web', 'run', 'prod:run']);
  run('pnpm', ['--filter', '@collexionis/mobile', 'run', 'prod:run']);
  process.exit(0);
}

if (ALL_SERVICES.includes(target)) {
  run('node', ['scripts/prod-service.mjs', target]);
  process.exit(0);
}

logger.error('Unknown target for prod:force. Use: web | mobile | services | all | <service>');
process.exit(1);
