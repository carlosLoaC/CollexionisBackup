'use client';

import { setApiUrls, setAuthTokenProvider } from '@collexionis/lib';
import { useEffect } from 'react';

/**
 * Forces the web app to consume all microservices through the Next.js BFF routes (/api/*).
 * - Keeps tokens in HttpOnly cookies (handled by the BFF)
 * - Avoids CORS and leaking service hosts to the browser
 *
 * Mobile should NOT use this; it will configure API_URLS to real hosts.
 */
export function ApiBootstrap() {
  useEffect(() => {
    setApiUrls({
      auth: '/api/auth',
      inventory: '/api/inventory',
      trading: '/api/trading',
      wiki: '/api/wiki',
      governance: '/api/governance',
      search: '/api/search',
      profile: '/api/profile',
      social: '/api/social',
      storage: '/api/storage',
      automatics: '/api/administration',
    });

    // Web BFF injects Authorization from HttpOnly cookies; do not attach tokens from JS.
    setAuthTokenProvider(async () => null);
  }, []);

  return null;
}
