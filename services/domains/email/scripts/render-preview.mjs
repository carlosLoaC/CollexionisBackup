#!/usr/bin/env node

/**
 * Email Template Preview Renderer
 * Render email templates with sample data to HTML files for visual inspection
 */

import Handlebars from 'handlebars';
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PROJECT_ROOT = join(__dirname, '..');
const TEMPLATES_DIR = join(PROJECT_ROOT, 'src', 'templates');
const PREVIEW_DIR = join(PROJECT_ROOT, 'template-previews');

// Sample data for each template
const PREVIEW_DATA = {
  'Verification.hbs': {
    name: 'Juan Pérez',
    code: '123456',
    expiresIn: '15 minutos',
  },
  'Welcome.hbs': {
    name: 'Juan Pérez',
    appUrl: 'https://app.collexionis.com',
  },
  'WelcomePioneer.hbs': {
    name: 'Juan Pérez',
    appUrl: 'https://app.collexionis.com',
  },
  'PasswordReset.hbs': {
    name: 'Juan Pérez',
    resetLink: 'https://app.collexionis.com/reset-password?token=abc123xyz',
    expiresIn: '1 hora',
  },
  'Congratulations.hbs': {
    name: 'Juan Pérez',
    achievement: 'Primera colección completada',
    appUrl: 'https://app.collexionis.com',
  },
  'Invitation.hbs': {
    invitedBy: 'Maria García',
    appUrl: 'https://app.collexionis.com/invite/abc123',
    message: 'Te invito a unirte a mi equipo en Collexionis',
  },
  'TeamWelcome.hbs': {
    name: 'Juan Pérez',
    teamName: 'Los Coleccionistas',
    appUrl: 'https://app.collexionis.com',
  },
  'TransactionCompleted.hbs': {
    name: 'Juan Pérez',
    itemName: 'Tarjeta Messi Oro 2024',
    amount: '$45.99',
    transactionId: 'TXN-2025-001234',
    appUrl: 'https://app.collexionis.com/account/transactions',
  },
  'ActorUpgrade.hbs': {
    name: 'Juan Pérez',
    newRoleLevel: 'Premium Collector',
    benefits: 'Acceso a subastas exclusivas, descuentos especiales y soporte prioritario',
    appUrl: 'https://app.collexionis.com/premium',
  },
};

// Register Handlebars helpers
Handlebars.registerHelper('eq', (a, b) => a === b);

// Shared brand variables for all templates
const BRAND_VARS = {
  brandLogoUrl: 'https://collexionis.com/brand/logo-cx.png',
  brandWordmarkUrl: 'https://collexionis.com/brand/wordmark-tight.png',
  brandTagline: 'De coleccionistas, para coleccionistas.',
  supportEmail: 'support@collexionis.com',
  dashboardUrl: 'https://app.collexionis.com/dashboard',
  playStoreUrl: 'https://play.google.com/store/apps/details?id=com.collexionis.app',
  playActivationUrl: 'https://play.google.com/apps/testing/com.collexionis.app',
  whatsappGroupUrl: 'https://chat.whatsapp.com/KEwR6oCO8Wd0w5PLxqIPJe',
  hasPlayStoreUrl: true,
  hasPlayActivationUrl: true,
  hasWhatsAppGroupUrl: true,
  pioneerMonthlyTokens: '500',
  email: 'juan@email.com',
  verificationUrl: 'https://app.collexionis.com/verify?token=abc123xyz',
  resetUrl: 'https://app.collexionis.com/reset-password?token=abc123xyz',
  acceptUrl: 'https://app.collexionis.com/invitations/abc123/accept',
  transactionId: 'TXN-2025-001234',
};

