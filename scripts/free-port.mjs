#!/usr/bin/env node
/**
 * Free a TCP port before starting a dev server. Idempotent: silent no-op
 * when the port is already free. Used by web/mobile/services so EADDRINUSE
 * never blocks `pnpm dev` again.
 *
 * Usage:
 *   node scripts/free-port.mjs <port> [<port> ...]
 *   PORT=4000 node scripts/free-port.mjs
 */
import { execSync } from 'node:child_process';

const args = process.argv.slice(2).filter(Boolean);
const envPort = process.env.PORT;
const ports = (args.length ? args : envPort ? [envPort] : [])
  .map((raw) => Number.parseInt(String(raw), 10))
  .filter((n) => Number.isInteger(n) && n > 0 && n < 65536);

if (ports.length === 0) {
  process.exit(0);
}

const tryRun = (cmd) => {
  try {
    return execSync(cmd, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return '';
  }
};

const isWin = process.platform === 'win32';

for (const port of ports) {
  let killedAny = false;

  if (isWin) {
    const out = tryRun(`netstat -ano -p tcp | findstr :${port}`);
    const pids = new Set();
    for (const line of out.split(/\r?\n/)) {
      const m = line.match(/LISTENING\s+(\d+)/i);
      if (m) pids.add(m[1]);
    }
    for (const pid of pids) {
      tryRun(`taskkill /PID ${pid} /F`);
      killedAny = true;
    }
  } else {
    const lsofOut = tryRun(`lsof -t -iTCP:${port} -sTCP:LISTEN`);
    const pids = lsofOut
      .split(/\s+/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (pids.length > 0) {
      tryRun(`kill -9 ${pids.join(' ')}`);
      killedAny = true;
    } else {
      const fuserOut = tryRun(`fuser -k ${port}/tcp`);
      if (fuserOut) killedAny = true;
    }
  }

  if (killedAny) {
    console.log(`[free-port] released :${port}`);
  }
}
