#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = process.cwd();

function fail(message) {
  console.error(`\n[guard:android:netinfo] FAIL: ${message}`);
  process.exit(1);
}

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: root,
    env: process.env,
    encoding: 'utf8',
  });

  if (result.status !== 0) {
    const details = (result.stderr || result.stdout || '').trim();
    fail(
      `Cannot inspect autolinking config (exit=${result.status}). ${details || 'No output from command.'}`,
    );
  }

  return (result.stdout || '').trim();
}

function main() {
  const packageJsonPath = join(root, 'package.json');
  let packageJson;
  try {
    packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8'));
  } catch (error) {
    fail(`Cannot read package.json: ${error instanceof Error ? error.message : String(error)}`);
  }

  const netinfoVersion = packageJson?.dependencies?.['@react-native-community/netinfo'];
  if (!netinfoVersion) {
    fail('Dependency @react-native-community/netinfo is missing in mobile/package.json');
  }

  const output = run('pnpm', [
    'exec',
    'expo-modules-autolinking',
    'react-native-config',
    '--platform',
    'android',
    '--json',
  ]);

  let config;
  try {
    config = JSON.parse(output);
  } catch {
    fail('Autolinking command did not return valid JSON.');
  }

  const dep = config?.dependencies?.['@react-native-community/netinfo'];
  const android = dep?.platforms?.android;

  if (!dep || !android) {
    fail(
      'NetInfo is not present in Android autolinking config. Reinstall deps and rebuild dev client.',
    );
  }

  const importPath = String(android.packageImportPath || '');
  const instanceExpr = String(android.packageInstance || '');

  if (!importPath.includes('NetInfoPackage') || !instanceExpr.includes('NetInfoPackage')) {
    fail(
      'NetInfo is detected but package wiring is incomplete (missing NetInfoPackage import/instance).',
    );
  }

  console.log('[guard:android:netinfo] PASS');
  console.log(
    `[guard:android:netinfo] @react-native-community/netinfo=${netinfoVersion} linked in Android config.`,
  );
  console.log(
    '[guard:android:netinfo] If runtime still shows RNCNetInfo null, rebuild and reinstall dev client (native binary stale).',
  );
}

main();
