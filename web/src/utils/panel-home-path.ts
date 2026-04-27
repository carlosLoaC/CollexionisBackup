import { getBetaRedirectPathByRole } from './auth-utils';

const ROLE_SEGMENTS = new Set(['Collector', 'Seller', 'Commerce', 'Company', 'System']);

interface ResolvePanelHomePathParams {
  pathname?: string;
  role?: string;
  type?: string;
}

export function resolvePanelHomePath({ pathname, role, type }: ResolvePanelHomePathParams): string {
  const pathParts = (pathname || '').split('/').filter(Boolean);
  // Support both old /beta/[Role]/... and new /[Role]/... structures
  const roleFromPath = pathParts[0] === 'beta' ? pathParts[1] : pathParts[0];

  if (roleFromPath && ROLE_SEGMENTS.has(roleFromPath)) {
    return `/${roleFromPath}`;
  }

  const roleCandidate = (role || type || '').toUpperCase();
  return getBetaRedirectPathByRole(roleCandidate);
}
