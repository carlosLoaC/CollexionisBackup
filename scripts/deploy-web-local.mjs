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
const deployStateDir = path.join(webDir, '.deploy');
const deployStatePath = path.join(deployStateDir, 'last-prod.json');
const linkedProjectPath = path.join(webDir, '.vercel', 'project.json');
const COMMAND_TIMEOUT_MS = 120000;

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd ?? process.cwd(),
    env: {
      ...process.env,
      CI: '1',
    },
    stdio: options.stdio ?? 'inherit',
    encoding: options.encoding ?? 'utf8',
    input: options.input,
    timeout: options.timeout ?? COMMAND_TIMEOUT_MS,
  });

  if (result.error?.name === 'ETIMEDOUT') {
    logger.error(`Command timed out: ${command} ${args.join(' ')}`);
    process.exit(1);
  }

  if (result.status !== 0) process.exit(result.status ?? 1);
  return result;
}

function parseEnvFile(filePath) {
  const text = fs.readFileSync(filePath, 'utf8');
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => {
      const i = line.indexOf('=');
      if (i < 0) return null;
      const key = line.slice(0, i).trim();
      let value = line.slice(i + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      return [key, value];
    })
    .filter(Boolean);
}

function commandOutput(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd ?? process.cwd(),
    env: {
      ...process.env,
      CI: '1',
    },
    stdio: 'pipe',
    encoding: 'utf8',
    timeout: options.timeout ?? COMMAND_TIMEOUT_MS,
  });

  if (result.error?.name === 'ETIMEDOUT') {
    return { status: 124, output: `Command timed out: ${command} ${args.join(' ')}` };
  }

  const output = `${result.stdout || ''}\n${result.stderr || ''}`.trim();
  return { status: result.status ?? 1, output };
}

function extractFirstUrl(text) {
  const match = text.match(/https:\/\/[^\s)]+/);
  return match?.[0] ?? null;
}

function findCurrentProductionDeployment(token) {
  const { status, output } = commandOutput(
    'npx',
    ['-y', 'vercel', 'list', '--yes', '--prod', '--token', token],
    { cwd: webDir },
  );

  if (status !== 0) {
    return null;
  }

  return extractFirstUrl(output);
}

function deployProductionAndGetUrl(token, linkedProject) {
  const result = spawnSync(
    'npx',
    [
      '-y',
      'vercel',
      'deploy',
      '--prebuilt',
      '--archive=tgz',
      '--prod',
      '--yes',
      '--token',
      token,
      '--local-config',
      path.join(repoRoot, 'vercel.json'),
    ],
    {
      cwd: repoRoot,
      env: {
        ...process.env,
        CI: '1',
        VERCEL_ORG_ID: linkedProject.orgId,
        VERCEL_PROJECT_ID: linkedProject.projectId,
      },
      stdio: 'pipe',
      encoding: 'utf8',
    },
  );

  const output = `${result.stdout || ''}\n${result.stderr || ''}`;
  process.stdout.write(result.stdout || '');
  process.stderr.write(result.stderr || '');

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }

  const deploymentUrl = extractFirstUrl(output);
  if (!deploymentUrl) {
    logger.error('Could not determine deployment URL from Vercel output.');
    process.exit(1);
  }

  return deploymentUrl;
}

function buildPrebuiltOutput(token, linkedProject) {
  logger.log('Running local Vercel production build (prebuilt output)...');

  const result = spawnSync(
    'npx',
    [
      '-y',
      'vercel',
      'build',
      '--prod',
      '--yes',
      '--token',
      token,
      '--local-config',
      path.join(repoRoot, 'vercel.json'),
    ],
    {
      cwd: repoRoot,
      env: {
        ...process.env,
        CI: '1',
        VERCEL_ORG_ID: linkedProject.orgId,
        VERCEL_PROJECT_ID: linkedProject.projectId,
      },
      stdio: 'pipe',
      encoding: 'utf8',
    },
  );

  process.stdout.write(result.stdout || '');
  process.stderr.write(result.stderr || '');

  if (result.status !== 0) {
    logger.error('Local Vercel build failed. Deployment aborted before reaching Vercel servers.');
    process.exit(result.status ?? 1);
  }
}

function readLinkedProject() {
  if (!fs.existsSync(linkedProjectPath)) {
    logger.error(`Linked Vercel project file not found: ${linkedProjectPath}`);
    logger.error('Run: cd web && npx vercel link --yes --token "$VERCEL_TOKEN"');
    process.exit(1);
  }

  try {
    const raw = fs.readFileSync(linkedProjectPath, 'utf8');
    const parsed = JSON.parse(raw);
    const orgId = parsed?.orgId;
    const projectId = parsed?.projectId;

    if (!orgId || !projectId) {
      throw new Error('Missing orgId/projectId in linked Vercel project file.');
    }

    return { orgId, projectId };
  } catch (error) {
    logger.error(`Failed reading linked Vercel project config: ${error.message}`);
    process.exit(1);
  }
}

