#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import process from 'node:process';

const logger = globalThis.console;

const SERVICE_FILTER = {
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

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: process.cwd(),
    env: process.env,
    stdio: 'inherit',
  });

  if (result.status !== 0) process.exit(result.status ?? 1);
}

function normalizeTarget(value) {
  if (!value) return 'all';
  return value.replace(/^:/, '').trim().toLowerCase();
}

const target = normalizeTarget(process.argv[2]);

if (target === 'all') {
  logger.log('Building services + web + mobile');
  run('pnpm', ['-r', '--filter', './services/**', '--if-present', 'run', 'build']);
  run('pnpm', ['--filter', '@collexionis/web', 'run', 'build']);
  run('pnpm', ['--filter', '@collexionis/mobile', 'run', 'build']);
  process.exit(0);
}

if (target === 'services') {
  run('pnpm', ['-r', '--filter', './services/**', '--if-present', 'run', 'build']);
  process.exit(0);
}

if (target === 'web') {
  run('pnpm', ['--filter', '@collexionis/web', 'run', 'build']);
  process.exit(0);
}

if (target === 'mobile') {
  run('pnpm', ['--filter', '@collexionis/mobile', 'run', 'build']);
  process.exit(0);
}

if (SERVICE_FILTER[target]) {
  run('pnpm', ['--filter', SERVICE_FILTER[target], 'run', 'build']);
  process.exit(0);
}

logger.error('Unknown target for build. Use: services | web | mobile | <service>');
process.exit(1);
