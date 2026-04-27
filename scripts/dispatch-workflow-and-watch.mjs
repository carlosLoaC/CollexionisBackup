#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import process from 'node:process';

const argv = process.argv.slice(2);

function readArg(name, fallback = '') {
  const index = argv.findIndex((value) => value === name);
  if (index === -1) return fallback;
  return argv[index + 1] ?? fallback;
}

function readArgs(name) {
  const values = [];
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === name && typeof argv[i + 1] === 'string') {
      values.push(argv[i + 1]);
      i += 1;
    }
  }
  return values;
}

function runGh(args, options = {}) {
  return spawnSync('gh', args, {
    cwd: process.cwd(),
    env: process.env,
    stdio: options.stdio ?? 'pipe',
    encoding: options.encoding ?? 'utf8',
  });
}

function runGit(args) {
  return spawnSync('git', args, {
    cwd: process.cwd(),
    env: process.env,
    stdio: 'pipe',
    encoding: 'utf8',
  });
}

function printIo(result) {
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
}

function parseRunId(workflowFile, repo, branch, event) {
  const list = runGh([
    'run',
    'list',
    '-R',
    repo,
    '--workflow',
    workflowFile,
    '--branch',
    branch,
    '--event',
    event,
    '--limit',
    '1',
    '--json',
    'databaseId,status,conclusion',
  ]);

  if (list.status !== 0) {
    printIo(list);
    process.exit(list.status ?? 1);
  }

  let payload = [];
  try {
    payload = JSON.parse(list.stdout || '[]');
  } catch {
    process.stderr.write('No se pudo parsear el resultado de gh run list.\n');
    process.exit(1);
  }

  if (!Array.isArray(payload) || payload.length === 0 || !payload[0]?.databaseId) {
    process.stderr.write('No se encontró un run recién disparado para observar.\n');
    process.exit(1);
  }

  return String(payload[0].databaseId);
}

function parseRunIdFromDispatchOutput(text) {
  if (!text) return null;
  const match = text.match(/actions\/runs\/(\d+)/i);
  return match?.[1] || null;
}

function ensureProductionSourceReady(repo, branch) {
  const bypass = process.env.PROD_SKIP_GIT_SYNC_CHECK === '1';
  if (bypass) return;

  const dirty = runGit(['status', '--porcelain']);
  if (dirty.status !== 0) {
    printIo(dirty);
    process.exit(dirty.status ?? 1);
  }

  if ((dirty.stdout || '').trim().length > 0) {
    process.stderr.write(
      'Deploy bloqueado: hay cambios locales sin commit/push.\nHaz commit + push a origin/main antes de ejecutar pnpm prod.\n',
    );
    process.exit(1);
  }

  const head = runGit(['rev-parse', 'HEAD']);
  const remote = runGit(['rev-parse', `origin/${branch}`]);

  if (head.status !== 0 || remote.status !== 0) {
    printIo(head);
    printIo(remote);
    process.stderr.write(`No se pudo verificar sincronización con origin/${branch}.\n`);
    process.exit(1);
  }

  const localSha = (head.stdout || '').trim();
  const remoteSha = (remote.stdout || '').trim();

  if (!localSha || !remoteSha || localSha !== remoteSha) {
    process.stderr.write(
      `Deploy bloqueado: HEAD local (${localSha || 'unknown'}) no coincide con origin/${branch} (${remoteSha || 'unknown'}).\nHaz push y reintenta para desplegar exactamente lo que está en remoto.\n`,
    );
    process.exit(1);
  }

}

const workflow = readArg('--workflow');
const repo = readArg('--repo', 'Collexionis/CollexionisAPP');
const branch = readArg('--branch', 'main');
const event = readArg('--event', 'workflow_dispatch');
const rawFields = readArg('--fields', '');
const repeatedFields = readArgs('--field');

if (!workflow) {
  process.stderr.write('Usage: node scripts/dispatch-workflow-and-watch.mjs --workflow <file> [--repo owner/repo] [--branch main] [--event workflow_dispatch] [--fields key=value,key2=value2]\n');
  process.exit(1);
}

const fieldArgsFromList = rawFields
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean)
  .flatMap((entry) => ['-f', entry]);

const fieldArgsFromRepeated = repeatedFields.flatMap((entry) => ['-f', entry]);
const fieldArgs = [...fieldArgsFromList, ...fieldArgsFromRepeated];

ensureProductionSourceReady(repo, branch);

const dispatch = runGh([
  'workflow',
  'run',
  workflow,
  '-R',
  repo,
  '-r',
  branch,
  ...fieldArgs,
], { stdio: 'pipe' });

printIo(dispatch);

if (dispatch.status !== 0) {
  process.exit(dispatch.status ?? 1);
}

const runId =
  parseRunIdFromDispatchOutput(`${dispatch.stdout || ''}\n${dispatch.stderr || ''}`) ||
  parseRunId(workflow, repo, branch, event);
process.stdout.write(`Waiting workflow ${workflow} run ${runId}...\n`);

const watch = runGh(['run', 'watch', runId, '-R', repo, '--exit-status'], { stdio: 'inherit', encoding: undefined });
process.exit(watch.status ?? 1);
