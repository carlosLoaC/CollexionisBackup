#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const migrationsDir = process.env.MIGRATIONS_DIR || path.join(rootDir, 'migrations');
const migrationFile = process.env.MIGRATION_FILE || path.join(migrationsDir, 'migration.sql');
const historyDir = process.env.MIGRATION_HISTORY_DIR || path.join(migrationsDir, 'history');
const envFile =
  process.env.MIGRATION_ENV_FILE
  || path.join(rootDir, 'services', 'domains', 'trading', '.env.dev');

function fail(message) {
  console.error(`❌ ${message}`);
  process.exit(1);
}

function info(message) {
  console.log(`ℹ️  ${message}`);
}

function ok(message) {
  console.log(`✅ ${message}`);
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    stdio: options.capture ? ['inherit', 'pipe', 'pipe'] : 'inherit',
    encoding: 'utf8',
    env: options.env || process.env,
  });

  if (result.error) {
    fail(`${command} failed: ${result.error.message}`);
  }

  if (typeof result.status === 'number' && result.status !== 0) {
    if (options.capture) {
      const stderr = (result.stderr || '').trim();
      const stdout = (result.stdout || '').trim();
      const details = stderr || stdout;
      fail(`${command} ${args.join(' ')} exited with code ${result.status}${details ? `\n${details}` : ''}`);
    }
    fail(`${command} ${args.join(' ')} exited with code ${result.status}`);
  }

  return result;
}

function parseEnvValue(filePath, keys) {
  if (!existsSync(filePath)) return null;
  const lines = readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const key of keys) {
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      if (!line.startsWith(`${key}=`)) continue;
      return line.slice(key.length + 1).trim();
    }
  }
  return null;
}

function sanitizeForPsql(databaseUrl) {
  try {
    const parsed = new URL(databaseUrl);
    parsed.searchParams.delete('pgbouncer');
    const sslMode = parsed.searchParams.get('sslmode');
    if (sslMode === 'no-verify') {
      parsed.searchParams.set('sslmode', 'require');
    }
    if (!parsed.searchParams.has('connect_timeout')) {
      parsed.searchParams.set('connect_timeout', '20');
    }
    return parsed.toString();
  } catch {
    return databaseUrl
      .replace('pgbouncer=true', '')
      .replace('sslmode=no-verify', 'sslmode=require');
  }
}

function buildHistoryFileName(checksum) {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `${stamp}_${checksum.slice(0, 12)}.sql`;
}

function resetMigrationFile(filePath) {
  const template = [
    '-- Escribe aquí SQL directo para aplicar en la base compartida.',
    '-- Ejecuta: pnpm migration',
    '-- Este archivo se limpia automáticamente al terminar con éxito.',
    '',
  ].join('\n');
  writeFileSync(filePath, template, 'utf8');
}

function stripSqlComments(sql) {
  const withoutBlock = sql.replace(/\/\*[\s\S]*?\*\//g, ' ');
  return withoutBlock
    .split(/\r?\n/)
    .map((line) => line.replace(/--.*$/g, ''))
    .join('\n');
}

function assertSafeMigrationSql(sqlContent) {
  if (process.env.ALLOW_UNSAFE_MIGRATION === 'true') return;

  const cleanedSql = stripSqlComments(sqlContent);
  const statements = cleanedSql
    .split(';')
    .map((statement) => statement.trim())
    .filter(Boolean);

  const allowedPatterns = [
    /^ALTER\s+TABLE\s+.+\s+ADD\s+COLUMN\s+/i,
  ];

  const invalid = statements.find((statement) => !allowedPatterns.some((pattern) => pattern.test(statement)));
  if (invalid) {
    fail(
      `SQL bloqueado por política de seguridad. Solo se permite ALTER TABLE ... ADD COLUMN por defecto. ` +
      `Sentencia detectada: ${invalid.slice(0, 180)}${invalid.length > 180 ? '...' : ''}. ` +
      `Si realmente necesitas ejecutar SQL avanzado, usa ALLOW_UNSAFE_MIGRATION=true.`,
    );
  }
}

function main() {
  run('psql', ['--version']);

  const dbFromEnv = process.env.DATABASE_URL;
  const dbFromFile = parseEnvValue(envFile, ['DATABASE_URL', 'DATABASE_URL_SESSION']);
  const rawDbUrl = dbFromEnv || dbFromFile;

  if (!rawDbUrl) {
    fail(`No encontré DATABASE_URL ni DATABASE_URL_SESSION. Revisa ${envFile} o exporta DATABASE_URL.`);
  }

  const dbUrl = sanitizeForPsql(rawDbUrl);

  if (!existsSync(migrationsDir)) {
    mkdirSync(migrationsDir, { recursive: true });
  }
  if (!existsSync(historyDir)) {
    mkdirSync(historyDir, { recursive: true });
  }

  if (!existsSync(migrationFile)) {
    resetMigrationFile(migrationFile);
    info(`Se creó ${path.relative(rootDir, migrationFile)}. Agrega SQL y vuelve a ejecutar pnpm migration.`);
    return;
  }

  const sqlContent = readFileSync(migrationFile, 'utf8');
  const hasExecutableSql = sqlContent
    .split(/\r?\n/)
    .some((line) => {
      const trimmed = line.trim();
      return trimmed.length > 0 && !trimmed.startsWith('--');
    });

  if (!hasExecutableSql) {
    info(`No hay SQL para ejecutar en ${path.relative(rootDir, migrationFile)}.`);
    return;
  }

  assertSafeMigrationSql(sqlContent);

  const name = path.basename(migrationFile);
  const checksum = createHash('sha256').update(sqlContent).digest('hex');

  info(`Aplicando ${name}...`);
  run('psql', [dbUrl, '-v', 'ON_ERROR_STOP=1', '-f', migrationFile]);

  const historyFile = path.join(historyDir, buildHistoryFileName(checksum));
  writeFileSync(historyFile, sqlContent, 'utf8');

  resetMigrationFile(migrationFile);
  ok(`Aplicada ${name}.`);
  ok(`Snapshot guardado en ${path.relative(rootDir, historyFile)}.`);
  ok(`Archivo ${name} limpiado.`);
  ok('Migración completada.');
}

main();
