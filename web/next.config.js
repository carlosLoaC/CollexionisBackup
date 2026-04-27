// Load custom env file before Next processes config
const fs = require('fs');
const os = require('os');
const path = require('path');
const envDevPath = path.join(__dirname, '.env.dev');
if (process.env.NODE_ENV !== 'production' && fs.existsSync(envDevPath)) {
  // Prefer .env.dev when present (e.g., to override port and API URLs in dev)
  require('dotenv').config({ path: envDevPath });
}

/** @type {import('next').NextConfig} */
const localIpv4Origins = Object.values(os.networkInterfaces())
  .flat()
  .filter((iface) => iface && iface.family === 'IPv4' && !iface.internal)
  .map((iface) => `http://${iface.address}:4000`);

const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@collexionis/contracts', '@collexionis/lib', '@collexionis/utils'],
  poweredByHeader: false,
  staticPageGenerationTimeout: 200,
  ...(process.env.NODE_ENV !== 'production'
    ? {
        allowedDevOrigins: Array.from(
          new Set(
            [
              process.env.NEXT_PUBLIC_SITE_URL,
              process.env.NEXT_PUBLIC_DEV_ORIGIN,
              'http://localhost:4000',
              'http://127.0.0.1:4000',
              ...localIpv4Origins,
            ].filter(Boolean)
          )
        ),
      }
    : {}),
  eslint: {
    ignoreDuringBuilds: true,
  },
  async headers() {
    const isProduction = process.env.NODE_ENV === 'production';

    const csp = [
      "default-src 'self'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'self'",
      "object-src 'none'",
      "img-src 'self' data: https:",
      "font-src 'self' data: https:",
      "style-src 'self' 'unsafe-inline'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      // Allow API calls to Render/Supabase (https) + local dev
      "connect-src 'self' https: http://localhost:* ws://localhost:*",
    ].join('; ');

    const securityHeaders = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      { key: 'X-DNS-Prefetch-Control', value: 'off' },
      { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
      // CSP in Report-Only for dev; enforced in production
      {
        key: isProduction ? 'Content-Security-Policy' : 'Content-Security-Policy-Report-Only',
        value: csp,
      },
    ];

    if (isProduction) {
      securityHeaders.push({
        key: 'Strict-Transport-Security',
        value: 'max-age=31536000; includeSubDomains; preload',
      });
    }

    return [
      {
        source: '/:path*',
        headers: securityHeaders,
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
    ],
  },
};

module.exports = nextConfig;

