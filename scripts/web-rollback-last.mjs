#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const logger = globalThis.console;
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');
const webDir = path.join(repoRoot, 'web');
const statePath = path.join(webDir, '.deploy', 'last-prod.json');

const token = process.env.VERCEL_TOKEN;
if (!token) {
  logger.error('Missing VERCEL_TOKEN in environment.');
  process.exit(1);
}

if (!fs.existsSync(statePath)) {
  logger.error(`Rollback metadata not found: ${path.relative(repoRoot, statePath)}`);
  process.exit(1);
}

const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
const rollbackTarget = state.previousProductionUrl;

if (!rollbackTarget) {
  logger.error('No previous production deployment URL available in rollback metadata.');
  process.exit(1);
}

const result = spawnSync(
  'npx',
  ['-y', 'vercel', 'rollback', rollbackTarget, '--yes', '--token', token],
  {
    cwd: webDir,
    env: {
      ...process.env,
      CI: '1',
    },
    stdio: 'inherit',
  },
);

if (result.status !== 0) {
  process.exit(result.status ?? 1);
}

logger.log(`Rollback applied to: ${rollbackTarget}`);
