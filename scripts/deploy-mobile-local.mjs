#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const logger = globalThis.console;
const args = process.argv.slice(2);
const withApk = args.includes('--with-apk') || process.env.MOBILE_DEPLOY_WITH_APK === '1';

const MOBILE_SERVICE_LIST = [
  'auth',
  'storage',
  'profile',
  'wiki',
  'governance',
  'search',
  'inventory',
  'trading',
  'social',
  'notifications',
];

const scriptDir = path.dirname(new URL(import.meta.url).pathname);
const repoRoot = path.resolve(scriptDir, '..');
const relaunchCheckScript = path.join(repoRoot, 'scripts', 'prod-relaunch-check.mjs');

function parseDotEnv(content) {
  const parsed = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const idx = line.indexOf('=');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    let value = line.slice(idx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    parsed[key] = value;
  }
  return parsed;
}

function loadEnvFromFiles() {
  const mobileDir = path.join(repoRoot, 'mobile');
  const candidates = [
    path.join(repoRoot, '.env.production'),
    path.join(mobileDir, '.env.production'),
    path.join(mobileDir, '.env'),
  ];

  for (const envPath of candidates) {
    if (!fs.existsSync(envPath)) continue;
    const source = fs.readFileSync(envPath, 'utf8');
    const entries = parseDotEnv(source);
    for (const [key, value] of Object.entries(entries)) {
      process.env[key] = value;
    }
  }
}

function run(command, argv) {
  const result = spawnSync(command, argv, {
    cwd: repoRoot,
    env: {
      ...process.env,
      CI: '1',
      EXPO_NO_TELEMETRY: '1',
      EAS_SKIP_AUTO_FINGERPRINT: process.env.EAS_SKIP_AUTO_FINGERPRINT || '1',
    },
    stdio: 'inherit',
  });

  if (result.status !== 0) process.exit(result.status ?? 1);
}

function ensureRequiredEnv() {
  const token =
    process.env.EXPO_TOKEN || process.env.EAS_ACCESS_TOKEN || process.env.EXPO_ACCESS_TOKEN || '';
  if (!token) {
    logger.error('Missing Expo/EAS token. Define EXPO_TOKEN (recommended) or EAS_ACCESS_TOKEN.');
    process.exit(1);
  }
}

function runApiPreflight() {
  logger.log('Running strict Render/API preflight for mobile OTA channels...');
  run('node', [
    relaunchCheckScript,
    '--strict',
    '--skip-web',
    `--services=${MOBILE_SERVICE_LIST.join(',')}`,
  ]);
}

loadEnvFromFiles();
ensureRequiredEnv();
runApiPreflight();

logger.log('Publishing OTA updates: production + production-clean');
run('pnpm', ['--filter', '@collexionis/mobile', 'run', 'eas:update:prod']);
run('pnpm', ['--filter', '@collexionis/mobile', 'run', 'eas:update:prod:clean']);

if (withApk) {
  logger.log('Building APKs: production-apk + production-clean-apk');
  run('pnpm', ['--filter', '@collexionis/mobile', 'run', 'eas:build:prod:apk']);
  run('pnpm', ['--filter', '@collexionis/mobile', 'run', 'eas:build:prod:clean:apk']);
}

logger.log('Mobile deploy finished.');
