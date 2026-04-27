#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import process from 'node:process';

const logger = globalThis.console;

function runGit(args, options = {}) {
  return spawnSync('git', args, {
    cwd: process.cwd(),
    env: process.env,
    stdio: options.stdio ?? 'pipe',
    encoding: options.encoding ?? 'utf8',
  });
}

function printIo(result) {
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
}

function ensureOk(result, message) {
  if (result.status === 0) return;
  printIo(result);
  logger.error(message);
  process.exit(result.status ?? 1);
}

const branchRes = runGit(['rev-parse', '--abbrev-ref', 'HEAD']);
ensureOk(branchRes, 'No se pudo resolver la rama actual.');
const currentBranch = (branchRes.stdout || '').trim();

if (currentBranch !== 'main') {
  logger.error(`Deploy bloqueado: rama actual '${currentBranch}'. Debes estar en 'main'.`);
  process.exit(1);
}

const fetch = runGit(['fetch', 'origin', 'main']);
ensureOk(fetch, 'No se pudo actualizar referencia origin/main.');

const status = runGit(['status', '--porcelain']);
ensureOk(status, 'No se pudo leer estado de git.');

const hasLocalChanges = (status.stdout || '').trim().length > 0;
if (hasLocalChanges) {
  logger.log('Cambios locales detectados: creando commit automático para deploy.');

  const add = runGit(['add', '-A']);
  ensureOk(add, 'No se pudo hacer git add -A.');

  const message = process.env.PROD_COMMIT_MESSAGE || `chore(prod): predeploy passed ${new Date().toISOString()}`;
  const commit = runGit(['commit', '-m', message]);
  ensureOk(commit, 'No se pudo crear commit automático.');
}

const push = runGit(['push', 'origin', 'main'], { stdio: 'inherit', encoding: undefined });
if (push.status !== 0) process.exit(push.status ?? 1);

const localHead = runGit(['rev-parse', 'HEAD']);
const remoteHead = runGit(['rev-parse', 'origin/main']);
ensureOk(localHead, 'No se pudo resolver HEAD local.');
ensureOk(remoteHead, 'No se pudo resolver HEAD remoto.');

const localSha = (localHead.stdout || '').trim();
const remoteSha = (remoteHead.stdout || '').trim();
if (!localSha || !remoteSha || localSha !== remoteSha) {
  logger.error(`Push incompleto: HEAD local (${localSha || 'unknown'}) != origin/main (${remoteSha || 'unknown'}).`);
  process.exit(1);
}

logger.log(`Push OK: origin/main en ${remoteSha}`);
