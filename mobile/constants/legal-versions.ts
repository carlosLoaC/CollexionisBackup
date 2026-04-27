/**
 * Mobile mirror of web/src/lib/legal-versions.ts.
 *
 * Must be kept in sync with the canonical source in web. Mobile references
 * these values when:
 *  - persisting consent during signup (POST /auth/gdpr/consents/:type)
 *  - prompting for re-acceptance when a user's stored consent version is
 *    older than the current published version
 *  - deep-linking the user to the web legal pages
 *
 * Do NOT translate these values at runtime via i18n — they are legal
 * identifiers (semver + ISO date), not UI copy.
 */

export type LegalDocumentId =
  | 'TERMS'
  | 'PRIVACY'
  | 'COOKIES'
  | 'DMCA'
  | 'COMMUNITY'
  | 'MARKETPLACE'
  | 'ECONOMY'
  | 'ACCOUNT_DELETION';

export type LegalConsentType = 'TERMS' | 'PRIVACY' | 'MARKETING' | 'COOKIES';

export const LEGAL_BASE_URL = 'https://www.collexionis.com';

export interface LegalDocumentVersion {
  readonly id: LegalDocumentId;
  readonly version: string;
  readonly effectiveDate: string;
  readonly url: string;
  readonly consentType?: LegalConsentType;
}

export const LEGAL_VERSIONS: Readonly<Record<LegalDocumentId, LegalDocumentVersion>> = Object.freeze({
  TERMS: {
    id: 'TERMS',
    version: '1.0.0',
    effectiveDate: '2026-04-22',
    url: `${LEGAL_BASE_URL}/legal/terms`,
    consentType: 'TERMS',
  },
  PRIVACY: {
    id: 'PRIVACY',
    version: '1.0.0',
    effectiveDate: '2026-04-22',
    url: `${LEGAL_BASE_URL}/privacy`,
    consentType: 'PRIVACY',
  },
  COOKIES: {
    id: 'COOKIES',
    version: '1.0.0',
    effectiveDate: '2026-04-22',
    url: `${LEGAL_BASE_URL}/legal/cookies`,
    consentType: 'COOKIES',
  },
  DMCA: {
    id: 'DMCA',
    version: '1.0.0',
    effectiveDate: '2026-04-22',
    url: `${LEGAL_BASE_URL}/legal/dmca`,
  },
  COMMUNITY: {
    id: 'COMMUNITY',
    version: '1.0.0',
    effectiveDate: '2026-04-22',
    url: `${LEGAL_BASE_URL}/legal/community`,
  },
  MARKETPLACE: {
    id: 'MARKETPLACE',
    version: '1.0.0',
    effectiveDate: '2026-04-22',
    url: `${LEGAL_BASE_URL}/legal/marketplace`,
  },
  ECONOMY: {
    id: 'ECONOMY',
    version: '1.0.0',
    effectiveDate: '2026-04-22',
    url: `${LEGAL_BASE_URL}/legal/economy`,
  },
  ACCOUNT_DELETION: {
    id: 'ACCOUNT_DELETION',
    version: '1.0.0',
    effectiveDate: '2026-04-22',
    url: `${LEGAL_BASE_URL}/account-deletion`,
  },
});

export function getLegalVersion(id: LegalDocumentId): LegalDocumentVersion {
  return LEGAL_VERSIONS[id];
}
