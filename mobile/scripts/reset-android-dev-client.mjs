#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

function log(message) {
  process.stdout.write(`${message}\n`);
}

function run(command, args, { cwd = root, allowFail = false } = {}) {
  const result = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    env: process.env,
  });

  if (result.status !== 0 && !allowFail) {
    throw new Error(`Command failed: ${command} ${args.join(' ')}`);
  }
}

function clearPath(relativePath) {
  const target = path.resolve(root, relativePath);
  if (!fs.existsSync(target)) return;
  fs.rmSync(target, { recursive: true, force: true });
  log(`[android:reset] removed ${relativePath}`);
}

function hasAdb() {
  const adb = resolveAdbCommand();
  if (!adb) return false;
  const probe = spawnSync(adb, ['version'], {
    cwd: root,
    stdio: 'ignore',
    env: process.env,
  });
  return probe.status === 0;
}

function resolveAdbCommand() {
  const home = process.env.HOME || '';
  const sdkCandidates = [
    process.env.ANDROID_SDK_ROOT || '',
    process.env.ANDROID_HOME || '',
    home ? path.join(home, 'Android', 'Sdk') : '',
    '/opt/android-sdk',
    '/usr/lib/android-sdk',
  ].filter(Boolean);

  for (const sdkRoot of sdkCandidates) {
    const adbPath = path.join(sdkRoot, 'platform-tools', 'adb');
    if (fs.existsSync(adbPath)) {
      return adbPath;
    }
  }

  // Fall back to PATH for environments where adb is globally available.
  return 'adb';
}

function uninstallPackages() {
  const adb = resolveAdbCommand();
  if (!hasAdb()) {
    log('[android:reset] adb not found; skipping device uninstall step.');
    return;
  }

  log('[android:reset] uninstalling Android packages (if installed)...');
  const packages = ['com.collexionis.app.dev', 'com.collexionis.app'];
  for (const pkg of packages) {
    run(adb, ['uninstall', pkg], { allowFail: true });
  }
}

function main() {
  log('[android:reset] starting Android dev client reset...');
  uninstallPackages();

  clearPath('.expo');
  clearPath('android/.gradle');
  clearPath('android/build');
  clearPath('android/app/build');

  log('[android:reset] reset completed.');
  log('[android:reset] next steps:');
  log('  1) pnpm --filter @collexionis/mobile dev:lan');
  log('  2) pnpm --filter @collexionis/mobile android:dev');
}

try {
  main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`[android:reset] failed: ${message}\n`);
  process.exit(1);
}
