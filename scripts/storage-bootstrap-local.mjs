import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = process.cwd();
const STORAGE_ENV_PATH = path.join(ROOT, 'services', 'storage', '.env.dev');
const PROJECT_REF_PATH = path.join(ROOT, 'supabase', '.temp', 'project-ref');

const REQUIRED_BUCKETS = [
  'profile-images',
  'collection-images',
  'item-images',
  'item-version-images',
  'inventory-images',
  'collexionis',
];

function fail(message) {
  console.error(`ERROR: ${message}`);
  process.exit(1);
}

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  if (result.status !== 0) {
    const stderr = (result.stderr || '').trim();
    const stdout = (result.stdout || '').trim();
    fail(`${command} ${args.join(' ')} failed. ${stderr || stdout}`);
  }

  return (result.stdout || '').trim();
}

function getPrimaryIPv4() {
  const nets = os.networkInterfaces();
  for (const entries of Object.values(nets)) {
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.family === 'IPv4' && !entry.internal) {
        return entry.address;
      }
    }
  }
  return '127.0.0.1';
}

function parseEnv(content) {
  const map = new Map();
  const lines = content.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = line.indexOf('=');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    const value = line.slice(idx + 1);
    map.set(key, value);
  }
  return map;
}

function setEnvLine(content, key, value) {
  const line = `${key}=${value}`;
  const regex = new RegExp(`^${key}=.*$`, 'm');
  if (regex.test(content)) {
    return content.replace(regex, line);
  }
  return `${content.trimEnd()}\n${line}\n`;
}

function ensureBucket(baseUrl, serviceRoleKey, bucketId) {
  const endpoint = `${baseUrl}/storage/v1/bucket`;
  const payload = JSON.stringify({
    id: bucketId,
    name: bucketId,
    public: true,
    file_size_limit: null,
    allowed_mime_types: null,
  });

  const result = spawnSync(
    'curl',
    [
      '-sS',
      '-o',
      '/tmp/storage-bootstrap-bucket.json',
      '-w',
      '%{http_code}',
      '-X',
      'POST',
      endpoint,
      '-H',
      `Authorization: Bearer ${serviceRoleKey}`,
      '-H',
      `apikey: ${serviceRoleKey}`,
      '-H',
      'Content-Type: application/json',
      '--data',
      payload,
    ],
    { encoding: 'utf8' },
  );

  if (result.status !== 0) {
    fail(`curl failed while creating bucket ${bucketId}`);
  }

  const status = Number((result.stdout || '').trim());
  const body = fs.existsSync('/tmp/storage-bootstrap-bucket.json')
    ? fs.readFileSync('/tmp/storage-bootstrap-bucket.json', 'utf8')
    : '';

  if (status === 200 || status === 201) {
    return 'created';
  }

  if (status === 409) {
    return 'exists';
  }

  if (status === 400 && /already exists/i.test(body)) {
    return 'exists';
  }

  fail(`bucket ${bucketId} failed with status ${status}: ${body}`);
}

function main() {
  if (!fs.existsSync(STORAGE_ENV_PATH)) {
    fail(`Missing ${STORAGE_ENV_PATH}`);
  }
  if (!fs.existsSync(PROJECT_REF_PATH)) {
    fail(`Missing ${PROJECT_REF_PATH}. Run Supabase link first.`);
  }

  const projectRef = fs.readFileSync(PROJECT_REF_PATH, 'utf8').trim();
  if (!projectRef) {
    fail('Empty Supabase project ref');
  }

  const keysRaw = run('supabase', ['projects', 'api-keys', '--project-ref', projectRef, '-o', 'json']);
  const keys = JSON.parse(keysRaw);
  const anon = keys.find((k) => k.name === 'anon' || k.id === 'anon');
  const serviceRole = keys.find((k) => k.name === 'service_role' || k.id === 'service_role');
  if (!anon?.api_key || !serviceRole?.api_key) {
    fail('Could not extract anon/service_role keys from Supabase CLI');
  }

  const supabaseUrl = `https://${projectRef}.supabase.co`;
  const ip = getPrimaryIPv4();

  const original = fs.readFileSync(STORAGE_ENV_PATH, 'utf8');
  let updated = original;

  updated = setEnvLine(updated, 'IP_ADDRESS', ip);
  updated = setEnvLine(updated, 'SUPABASE_URL', supabaseUrl);
  updated = setEnvLine(updated, 'SUPABASE_ANON_KEY', anon.api_key);
  updated = setEnvLine(updated, 'SUPABASE_SERVICE_ROLE_KEY', serviceRole.api_key);
  updated = setEnvLine(updated, 'SUPABASE_STORAGE_BUCKETS', REQUIRED_BUCKETS.join(','));

  fs.writeFileSync(STORAGE_ENV_PATH, updated, 'utf8');

  const envVars = parseEnv(updated);
  const roleKey = envVars.get('SUPABASE_SERVICE_ROLE_KEY');
  const envSupabaseUrl = envVars.get('SUPABASE_URL');
  if (!roleKey || !envSupabaseUrl) {
    fail('SUPABASE_SERVICE_ROLE_KEY/SUPABASE_URL missing after env update');
  }

  const outcomes = [];
  for (const bucket of REQUIRED_BUCKETS) {
    const outcome = ensureBucket(envSupabaseUrl, roleKey, bucket);
    outcomes.push({ bucket, outcome });
  }

  console.log(`Storage env synced for project: ${projectRef}`);
  console.log(`IP_ADDRESS set to: ${ip}`);
  console.log(`Buckets processed: ${outcomes.map((o) => `${o.bucket}:${o.outcome}`).join(', ')}`);
  console.log('Done. Restart storage service to apply updated environment.');
}

main();
