import fs from 'node:fs';
import path from 'node:path';

// pnpm runs package scripts with cwd set to the package root (services/email)
const serviceRoot = process.cwd();

const srcDir = path.join(serviceRoot, 'src', 'templates');
const distDir = path.join(serviceRoot, 'dist', 'templates');

if (!fs.existsSync(srcDir)) {
  console.error(`[email] templates source directory not found: ${srcDir}`);
  process.exit(1);
}

fs.mkdirSync(distDir, { recursive: true });
fs.cpSync(srcDir, distDir, { recursive: true });

console.log(`[email] copied templates: ${srcDir} -> ${distDir}`);
