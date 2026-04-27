import { spawnSync } from 'node:child_process';

const ALL_SERVICES = [
  'ads',
  'auth',
  'automatics',
  'billing',
  'content',
  'email',
  'governance',
  'inventory',
  'notifications',
  'profile',
  'search',
  'social',
  'storage',
  'trading',
  'wiki',
];

const run = (args) =>
  spawnSync('git', args, {
    encoding: 'utf8',
    cwd: process.cwd(),
    env: process.env,
  });

const splitLines = (value) =>
  value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

export const getDirectChangedServices = (files) => {
  const set = new Set();

  for (const file of files) {
    if (!file.startsWith('services/')) continue;
    const [, name] = file.split('/');
    if (name && ALL_SERVICES.includes(name)) set.add(name);
  }

  return [...set].sort();
};

export const getChangedFiles = () => {
  const base = run(['merge-base', 'HEAD', 'origin/main']);

  const files = new Set();

  if (base.status === 0) {
    const baseSha = base.stdout.trim();
    const diffFromBase = run(['diff', '--name-only', `${baseSha}..HEAD`]);
    if (diffFromBase.status !== 0) {
      throw new Error(diffFromBase.stderr || 'Failed to read git diff from merge-base');
    }
    for (const file of splitLines(diffFromBase.stdout)) files.add(file);
  }

  const workingTree = run(['diff', '--name-only']);
  if (workingTree.status !== 0) {
    throw new Error(workingTree.stderr || 'Failed to read working tree diff');
  }
  for (const file of splitLines(workingTree.stdout)) files.add(file);

  const staged = run(['diff', '--name-only', '--cached']);
  if (staged.status !== 0) {
    throw new Error(staged.stderr || 'Failed to read staged diff');
  }
  for (const file of splitLines(staged.stdout)) files.add(file);

  const untracked = run(['ls-files', '--others', '--exclude-standard']);
  if (untracked.status !== 0) {
    throw new Error(untracked.stderr || 'Failed to read untracked files');
  }
  for (const file of splitLines(untracked.stdout)) files.add(file);

  return [...files];
};

export const getChangedScope = () => {
  const files = getChangedFiles();
  const directServices = getDirectChangedServices(files);

  const sharedForServices = files.some(
    (file) =>
      file.startsWith('lib/') ||
      file === 'package.json' ||
      file === 'pnpm-lock.yaml' ||
      file.startsWith('.github/workflows/services-gated.yml'),
  );

  const services = sharedForServices ? [...ALL_SERVICES] : directServices;

  return {
    files,
    directServices,
    services,
    web: files.some((file) => file.startsWith('web/')),
    mobile: files.some((file) => file.startsWith('mobile/')),
  };
};
