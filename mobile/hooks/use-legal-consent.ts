import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import { authApi } from '@collexionis/lib';
import { LEGAL_VERSIONS, type LegalDocumentId } from '@/constants/legal-versions';

/**
 * Local evidentiary cache of the legal document versions the user has accepted
 * on this device. This is a UX aid — the authoritative consent record lives in
 * the backend `UserConsent` table, written via authApi.recordConsent().
 *
 * When the canonical version in LEGAL_VERSIONS is newer than the locally
 * stored version, we surface a "please re-accept" banner so the user can
 * re-confirm from Settings > Legal without having to sign out and sign in.
 *
 * Anchors:
 *  - GDPR Art. 7(3): withdrawal and re-consent must be as easy as giving consent.
 *  - LGPD Art. 8 §5: update of purposes requires new consent.
 *  - Play Store User Data policy: material changes require re-consent.
 */

const STORAGE_PREFIX = '@legal_consent_v1:';

/** Document ids that require user consent (subset of LegalDocumentId). */
export type ConsentableDocumentId = Extract<LegalDocumentId, 'TERMS' | 'PRIVACY' | 'COOKIES'>;

const CONSENTABLE_IDS: readonly ConsentableDocumentId[] = ['TERMS', 'PRIVACY', 'COOKIES'] as const;

function storageKey(id: ConsentableDocumentId): string {
	return `${STORAGE_PREFIX}${id}`;
}

export async function markConsentAccepted(id: ConsentableDocumentId, version: string): Promise<void> {
	try {
		await AsyncStorage.setItem(storageKey(id), version);
	} catch {
		// Non-blocking: the backend record is authoritative.
	}
}

export async function readAcceptedVersion(id: ConsentableDocumentId): Promise<string | null> {
	try {
		return await AsyncStorage.getItem(storageKey(id));
	} catch {
		return null;
	}
}

/** Simple semver (major.minor.patch) compare. Returns a > b as positive. */
export function compareVersions(a: string, b: string): number {
	const pa = a.split('.').map((p) => Number.parseInt(p, 10) || 0);
	const pb = b.split('.').map((p) => Number.parseInt(p, 10) || 0);
	const len = Math.max(pa.length, pb.length);
	for (let i = 0; i < len; i += 1) {
		const av = pa[i] ?? 0;
		const bv = pb[i] ?? 0;
		if (av !== bv) return av - bv;
	}
	return 0;
}

export interface LegalConsentStatus {
	id: ConsentableDocumentId;
	currentVersion: string;
	acceptedVersion: string | null;
	needsReAccept: boolean;
}

export function useLegalConsentStatus() {
	const [statuses, setStatuses] = useState<LegalConsentStatus[]>([]);
	const [loading, setLoading] = useState(true);

	const refresh = useCallback(async () => {
		setLoading(true);
		const results = await Promise.all(
			CONSENTABLE_IDS.map(async (id) => {
				const currentVersion = LEGAL_VERSIONS[id].version;
				const acceptedVersion = await readAcceptedVersion(id);
				const needsReAccept = acceptedVersion !== null && compareVersions(currentVersion, acceptedVersion) > 0;
				return { id, currentVersion, acceptedVersion, needsReAccept } satisfies LegalConsentStatus;
			}),
		);
		setStatuses(results);
		setLoading(false);
	}, []);

	useEffect(() => {
		void refresh();
	}, [refresh]);

	const reAccept = useCallback(
		async (id: ConsentableDocumentId) => {
			const doc = LEGAL_VERSIONS[id];
			try {
				await markConsentAccepted(id, doc.version);
				await refresh();
				return { success: true as const };
			} catch (err) {
				return { success: false as const, error: (err as Error)?.message || 'unknown' };
			}
		},
		[refresh],
	);

	return { statuses, loading, refresh, reAccept };
}
