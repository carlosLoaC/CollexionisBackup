import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

/**
 * MIDDLEWARE DE AUTENTICACIÓN — Collexionis
 *
 * Responsabilidades:
 * - Redirigir rutas legacy de auth (/login, /register, etc.) a /auth
 * - Redirigir rutas /beta/[Role] a /[Role] (migración permanente)
 * - Proteger rutas de rol: requieren token de sesión válido
 * - COMING_SOON_MODE: cuando NEXT_PUBLIC_COMING_SOON=true, redirige usuarios no
 *   autenticados que intenten acceder a rutas protegidas (ya contemplado por el
 *   flujo normal de protección).
 */

function isTokenExpired(token: string): boolean {
  try {
    const parts = token.split('.');
    if (parts.length < 2) return true;
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded));
    if (!payload.exp) return true;
    return Math.floor(Date.now() / 1000) >= payload.exp;
  } catch {
    return true;
  }
}

export function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;

  // ═══════════════════════════════════════════════════════════════
  // 🔁 LEGACY AUTH ROUTES → /auth
  // ═══════════════════════════════════════════════════════════════
  const legacyAuthRoutes: Record<string, string> = {
    '/login': 'login',
    '/register': 'register',
    '/forgot-password': 'recover',
    '/verify-email': 'verify',
    '/reset-password': 'recover',
    '/beta/auth': 'login', // /beta/auth → /auth (transparente — preserva mode param)
  };

  const legacyMode = legacyAuthRoutes[path];
  if (legacyMode) {
    const redirectUrl = new URL('/auth', request.url);
    const modeParam = request.nextUrl.searchParams.get('mode') || legacyMode;
    redirectUrl.searchParams.set('mode', modeParam);
    for (const [key, value] of request.nextUrl.searchParams.entries()) {
      if (key === 'mode') continue;
      redirectUrl.searchParams.set(key, value);
    }
    return NextResponse.redirect(redirectUrl);
  }

  // ═══════════════════════════════════════════════════════════════
  // 🔁 LEGACY /beta/[Role] → /[Role]
  // ═══════════════════════════════════════════════════════════════
  if (path.startsWith('/beta/') && path !== '/beta/') {
    const newPath = path.replace(/^\/beta/, '');
    const redirectUrl = new URL(newPath, request.url);
    for (const [key, value] of request.nextUrl.searchParams.entries()) {
      redirectUrl.searchParams.set(key, value);
    }
    return NextResponse.redirect(redirectUrl, { status: 308 }); // permanent
  }

  // ═══════════════════════════════════════════════════════════════
  // 🔓 RUTAS PÚBLICAS — no requieren autenticación
  // ═══════════════════════════════════════════════════════════════
  const publicPaths = [
    '/',
    '/auth',
    '/privacy',
    '/legal',
    '/account-deletion',
    '/health',
    '/_next',
    '/favicon.ico',
    '/robots.txt',
    '/sitemap.xml',
    '/images',
    '/media',
    '/api/health',
  ];

  const isPublic = publicPaths.some((p) => path === p || path.startsWith(p + '/'));
  if (isPublic) return NextResponse.next();

  // ═══════════════════════════════════════════════════════════════
  // 🔐 RUTAS PROTEGIDAS — requieren sesión válida
  // ═══════════════════════════════════════════════════════════════
  const protectedPrefixes = [
    '/Collector',
    '/Seller',
    '/Commerce',
    '/Company',
    '/System',
    '/profile',
    '/settings',
    '/notifications',
    '/suggest',
  ];

  const isProtected = protectedPrefixes.some((p) => path === p || path.startsWith(p + '/'));
  if (!isProtected) return NextResponse.next();

  const token = request.cookies.get('sb-access-token')?.value;
  if (!token || isTokenExpired(token)) {
    const loginUrl = new URL('/auth', request.url);
    loginUrl.searchParams.set('mode', 'login');
    loginUrl.searchParams.set('redirect', path);
    return NextResponse.redirect(loginUrl);
  }

  // Token válido — agregar security headers
  const response = NextResponse.next();
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'SAMEORIGIN');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|robots.txt).*)'],
};

