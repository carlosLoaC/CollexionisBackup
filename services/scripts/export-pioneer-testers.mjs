#!/usr/bin/env node
/**
 * export-pioneer-testers.mjs
 *
 * Export pioneer registrations to CSV for Google Play Console testers.
 *
 * Usage:
 *   node export-pioneer-testers.mjs [--output=pioneer-testers.csv] [--db-url=postgresql://...]
 *
 * Output CSV format:
 *   email, name, whatsappPhone, dateJoined
 *
 * Steps:
 * 1. Run this script after your beta onboarding period (e.g., daily)
 * 2. Download the resulting CSV file
 * 3. In Google Play Console:
 *    - Open your app
 *    - Go to Testing > Internal testing (or Closed testing)
 *    - Under "Testers", paste the email list (comma-separated from CSV)
 *    - Save
 * 4. Testers will receive an invite link in their email
 * 5. When they click the link in their email, they can download the beta app
 *
 * Note: Inclusion is based on PioneerLead registration (no email verification required).
 */

import { PrismaClient } from '@collexionis/prisma';
import fs from 'fs';
import path from 'path';
import process from 'process';

const OUTPUT_FILE =
  process.argv.find(a => a.startsWith('--output='))?.replace('--output=', '') ||
  'pioneer-testers.csv';

const DB_URL = process.argv.find(a => a.startsWith('--db-url='))?.replace('--db-url=', '') || undefined;

const prisma = new PrismaClient(DB_URL ? { datasources: { db: { url: DB_URL } } } : undefined);

async function exportPioneerTesters() {
  try {
    console.log('🔍 Fetching pioneer registrations from database...');

    // Pull tester candidates from PioneerLead so list is available right after signup.
    const pioneers = await prisma.pioneerLead.findMany({
      where: {
        acceptedTerms: true,
      },
      select: {
        email: true,
        whatsappPhone: true,
        createdAt: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    if (pioneers.length === 0) {
      console.warn('⚠️  No pioneer registrations found. Exiting.');
      process.exit(0);
    }

    // Build CSV
    const headers = ['email', 'name', 'whatsappPhone', 'dateJoined'];
    const rows = pioneers.map(lead => [
      lead.email,
      '',
      lead.whatsappPhone || '',
      lead.createdAt.toISOString().split('T')[0],
    ]);

    const csv =
      headers.join(',') +
      '\n' +
      rows.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n');

    // Write to file
    const outputPath = path.resolve(OUTPUT_FILE);
    fs.writeFileSync(outputPath, csv, 'utf-8');

    console.log(`✅ Exported ${pioneers.length} pioneer registrations to ${outputPath}`);
    console.log(`📊 CSV headers: ${headers.join(', ')}`);
    console.log(`\n📋 Preview (first 3 rows):`);
    console.log(headers.join(','));
    rows.slice(0, 3).forEach(row => console.log(row.map(c => `"${c}"`).join(',')));

    if (pioneers.length > 3) {
      console.log(`... and ${pioneers.length - 3} more`);
    }

    console.log(`\n📖 Next steps:`);
    console.log(`1. Open the CSV file: ${outputPath}`);
    console.log(`2. Go to Google Play Console > Your App > Testing > Internal/Closed Testing`);
    console.log(`3. Click "Add testers" and paste email addresses (one per line)`);
    console.log(`4. They'll receive a beta invite in their registered email`);
  } catch (error) {
    console.error('❌ Export failed:', error.message);
    console.error(error.stack);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

exportPioneerTesters();

