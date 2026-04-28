/**
 * Canonical registry of legal documents.
 *
 * Collexionis is launching for the first time — every document is v1.0.0 and
 * shares a single effective date. There is no legacy history to honour yet.
 *
 * The `version` field remains in the registry because the User Consent audit
 * table (GDPR Art. 7, LGPD Art. 8 §1º, Ley 1581/2012 Art. 9, Play User Data
 * policy) requires recording which version a user accepted. Future material
 * updates will bump this value; the public surface does NOT display the
 * version — it is an internal audit artefact only.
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

export interface LegalDocumentVersion {
  readonly id: LegalDocumentId;
  readonly version: string;
  readonly effectiveDate: string; // ISO-8601 date (YYYY-MM-DD)
  readonly humanDate: {
    readonly es: string;
    readonly en: string;
    readonly pt: string;
  };
  readonly url: string;
  readonly title: {
    readonly es: string;
    readonly en: string;
    readonly pt: string;
  };
  /** Consent type persisted in UserConsent table (subset of LegalDocumentId). */
  readonly consentType?: 'TERMS' | 'PRIVACY' | 'MARKETING' | 'COOKIES';
}

/**
 * Global base URL used when generating absolute references (email templates,
 * OAuth redirects, mobile deep links). Kept here so there is a single place to
 * switch staging/production.
 */
export const LEGAL_BASE_URL = 'https://www.collexionis.com';

export const LEGAL_VERSIONS: Readonly<Record<LegalDocumentId, LegalDocumentVersion>> = Object.freeze({
  TERMS: {
    id: 'TERMS',
    version: '1.0.0',
    effectiveDate: '2026-04-22',
    humanDate: {
      es: '22 de abril de 2026',
      en: 'April 22, 2026',
      pt: '22 de abril de 2026',
    },
    url: `${LEGAL_BASE_URL}/legal/terminos`,
    title: {
      es: 'Términos y Condiciones',
      en: 'Terms of Service',
      pt: 'Termos de Serviço',
    },
    consentType: 'TERMS',
  },
  PRIVACY: {
    id: 'PRIVACY',
    version: '1.0.0',
    effectiveDate: '2026-04-22',
    humanDate: {
      es: '22 de abril de 2026',
      en: 'April 22, 2026',
      pt: '22 de abril de 2026',
    },
    url: `${LEGAL_BASE_URL}/legal/privacy`,
    title: {
      es: 'Política de Privacidad',
      en: 'Privacy Policy',
      pt: 'Política de Privacidade',
    },
    consentType: 'PRIVACY',
  },
  COOKIES: {
    id: 'COOKIES',
    version: '1.0.0',
    effectiveDate: '2026-04-22',
    humanDate: {
      es: '22 de abril de 2026',
      en: 'April 22, 2026',
      pt: '22 de abril de 2026',
    },
    url: `${LEGAL_BASE_URL}/legal/cookies`,
    title: {
      es: 'Política de Cookies',
      en: 'Cookie Policy',
      pt: 'Política de Cookies',
    },
    consentType: 'COOKIES',
  },
  DMCA: {
    id: 'DMCA',
    version: '1.0.0',
    effectiveDate: '2026-04-22',
    humanDate: {
      es: '22 de abril de 2026',
      en: 'April 22, 2026',
      pt: '22 de abril de 2026',
    },
    url: `${LEGAL_BASE_URL}/legal/dmca`,
    title: {
      es: 'Política de Propiedad Intelectual y DMCA',
      en: 'Intellectual Property and DMCA Policy',
      pt: 'Política de Propriedade Intelectual e DMCA',
    },
  },
  COMMUNITY: {
    id: 'COMMUNITY',
    version: '1.0.0',
    effectiveDate: '2026-04-22',
    humanDate: {
      es: '22 de abril de 2026',
      en: 'April 22, 2026',
      pt: '22 de abril de 2026',
    },
    url: `${LEGAL_BASE_URL}/legal/community`,
    title: {
      es: 'Normas de Comunidad',
      en: 'Community Guidelines',
      pt: 'Diretrizes da Comunidade',
    },
  },
  MARKETPLACE: {
    id: 'MARKETPLACE',
    version: '1.0.0',
    effectiveDate: '2026-04-22',
    humanDate: {
      es: '22 de abril de 2026',
      en: 'April 22, 2026',
      pt: '22 de abril de 2026',
    },
    url: `${LEGAL_BASE_URL}/legal/marketplace`,
    title: {
      es: 'Términos del Marketplace',
      en: 'Marketplace Terms',
      pt: 'Termos do Marketplace',
    },
  },
  ECONOMY: {
    id: 'ECONOMY',
    version: '1.0.0',
    effectiveDate: '2026-04-22',
    humanDate: {
      es: '22 de abril de 2026',
      en: 'April 22, 2026',
      pt: '22 de abril de 2026',
    },
    url: `${LEGAL_BASE_URL}/legal/economy`,
    title: {
      es: 'Política de Economía y Tokens',
      en: 'Economy & Tokens Policy',
      pt: 'Política de Economia e Tokens',
    },
  },
  ACCOUNT_DELETION: {
    id: 'ACCOUNT_DELETION',
    version: '1.0.0',
    effectiveDate: '2026-04-22',
    humanDate: {
      es: '22 de abril de 2026',
      en: 'April 22, 2026',
      pt: '22 de abril de 2026',
    },
    url: `${LEGAL_BASE_URL}/legal/account-deletion`,
    title: {
      es: 'Solicitud de Eliminación de Cuenta',
      en: 'Account Deletion Request',
      pt: 'Solicitação de Exclusão de Conta',
    },
  },
});

/**
 * Operator identification. Until Collexionis S.A.S. is constituted, the
 * platform is operated by a natural person responsible under Colombian law
 * (Ley 1581/2012 Art. 3 literal e) with authority to assign these terms to a
 * legal successor entity once incorporated (see Terms §Cesión).
 *
 * REPLACE the placeholders below with the operator's real details BEFORE
 * production launch. The consent audit chain relies on this block being
 * accurate at the moment a user signs up.
 */
export const LEGAL_OPERATOR = Object.freeze({
  legalName: 'Carlos Mario Loaiza Cifuentes',
  legalId: 'C.C. 1.004.690.163',
  country: 'Colombia',
  city: 'Cali, Colombia',
  brandName: 'Collexionis',
  futureEntityPlaceholder: 'Collexionis S.A.S. (en constitución)',
  contact: {
    legal: 'legal@collexionis.com',
    privacy: 'privacy@collexionis.com',
    dmca: 'dmca@collexionis.com',
    abuse: 'abuse@collexionis.com',
    support: 'support@collexionis.com',
    fallback: 'support@collexionis.com',
  },
} as const);

/**
 * Convenience accessor used by legal page components and mobile consent flows.
 */
export function getLegalVersion(id: LegalDocumentId): LegalDocumentVersion {
  return LEGAL_VERSIONS[id];
}
