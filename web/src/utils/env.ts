/**
 * Public env helpers for the web app.
 * Client-safe only (NEXT_PUBLIC_*).
 */

export function getPublicSiteUrl(): string {
  return process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:4000';
}