function renderTemplates() {
  console.log('📧 Rendering email templates for preview...\n');

  // Create preview directory
  mkdirSync(PREVIEW_DIR, { recursive: true });

  // Create index.html for navigation
  const templateNames = Object.keys(PREVIEW_DATA).map((f) => f.replace('.hbs', ''));
  const navHtml = `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Collexionis Email Template Previews</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: linear-gradient(135deg, #0b1420 0%, #132235 100%);
      color: #e8edf2;
      padding: 40px 20px;
      min-height: 100vh;
    }
    .container {
      max-width: 1200px;
      margin: 0 auto;
    }
    h1 {
      text-align: center;
      margin-bottom: 10px;
      color: #e6d8a8;
      font-size: 28px;
    }
    .subtitle {
      text-align: center;
      margin-bottom: 40px;
      color: #a9b4c2;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 20px;
    }
    .card {
      background: #162434;
      border: 1px solid #24384d;
      border-radius: 8px;
      overflow: hidden;
      transition: all 0.3s ease;
      cursor: pointer;
    }
    .card:hover {
      border-color: #e6d8a8;
      box-shadow: 0 0 20px rgba(230, 216, 168, 0.1);
      transform: translateY(-4px);
    }
    .card-header {
      background: #132235;
      padding: 16px;
      border-bottom: 1px solid #24384d;
    }
    .card-title {
      color: #e6d8a8;
      font-weight: 600;
      margin: 0;
    }
    .card-footer {
      padding: 16px;
      background: #111b29;
      border-top: 1px solid #24384d;
    }
    .btn {
      display: inline-block;
      padding: 8px 16px;
      background: #e6d8a8;
      color: #0b1420;
      text-decoration: none;
      border-radius: 4px;
      font-weight: 500;
      transition: all 0.2s;
    }
    .btn:hover {
      background: #f3f5f7;
    }
    .stats {
      text-align: center;
      margin-bottom: 40px;
      padding: 20px;
      background: #111b29;
      border: 1px solid #24384d;
      border-radius: 8px;
    }
    .stats-value {
      font-size: 24px;
      color: #e6d8a8;
      font-weight: bold;
    }
  </style>
</head>
<body>
  <div class="container">
    <h1>📧 Collexionis Email Templates</h1>
    <p class="subtitle">Preview de todos los templates de email con datos de muestra</p>

    <div class="stats">
      <div class="stats-value">${templateNames.length} Templates</div>
      <p>Listos para producción</p>
    </div>

    <div class="grid">
      ${templateNames
        .map(
          (name) => `
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${name}</h2>
        </div>
        <div class="card-footer">
          <a href="./${name}.html" class="btn">Ver Preview →</a>
        </div>
      </div>
      `,
        )
        .join('')}
    </div>
  </div>
</body>
</html>
`;

  writeFileSync(join(PREVIEW_DIR, 'index.html'), navHtml);
  console.log(`✓ Created index: ${join(PREVIEW_DIR, 'index.html')}`);

  // Render each template
  for (const [filename, data] of Object.entries(PREVIEW_DATA)) {
    try {
      const templatePath = join(TEMPLATES_DIR, filename);
      const templateContent = readFileSync(templatePath, 'utf-8');

      // Extract subject from comment if present
      const subjectMatch = templateContent.match(/<!--\s*subject:\s*(.+?)\s*-->/);
      const subject = subjectMatch ? subjectMatch[1] : filename.replace('.hbs', '');

      // Compile and render with brand vars merged
      const template = Handlebars.compile(templateContent);
      const mergedData = { ...BRAND_VARS, ...data };
      const html = template(mergedData);

      // Create wrapper with styles for preview
      const preview = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${subject}</title>
  <style>
    body { margin: 0; padding: 20px; background: #0b1420; }
    .preview-header {
      background: #132235;
      border: 1px solid #24384d;
      border-bottom: none;
      padding: 20px;
      color: #e6d8a8;
      border-radius: 8px 8px 0 0;
    }
    .preview-header h1 { margin: 0; font-size: 18px; }
    .preview-header p { margin: 8px 0 0; font-size: 14px; color: #a9b4c2; }
    .preview-container {
      border: 1px solid #24384d;
      border-radius: 0 0 8px 8px;
      overflow: hidden;
    }
    .email-content {
      background: white;
    }
  </style>
</head>
<body>
  <div class="preview-header">
    <h1>📧 ${subject}</h1>
    <p>Template: ${filename}</p>
  </div>
  <div class="preview-container">
    <div class="email-content">
      ${html}
    </div>
  </div>
</body>
</html>`;

      const outputFilename = filename.replace('.hbs', '.html');
      writeFileSync(join(PREVIEW_DIR, outputFilename), preview);
      console.log(`✓ Rendered: ${outputFilename}`);
    } catch (error) {
      console.error(`✗ Error rendering ${filename}:`, error.message);
    }
  }

  console.log(`\n✨ Template previews ready at: ${PREVIEW_DIR}`);
  console.log(`📂 Open: file://${join(PREVIEW_DIR, 'index.html')}`);
}

renderTemplates();
