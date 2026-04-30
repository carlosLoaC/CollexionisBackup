#!/usr/bin/env node
/**
 * Generalized native-module autolink verifier for Android.
 *
 * Reason: every regression in the dev client (silent fall-back to AsyncStorage,
 * "View config getter callback ... undefined", crash on splash) traces to the
 * APK installed on the device missing native modules added later in the JS deps.
 * This guard fails fast at build time when a required native module is not
 * properly autolinked, forcing a rebuild instead of shipping a broken binary.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = process.cwd();

// Modules that MUST be autolinked on Android. Adding a module here makes it
// part of the contract enforced before every Android build.
const REQUIRED_MODULES = [
  '@react-native-community/netinfo',
  'expo-linear-gradient',
  'expo-secure-store',
  'expo-blur',
  'expo-image',
  'expo-haptics',
  'expo-local-authentication',
  'expo-notifications',
  'expo-location',
];

function fail(message) {
  console.error(`\n[guard:android:native] FAIL: ${message}`);
  console.error(
    '[guard:android:native] Fix: rebuild the dev client with `pnpm --filter @collexionis/mobile android:dev`.',
  );
  process.exit(1);
}

function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, env: process.env, encoding: 'utf8' });
  if (result.status !== 0) {
    const details = (result.stderr || result.stdout || '').trim();
    fail(`Cannot inspect autolinking config (exit=${result.status}). ${details || 'No output.'}`);
  }
  return (result.stdout || '').trim();
}

function main() {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };

  for (const mod of REQUIRED_MODULES) {
    if (!deps[mod]) {
      fail(`Required native module "${mod}" missing from package.json dependencies.`);
    }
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

  const linkedRN = Object.keys(config?.dependencies || {});

  // Expo modules show up under `extraConfig.expoModules` (varies by SDK).
  const expoOutput = run('pnpm', [
    'exec',
    'expo-modules-autolinking',
    'resolve',
    '--platform',
    'android',
    '--json',
  ]);
  let expoResolved;
  try {
    expoResolved = JSON.parse(expoOutput);
  } catch {
    fail('Expo autolinking resolve did not return valid JSON.');
  }
  const linkedExpo = (expoResolved?.modules || []).map((m) => m.packageName || m.name);

  const allLinked = new Set([...linkedRN, ...linkedExpo]);

  const missing = REQUIRED_MODULES.filter((m) => !allLinked.has(m));
  if (missing.length > 0) {
    fail(
      `The following required native modules are NOT autolinked for Android: ${missing.join(', ')}.`,
    );
  }

  console.log('[guard:android:native] PASS');
  console.log(
    `[guard:android:native] Verified ${REQUIRED_MODULES.length} required native modules autolinked.`,
  );
}

main();