function smokeCheck(url, pathName) {
  const target = `${url.replace(/\/$/, '')}${pathName}`;
  const response = spawnSync('curl', ['-fsS', '--max-time', '20', target], {
    cwd: webDir,
    env: {
      ...process.env,
      CI: '1',
    },
    stdio: 'pipe',
    encoding: 'utf8',
  });

  if (response.status !== 0) {
    logger.error(`Smoke check failed for ${pathName} on ${url}`);
    process.stdout.write(response.stdout || '');
    process.stderr.write(response.stderr || '');
    process.exit(response.status ?? 1);
  }
}

function writeDeployState(payload) {
  fs.mkdirSync(deployStateDir, { recursive: true });
  fs.writeFileSync(deployStatePath, JSON.stringify(payload, null, 2), 'utf8');
}

if (!fs.existsSync(webDir)) {
  logger.error(`Web directory not found: ${webDir}`);
  process.exit(1);
}

const envCandidates = [
  path.join(webDir, '.env'),
  path.join(webDir, 'vercel.production.vars'),
];
const envPath = envCandidates.find((candidate) => fs.existsSync(candidate));

if (!envPath) {
  logger.error('No web env source found. Expected one of: web/.env, web/vercel.production.vars');
  process.exit(1);
}

logger.log(`Using env source: ${path.relative(repoRoot, envPath)}`);
const pairs = parseEnvFile(envPath);

const envMap = new Map(pairs);
const token = process.env.VERCEL_TOKEN || envMap.get('VERCEL_TOKEN');
const linkedProject = readLinkedProject();
if (!token) {
  logger.error('Missing VERCEL_TOKEN (set it in shell env or web/.env).');
  process.exit(1);
}

if (!process.env.VERCEL_TOKEN && envMap.get('VERCEL_TOKEN')) {
  logger.log('Using VERCEL_TOKEN from web env source.');
}

const whoami = commandOutput('npx', ['-y', 'vercel', 'whoami', '--token', token], { cwd: webDir });
if (whoami.status !== 0) {
  logger.error('Vercel authentication failed (check VERCEL_TOKEN).');
  process.stderr.write(`${whoami.output}\n`);
  process.exit(1);
}

if (pairs.length === 0) {
  logger.error('Web env source has no variables to sync.');
  process.exit(1);
}

const envPairsToSync = pairs.filter(([key]) => !['VERCEL_TOKEN', 'EXPO_TOKEN', 'EAS_TOKEN'].includes(key));

if (envPairsToSync.length === 0) {
  logger.error('No deployable web env vars to sync (only CLI auth tokens found).');
  process.exit(1);
}

const previousProductionUrl = findCurrentProductionDeployment(token);

if (previousProductionUrl) {
  logger.log(`Current production deployment: ${previousProductionUrl}`);
}

for (const [key, value] of envPairsToSync) {
  const rm = spawnSync('npx', ['-y', 'vercel', 'env', 'rm', key, 'production', '--yes', '--cwd', webDir, '--token', token], {
    cwd: webDir,
    env: {
      ...process.env,
      CI: '1',
    },
    stdio: 'pipe',
    encoding: 'utf8',
  });

  const rmOut = `${rm.stdout || ''}\n${rm.stderr || ''}`;
  if (rm.status !== 0 && !/not found/i.test(rmOut)) {
    process.stdout.write(rm.stdout || '');
    process.stderr.write(rm.stderr || '');
    logger.error(`Failed removing existing ${key}`);
    process.exit(rm.status ?? 1);
  }

  const add = spawnSync(
    'npx',
    ['-y', 'vercel', 'env', 'add', key, 'production', '--cwd', webDir, '--token', token],
    {
      cwd: webDir,
      env: {
        ...process.env,
        CI: '1',
      },
      // Use pipes so we can feed prompts (value + "add another? no") without manual interaction.
      stdio: 'pipe',
      encoding: 'utf8',
      // Only send the env value. In CI mode the CLI does not require a second
      // confirmation prompt and extra input can be persisted into the value.
      input: `${value}\n`,
      timeout: COMMAND_TIMEOUT_MS,
    },
  );

  if (add.error?.name === 'ETIMEDOUT') {
    logger.error(`Timeout while adding env var '${key}' to Vercel production.`);
    process.exit(1);
  }

  if (add.status !== 0) {
    process.stdout.write(add.stdout || '');
    process.stderr.write(add.stderr || '');
    logger.error(`Failed adding env var '${key}' to Vercel production.`);
    process.exit(add.status ?? 1);
  }
}

logger.log(`Synced ${envPairsToSync.length} env vars to Vercel production.`);

run('npx', ['-y', 'vercel', 'pull', '--yes', '--environment=production', '--cwd', webDir, '--token', token], {
  cwd: webDir,
});

buildPrebuiltOutput(token, linkedProject);

const newDeploymentUrl = deployProductionAndGetUrl(token, linkedProject);
logger.log(`New production deployment: ${newDeploymentUrl}`);

smokeCheck(newDeploymentUrl, '/robots.txt');
smokeCheck(newDeploymentUrl, '/sitemap.xml');
logger.log('Smoke checks passed: /robots.txt and /sitemap.xml');

writeDeployState({
  at: new Date().toISOString(),
  previousProductionUrl,
  newDeploymentUrl,
  envSource: path.relative(repoRoot, envPath),
});

logger.log(`Rollback metadata saved: ${path.relative(repoRoot, deployStatePath)}`);
logger.log('If rollback is needed, run: pnpm --filter @collexionis/web run prod:rollback:last');
