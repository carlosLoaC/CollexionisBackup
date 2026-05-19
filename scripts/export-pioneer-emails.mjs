#!/usr/bin/env node
/**
 * export-pioneer-emails — exports pioneer leads for Google Play Closed Testing
 *
 * Outputs a CSV file with pioneer emails ready to paste into Google Play Console
 * under Internal Testing / Closed Testing > Testers.
 *
 * Usage:
 *   MIGRATION_ENV_FILE=services/domains/auth/.env.dev node scripts/export-pioneer-emails.mjs
 *   MIGRATION_ENV_FILE=services/domains/auth/.env.dev node scripts/export-pioneer-emails.mjs --converted-only
 *   MIGRATION_ENV_FILE=services/domains/auth/.env.dev node scripts/export-pioneer-emails.mjs --all --out pioneers.csv
 *
 * Options:
 *   --converted-only  Only leads that completed signup (convertedAt IS NOT NULL)
 *   --pending-only    Only leads that haven't converted yet (waitlist)
 *   --all             All leads regardless of conversion (default)
 *   --out <file>      Output CSV file path (default: pioneers-<date>.csv)
 *   --no-file         Print to stdout only, don't write file
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool } from 'pg';

function loadEnv() {
  const envFile = process.env.MIGRATION_ENV_FILE;
  if (!envFile) return;
  const absolute = resolve(process.cwd(), envFile);
  try {
    const contents = readFileSync(absolute, 'utf8');
    for (const rawLine of contents.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx < 1) continue;
      const key = line.slice(0, eqIdx).trim();
      const val = line.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
      if (!(key in process.env)) process.env[key] = val;
    }
  } catch {
    // env file optional
  }
}

loadEnv();

const args = process.argv.slice(2);
const convertedOnly = args.includes('--converted-only');
const pendingOnly = args.includes('--pending-only');
const noFile = args.includes('--no-file');
const outIdx = args.indexOf('--out');
const outFile = outIdx !== -1 ? args[outIdx + 1] : null;

const dbUrl = process.env.DATABASE_URL || process.env.DATABASE_URL_TRANSACTION;
if (!dbUrl) {
  console.error('❌  DATABASE_URL is required. Set MIGRATION_ENV_FILE or export DATABASE_URL directly.');
  process.exit(1);
}

const pool = new Pool({ connectionString: dbUrl.replace('?pgbouncer=true', '') });

async function run() {
  let whereClause = '';
  if (convertedOnly) whereClause = 'WHERE "convertedAt" IS NOT NULL';
  if (pendingOnly) whereClause = 'WHERE "convertedAt" IS NULL';

  const { rows } = await pool.query(`
    SELECT
      email,
      "whatsappPhone",
      "whatsappConsent",
      "countryCode",
      "convertedAt",
      "createdAt",
      source
    FROM "PioneerLead"
    ${whereClause}
    ORDER BY "createdAt" ASC
  `);

  if (rows.length === 0) {
    console.log('ℹ️  No pioneer leads found with the applied filter.');
    await pool.end();
    return;
  }

  const total = rows.length;
  const converted = rows.filter(r => r.convertedAt).length;
  const pending = total - converted;

  console.log(`\n📋 Pioneer leads summary:`);
  console.log(`   Total:     ${total}`);
  console.log(`   Converted: ${converted} (registered in app)`);
  console.log(`   Pending:   ${pending} (waitlist only)\n`);

  // Google Play format: one email per line
  const emailList = rows.map(r => r.email).join('\n');

  // Full CSV with metadata
  const csvHeader = 'email,whatsappPhone,whatsappConsent,countryCode,convertedAt,createdAt,source';
  const csvRows = rows.map(r =>
    [
      r.email,
      r.whatsappPhone ?? '',
      r.whatsappConsent ? 'true' : 'false',
      r.countryCode ?? '',
      r.convertedAt ? r.convertedAt.toISOString() : '',
      r.createdAt.toISOString(),
      r.source ?? '',
    ].join(',')
  );
  const csv = [csvHeader, ...csvRows].join('\n');

  const today = new Date().toISOString().slice(0, 10);
  const suffix = convertedOnly ? '-converted' : pendingOnly ? '-pending' : '-all';
  const defaultOut = `pioneers${suffix}-${today}.csv`;
  const outputPath = outFile ?? defaultOut;

  if (!noFile) {
    writeFileSync(outputPath, csv, 'utf8');
    console.log(`✅  Full CSV saved → ${outputPath}`);
  }

  // Also write a plain email-list file for direct paste into Google Play Console
  const emailListPath = outputPath.replace('.csv', '-emails-only.txt');
  if (!noFile) {
    writeFileSync(emailListPath, emailList, 'utf8');
    console.log(`📧  Email list (paste into Google Play) → ${emailListPath}`);
  }

  console.log('\n--- Email list preview (first 10) ---');
  rows.slice(0, 10).forEach(r => {
    const status = r.convertedAt ? '✅ registered' : '⏳ waitlist';
    console.log(`  ${r.email}  [${status}]  ${r.countryCode ?? '??'}`);
  });
  if (total > 10) console.log(`  ... and ${total - 10} more`);

  await pool.end();
}

run().catch(err => {
  console.error('❌  Export failed:', err.message);
  process.exit(1);
});
