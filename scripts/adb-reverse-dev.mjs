#!/usr/bin/env node
/* eslint-env node */

/**
 * adb reverse helper for Collexionis dev microservices.
 *
 * `adb reverse` is a transient tunnel held by the adb daemon: it is
 * lost on USB disconnect, device reboot, adbd restart, or dev-client
 * reinstall. Metro's own reverse (port 8000 / 8081) is re-established
 * by Expo, but every microservice port the mobile app needs (auth,
 * social, billing…) is NOT — hence the recurring "No se pudo conectar
 * al servidor".
 *
 * This script has two modes:
 *
 *   - one-shot (default): apply reverse once for every attached
 *     device and exit. Used manually when troubleshooting.
 *
 *   - watch (`--watch`): long-running daemon that polls `adb devices`
 *     every 2 seconds and re-applies the reverse set whenever a new
 *     device appears or the tunnel list is cleared. Exits when killed.
 *     This is what `pnpm dev` launches in the background so the dev
 *     loop "just works" across USB reconnects.
 *
 * Usage:
 *   node scripts/adb-reverse-dev.mjs
 *   node scripts/adb-reverse-dev.mjs --watch
 *   ADB_BIN=/path/to/adb node scripts/adb-reverse-dev.mjs --watch
 */

import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const process = globalThis.process;
const console = globalThis.console;

// Microservice ports MUST mirror mobile/contexts/AuthContext.tsx devUrls.
// Metro dev server is added so "adb reverse tcp:8000 tcp:8000" is also
// covered in one shot.
const PORTS = [
  8000, // Metro (custom port used by this workspace)
  8081, // Metro (default)
  3000, // auth
  3001, // storage
  3002, // email
  3003, // profile
  3004, // wiki
  3005, // governance
  3006, // search
  3007, // inventory
  3008, // trading
  3009, // social
  3010, // notifications
  3011, // content
  3012, // automatics
  3013, // billing
  3014, // ads
];

const WATCH_INTERVAL_MS = 2_000;

function resolveAdb() {
  if (process.env.ADB_BIN && existsSync(process.env.ADB_BIN)) {
    return process.env.ADB_BIN;
  }
  const fromPath = spawnSync('command', ['-v', 'adb'], { shell: true }).stdout
    ?.toString()
    .trim();
  if (fromPath && existsSync(fromPath)) return fromPath;

  const candidates = [
    path.join(homedir(), 'Android', 'Sdk', 'platform-tools', 'adb'),
    '/usr/lib/android-sdk/platform-tools/adb',
    '/opt/android-sdk/platform-tools/adb',
    path.join(homedir(), 'Library', 'Android', 'sdk', 'platform-tools', 'adb'),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function listDevices(adb) {
  try {
    const out = execFileSync(adb, ['devices'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return out
      .split('\n')
      .slice(1)
      .map((line) => line.trim())
      .filter((line) => /\s+device$/.test(line))
      .map((line) => line.split(/\s+/)[0]);
  } catch {
    return [];
  }
}

function listReverses(adb, deviceId) {
  try {
    const out = execFileSync(adb, ['-s', deviceId, 'reverse', '--list'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    // Each row is "serial tcp:<port> tcp:<port>"; extract the second token.
    const forwarded = new Set();
    for (const line of out.split('\n')) {
      const match = line.match(/tcp:(\d+)\s+tcp:(\d+)/);
      if (match && match[1] === match[2]) forwarded.add(Number(match[1]));
    }
    return forwarded;
  } catch {
    return new Set();
  }
}

function applyReverse(adb, deviceId, port) {
  const result = spawnSync(
    adb,
    ['-s', deviceId, 'reverse', `tcp:${port}`, `tcp:${port}`],
    { encoding: 'utf8' },
  );
  return result.status === 0;
}

function ensureDeviceReverses(adb, deviceId) {
  const alreadyForwarded = listReverses(adb, deviceId);
  let applied = 0;
  for (const port of PORTS) {
    if (alreadyForwarded.has(port)) continue;
    if (applyReverse(adb, deviceId, port)) applied++;
  }
  return applied;
}

function oneShot(adb) {
  const devices = listDevices(adb);
  if (devices.length === 0) {
    console.warn(
      '[adb-reverse-dev] No Android devices attached. Plug a device, accept the USB-debug prompt, then rerun.',
    );
    return 0;
  }
  let total = 0;
  for (const deviceId of devices) {
    const applied = ensureDeviceReverses(adb, deviceId);
    total += applied;
    console.log(
      `[adb-reverse-dev] ${deviceId} applied=${applied} (total ports=${PORTS.length})`,
    );
  }
  return total;
}

function watch(adb) {
  console.log(
    `[adb-reverse-dev] watch mode — polling every ${WATCH_INTERVAL_MS}ms (ports: ${PORTS.join(', ')})`,
  );
  const knownDevices = new Map(); // serial -> true

  const tick = () => {
    const devices = new Set(listDevices(adb));

    // Drop devices that went away so they re-run ensure on reconnect.
    for (const serial of knownDevices.keys()) {
      if (!devices.has(serial)) {
        knownDevices.delete(serial);
        console.log(`[adb-reverse-dev] ${serial} disconnected`);
      }
    }

    for (const serial of devices) {
      const wasKnown = knownDevices.has(serial);
      const applied = ensureDeviceReverses(adb, serial);
      if (!wasKnown || applied > 0) {
        console.log(
          `[adb-reverse-dev] ${serial} ${wasKnown ? 'reapplied' : 'connected'} applied=${applied}`,
        );
      }
      knownDevices.set(serial, true);
    }
  };

  tick();
  const timer = setInterval(tick, WATCH_INTERVAL_MS);

  const shutdown = () => {
    clearInterval(timer);
    console.log('[adb-reverse-dev] watch stopped');
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

function main() {
  const adb = resolveAdb();
  if (!adb) {
    console.error(
      '[adb-reverse-dev] adb binary not found. Set ADB_BIN env var or install Android platform-tools.',
    );
    process.exitCode = 1;
    return;
  }

  if (process.argv.includes('--watch')) {
    watch(adb);
    return;
  }
  oneShot(adb);
}

main();
