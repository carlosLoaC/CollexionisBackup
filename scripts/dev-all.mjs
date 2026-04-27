import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SERVICES_DIR = path.join(ROOT, 'services');
const TARGET_SERVICES = [
  'auth',
  'storage',
  'email',
  'profile',
  'wiki',
  'governance',
  'search',
  'inventory',
  'trading',
  'social',
  'notifications',
  'content',
  'automatics',
];

const readyPatterns = [
  /\bReady in\b/i,
  /Waiting on http:\/\/localhost:8000/i,
  /Starting Metro Bundler/i,
  /Nest application successfully started/i,
  /✅ .* service running on/i,
];

const errorPatterns = [
  /EADDRINUSE/i,
  /ELIFECYCLE/i,
  /Command failed/i,
  /Failed/i,
];

const parseEnvPort = (envPath, fallback) => {
  if (!fs.existsSync(envPath)) return fallback;
  const content = fs.readFileSync(envPath, 'utf8');
  const match = content.match(/^PORT=(\d+)/m);
  if (match) return Number(match[1]);
  return fallback;
};

const readPackageInfo = (dir) => {
  const pkgPath = path.join(dir, 'package.json');
  if (!fs.existsSync(pkgPath)) return null;
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  if (!pkg.scripts || !pkg.scripts.dev) return null;
  return { name: pkg.name || path.basename(dir), dir };
};

const listServicePackages = () => {
  if (!fs.existsSync(SERVICES_DIR)) return [];
  const missing = [];
  const pkgs = TARGET_SERVICES.map((entry) => {
    const pkg = readPackageInfo(path.join(SERVICES_DIR, entry));
    if (!pkg) missing.push(entry);
    return pkg;
  }).filter(Boolean);

  if (missing.length > 0) {
    console.error(`Missing or invalid service package(s): ${missing.join(', ')}`);
    process.exit(1);
  }

  return pkgs;
};

const allPackages = listServicePackages();

if (allPackages.length === 0) {
  console.error('No dev packages found.');
  process.exit(1);
}

const packagePorts = new Map();
for (const pkg of allPackages) {
  const envPath = path.join(pkg.dir, '.env.dev');
  const fallback = 3000;
  const port = parseEnvPort(envPath, fallback);
  packagePorts.set(pkg.dir, port);
}

const uniquePorts = Array.from(new Set(packagePorts.values()));
console.log('Limpiando puertos...');
for (const port of uniquePorts) {
  const killScript = `if command -v lsof >/dev/null 2>&1; then pids=$(lsof -t -iTCP:${port} -sTCP:LISTEN 2>/dev/null || true); [ -n \"$pids\" ] && kill -9 $pids 2>/dev/null || true; elif command -v fuser >/dev/null 2>&1; then fuser -k ${port}/tcp 2>/dev/null || true; fi`;
  spawnSync('bash', ['-lc', killScript], { stdio: 'inherit' });
}

const states = new Map();
for (const pkg of allPackages) {
  states.set(pkg.dir, { name: pkg.name, port: packagePorts.get(pkg.dir), ready: false, error: null });
}

let startupPhase = true;

const writeLine = (prefix, line) => {
  process.stdout.write(`[${prefix}] ${line}`);
};

const checkReady = (line) => readyPatterns.some((pattern) => pattern.test(line));
const checkError = (line) => errorPatterns.some((pattern) => pattern.test(line));

const printStatus = (state) => {
  const status = state.error
    ? `ERROR (${state.error})`
    : state.ready
      ? 'OK'
      : 'STARTING';
  console.log(`${state.name} | ${state.port} | ${status}`);
};

console.log('Lanzando servicios...');

const processes = allPackages.map((pkg) => {
  const state = states.get(pkg.dir);
  printStatus(state);

  const child = spawn('pnpm', ['dev'], {
    cwd: pkg.dir,
    env: process.env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const onData = (chunk) => {
    const text = chunk.toString();
    const lines = text.split(/\r?\n/).filter(Boolean).map((l) => `${l}\n`);

    for (const line of lines) {
      const isError = checkError(line);
      const isReady = checkReady(line);

      if (isError && !state.error) {
        state.error = line.trim();
      }
      if (isReady && !state.ready) {
        state.ready = true;
      }

      if (startupPhase) {
        if (isReady || isError) {
          writeLine(`${state.name}:${state.port}`, line);
        }
      } else {
        writeLine(`${state.name}:${state.port}`, line);
      }
    }

    if (startupPhase) {
      const allReady = Array.from(states.values()).every((s) => s.ready || s.error);
      if (allReady) {
        startupPhase = false;
        console.log('\nResumen de arranque:');
        Array.from(states.values()).forEach(printStatus);
        console.log('\nModo watch activo. Mostrando logs completos.');
      }
    }
  };

  child.stdout.on('data', onData);
  child.stderr.on('data', onData);

  child.on('exit', (code, signal) => {
    if (state.error || state.ready) {
      return;
    }
    state.error = `exit ${code ?? 'null'} signal ${signal ?? 'none'}`;
    if (startupPhase) {
      writeLine(`${state.name}:${state.port}`, `Proceso finalizado (${state.error})\n`);
    } else {
      writeLine(`${state.name}:${state.port}`, `Proceso finalizado (${state.error})\n`);
    }
  });

  return child;
});

const shutdown = () => {
  console.log('\nDeteniendo procesos...');
  for (const child of processes) {
    child.kill('SIGTERM');
  }
  setTimeout(() => process.exit(0), 1000);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
