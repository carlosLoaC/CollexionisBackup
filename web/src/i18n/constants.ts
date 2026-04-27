// Client-safe constants for the i18n layer.
// Kept separate from `server.ts` so client components can import the cookie
// name without dragging in `next/headers` (server-only).

export const LOCALE_COOKIE = 'collexionis-locale';
