#!/usr/bin/env node
/**
 * Test: Verify email templates will have correct brand URLs when sent
 *
 * This simulates what happens when the email service sends an email:
 * 1. Service gets brand URLs from config
 * 2. Injects variables into Handlebars template
 * 3. Renders final HTML
 *
 * We verify that brand images, footer, and support email are all correct.
 */

import Handlebars from 'handlebars';
import fs from 'fs';
import path from 'path';

const TEMPLATE_FILE = path.resolve(
  '/home/loa/CollexionisAPP/services/domains/email/src/templates/WelcomePioneer.hbs'
);

console.log('🔍 Testing: Email Template Brand URL Resolution\n');
console.log('=' .repeat(60));

// Simulate email.service.ts behavior
const APP_URL = 'https://app.collexionis.com'; // production
const SERVICE_SUPPORT_EMAIL = 'support@collexionis.com';

function getBrandLogoUrl() {
  return `${APP_URL}/brand/logo-cx.png`;
}

function getBrandWordmarkUrl() {
  return `${APP_URL}/brand/wordmark-tight.png`;
}

function brandVars() {
  return {
    brandLogoUrl: getBrandLogoUrl(),
    brandWordmarkUrl: getBrandWordmarkUrl(),
    brandTagline: 'De coleccionistas, para coleccionistas.',
    supportEmail: SERVICE_SUPPORT_EMAIL,
  };
}

// Load template
const templateContent = fs.readFileSync(TEMPLATE_FILE, 'utf-8');
const template = Handlebars.compile(templateContent);

// Simulate sendWelcomePioneerEmail() data
const emailData = {
  email: 'juan.pioneer@email.com',
  name: 'Juan Pérez',
  hasWhatsAppGroupUrl: true,
  whatsappGroupUrl: 'https://chat.whatsapp.com/KEwR6oCO8Wd0w5PLxqIPJe',
  pioneerMonthlyTokens: '500',
  ...brandVars(), // <-- THIS IS THE KEY LINE: service injects brand vars
};

// Render
const renderedHtml = template(emailData);

// Verify critical elements
console.log('\n📋 Verification Checklist:\n');

const checks = [
  {
    name: 'Brand Logo URL',
    pattern: getBrandLogoUrl(),
    found: renderedHtml.includes(getBrandLogoUrl()),
  },
  {
    name: 'Brand Wordmark URL',
    pattern: getBrandWordmarkUrl(),
    found: renderedHtml.includes(getBrandWordmarkUrl()),
  },
  {
    name: 'Support Email',
    pattern: SERVICE_SUPPORT_EMAIL,
    found: renderedHtml.includes(SERVICE_SUPPORT_EMAIL),
  },
  {
    name: 'Slogan "De coleccionistas"',
    pattern: 'DE COLECCIONISTAS, PARA COLECCIONISTAS.',
    found: renderedHtml.includes('DE COLECCIONISTAS, PARA COLECCIONISTAS.'),
  },
  {
    name: 'Collexionis.com (uppercase C)',
    pattern: 'Collexionis.com',
    found: renderedHtml.includes('Collexionis.com'),
  },
  {
    name: 'No "SAS" in legal text',
    pattern: 'should NOT contain "SAS"',
    found: !renderedHtml.includes(' SAS'),
  },
  {
    name: 'WhatsApp group link (pioneer)',
    pattern: 'https://chat.whatsapp.com/',
    found: renderedHtml.includes('https://chat.whatsapp.com/'),
  },
];

let allPassed = true;
checks.forEach((check, i) => {
  const status = check.found ? '✅' : '❌';
  console.log(`${status} ${i + 1}. ${check.name}`);
  if (!check.found) {
    console.log(`   Expected: ${check.pattern}`);
    allPassed = false;
  }
});

console.log('\n' + '='.repeat(60));

if (allPassed) {
  console.log('\n✨ SUCCESS: All brand elements are correctly injected!\n');
  console.log('The email template will render correctly when sent to users.\n');
  console.log('Image URLs in production email:');
  console.log(`  • Logo: ${getBrandLogoUrl()}`);
  console.log(`  • Wordmark: ${getBrandWordmarkUrl()}`);
  console.log(`  • Support: ${SERVICE_SUPPORT_EMAIL}`);
} else {
  console.log('\n❌ FAILURE: Some elements are missing!\n');
  process.exit(1);
}
