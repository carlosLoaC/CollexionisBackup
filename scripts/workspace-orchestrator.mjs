import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

const mode = process.argv[2];
if (!mode || !['dev', 'build'].includes(mode)) {
  console.error('Usage: node scripts/workspace-orchestrator.mjs <dev|build>');
  process.exit(1);
}

const readJson = (filePath) => JSON.parse(fs.readFileSync(filePath, 'utf8'));

const hasScript = (dir, scriptName) => {
  const pkgPath = path.join(dir, 'package.json');
  if (!fs.existsSync(pkgPath)) return false;
  const pkg = readJson(pkgPath);
  return Boolean(pkg.scripts && pkg.scripts[scriptName]);
};

const readPort = (serviceDir) => {
  const envPath = path.join(serviceDir, '.env.dev');
  if (!fs.existsSync(envPath)) return Number.MAX_SAFE_INTEGER;

  const content = fs.readFileSync(envPath, 'utf8');
  const match = content.match(/^PORT=(\d+)/m);
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
};

const listServiceDirsByPort = () => {
  const servicesRoot = path.join(ROOT, 'services');
  if (!fs.existsSync(servicesRoot)) return [];

  return fs
    .readdirSync(servicesRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const abs = path.join(servicesRoot, entry.name);
      return { name: entry.name, dir: abs, port: readPort(abs) };
    })
    .sort((a, b) => {
      if (a.port !== b.port) return a.port - b.port;
      return a.name.localeCompare(b.name);
    });
};

const workspaceTargets = () => {
  const fixed = [
    { name: 'lib', dir: path.join(ROOT, 'lib') },
    { name: 'mobile', dir: path.join(ROOT, 'mobile') },
    { name: 'web', dir: path.join(ROOT, 'web') },
  ];

  const services = listServiceDirsByPort().map((s) => ({
    name: `services/${s.name}`,
    dir: s.dir,
    port: s.port,
  }));

  return [...fixed, ...services];
};

const run = (cwd, command, args, prefix) =>
  new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, stdio: 'inherit', env: process.env });

    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(`${prefix} failed with exit code ${code ?? 'null'}`));
    });
  });

const prefixLines = (chunk, prefix) =>
  chunk
    .toString()
    .split(/\r?\n/)
    .filter((line) => line.length > 0)
    .forEach((line) => {
      process.stdout.write(`[${prefix}] ${line}\n`);
    });

const spawnDev = (cwd, prefix) => {
  const child = spawn('pnpm', ['dev'], {
    cwd,
    env: process.env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  child.stdout.on('data', (chunk) => prefixLines(chunk, prefix));
  child.stderr.on('data', (chunk) => prefixLines(chunk, prefix));

  child.on('close', (code) => {
    process.stdout.write(`[${prefix}] exited with code ${code ?? 'null'}\n`);
  });

  child.on('error', (err) => {
    process.stdout.write(`[${prefix}] failed to start: ${err.message}\n`);
  });

  return child;
};

const buildAll = async () => {
  const targets = workspaceTargets();

  for (const target of targets) {
    if (!hasScript(target.dir, 'build')) {
      console.log(`[build] skip ${target.name} (no build script)`);
      continue;
    }

    console.log(`[build] ${target.name}`);
    await run(target.dir, 'pnpm', ['build'], target.name);
  }
};

const devAll = async () => {
  const targets = workspaceTargets();

  if (!hasScript(path.join(ROOT, 'lib'), 'build')) {
    throw new Error('lib/build script not found');
  }

  console.log('[dev] building lib first');
  await run(path.join(ROOT, 'lib'), 'pnpm', ['build'], 'lib');

  const children = [];

  for (const target of targets.slice(1)) {
    if (!hasScript(target.dir, 'dev')) {
      console.log(`[dev] skip ${target.name} (no dev script)`);
      continue;
    }

    console.log(`[dev] start ${target.name}${target.port ? `:${target.port}` : ''}`);
    children.push(spawnDev(target.dir, target.name));
    await new Promise((resolve) => setTimeout(resolve, 350));
  }

  if (children.length === 0) {
    console.log('[dev] no runnable dev targets');
    return;
  }

  const shutdown = () => {
    console.log('\n[dev] stopping children...');
    for (const child of children) {
      if (!child.killed) child.kill('SIGTERM');
    }
    setTimeout(() => process.exit(0), 500);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  await new Promise(() => {});
};

(async () => {
  try {
    if (mode === 'build') {
      await buildAll();
    } else {
      await devAll();
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
})();
