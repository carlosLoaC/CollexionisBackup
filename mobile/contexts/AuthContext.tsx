import {
    API_URLS,
    authApi,
    profileApi,
    Role,
    ROLE_LABELS,
    setActorIdProvider,
    setApiUrls,
    setAuthTokenProvider,
} from '@collexionis/lib';
import { isAlreadyExistsError } from '@collexionis/lib/utils';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ROLE_PERMISSIONS } from '@/constants/rolePermissions';
import Constants from 'expo-constants';
import React, { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { InteractionManager, Platform } from 'react-native';
import { startLiveLocationSync, stopLiveLocationSync } from '../utils/location-sync';
import { detectDefaultCurrency, detectDeviceLanguageCode, detectDeviceRegionCode } from '../utils/locale-currency';
import { clearAuthToken, getAuthToken, setAuthToken } from '../utils/token-storage';
import { analytics } from '../utils/analytics';
import { tryClaimPioneer } from '../utils/pioneer-claim';

interface User {
	id: string;
	authUserId: string;
	actorId: string;
	email: string;
	emailConfirmed: boolean;
	role: Role;
	displayRole: string;
	// Org member context (null for pure individual accounts)
	organizationId?: string | null;
	membershipRole?: string | null;
}

interface AuthContextType {
	user: User | null;
	authUserId: string | null;
	actorId: string | null;
	/** Populated when user belongs to an organization */
	organizationId: string | null;
	/** Membership role within the organization, e.g. OWNER, MANAGER, STAFF */
	membershipRole: string | null;
	loading: boolean;
	login: (email: string, password: string, rememberMe?: boolean) => Promise<{ success: boolean; error?: string }>;
	setRememberSession: (remember: boolean) => Promise<void>;
	logout: () => Promise<{ success: boolean; error?: string }>;
	createAccount: (email: string, password: string, username?: string, displayName?: string) => Promise<{ success: boolean; error?: string }>;
	verifyAccount: (email: string) => Promise<{ success: boolean; error?: string }>;
	/** Verifies email code. If backend returns a session (auto-login path), user state is set directly. */
	verifyAccountWithCode: (email: string, code: string, isOrgMember?: boolean) => Promise<{ success: boolean; autoLoggedIn?: boolean; error?: string }>;
	changePassword: (currentPassword: string, newPassword: string) => Promise<{ success: boolean; error?: string }>;
	deleteAccount: (deep?: boolean) => Promise<{ success: boolean; error?: string }>;
	recoverPassword: (email: string) => Promise<{ success: boolean; error?: string }>;
	verifyPasswordResetCode: (email: string, code: string) => Promise<{ success: boolean; error?: string }>;
	resetPasswordWithCode: (email: string, code: string, newPassword: string) => Promise<{ success: boolean; error?: string }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const USER_KEY = '@auth_user';
const REMEMBER_KEY = '@remember_session';

let runtimeAccessToken: string | null = null;
let runtimeActorId: string | null = null;
let runtimeUser: User | null = null;

const APP_ROLES = new Set<Role>(Object.values(Role) as Role[]);
// Module-level constant — reading env at import time is safe and avoids spurious
// useEffect re-runs that would occur if this were declared inside the provider body.
const AUTH_DEBUG = process.env.EXPO_PUBLIC_AUTH_DEBUG === '1';

function normalizeRole(value: unknown): Role {
	if (typeof value === 'string' && APP_ROLES.has(value as Role)) {
		return value as Role;
	}
	return Role.COLLECTOR;
}

function normalizeStoredUser(raw: unknown): User | null {
	if (!raw || typeof raw !== 'object') return null;
	const candidate = raw as Partial<User>;
	const authUserId = String(candidate.authUserId || candidate.id || '').trim();
	if (!authUserId) return null;

	const actorId = String(candidate.actorId || '').trim();
	if (!actorId) return null;
	const email = String(candidate.email || '').trim();
	const role = normalizeRole(candidate.role);

	return {
		id: authUserId,
		authUserId,
		actorId,
		email,
		emailConfirmed: Boolean(candidate.emailConfirmed),
		role,
		displayRole: ROLE_LABELS[role],
		organizationId: candidate.organizationId ?? null,
		membershipRole: candidate.membershipRole ?? null,
	};
}

type ActorMembershipLike = {
	organizationActorId?: string | null;
	role?: string | null;
};

const getFirstActorMembership = (value: unknown): ActorMembershipLike | null => {
	if (!Array.isArray(value) || value.length === 0) return null;
	const candidate = value[0];
	if (!candidate || typeof candidate !== 'object') return null;
	const membership = candidate as Record<string, unknown>;
	return {
		organizationActorId:
			typeof membership.organizationActorId === 'string' ? membership.organizationActorId : null,
		role: typeof membership.role === 'string' ? membership.role : null,
	};
};

export const AuthProvider = ({ children }: { children: ReactNode }) => {
	const [user, setUser] = useState<User | null>(null);
	const [loading, setLoading] = useState<boolean>(true); // Start with loading true
	const authUserId = user?.authUserId || user?.id || null;
	const actorId = user?.actorId || null;
	const organizationId = user?.organizationId || null;
	const membershipRole = user?.membershipRole || null;

	const clearRuntimeSession = () => {
		runtimeAccessToken = null;
		runtimeActorId = null;
		runtimeUser = null;
		setUser(null);
	};

	const applyRuntimeSession = (nextUser: User, accessToken: string) => {
		runtimeAccessToken = accessToken;
		runtimeActorId = nextUser.actorId || null;
		runtimeUser = nextUser;
		setUser(nextUser);
	};

	const clearPersistedSession = async () => {
		await clearAuthToken();
		await AsyncStorage.removeItem(USER_KEY);
		// Drop any queued mutations bound to the prior actor. Replaying them
		// under a new session would 403 forever and burn battery/bandwidth.
		try {
			const { purgeOutbox } = await import('../utils/mutation-outbox');
			await purgeOutbox();
		} catch { /* noop */ }
	};

	const resolveActorIdFromAuthContext = async (): Promise<string | null> => {
		try {
			const context = await authApi.getContext();
			const actorFromContext = String(context?.actorId || context?.personal?.actorId || context?.organization?.actorId || '').trim();
			return actorFromContext || null;
		} catch {
			return null;
		}
	};

	/**
	 * Seed locale-derived defaults (currency, language, country) into the user's
	 * profile settings the FIRST time we see this account. Idempotent: if the
	 * user already has explicit `preferredCurrency`, this is a no-op. Failures
	 * are swallowed — this is best-effort polish, not a login blocker.
	 *
	 * Bare-USD heuristic: the Prisma schema applies a hard default of "USD" when
	 * a UserSettings row is auto-created. If the row carries that default and we
	 * haven't yet recorded an explicit currency choice for this user (tracked via
	 * AsyncStorage so we don't fight the user), we treat it as unset and seed
	 * once from the device locale. Saving the settings screen marks the flag so
	 * later logins never override an explicit user choice.
	 *
	 * One-shot guard: the master flag `@locale_seeded:<authUserId>` short-
	 * circuits ALL seeding (currency, language, country) after the first
	 * successful pass. Without this, every login was firing 2 PATCHes
	 * (`/individual/{id}` + `/individual/{id}/settings`) because the
	 * server response of `getProfileByAuthUserId` doesn't always echo back
	 * `userSettings.language` or `countryCode` in the same shape we wrote
	 * them, leaving `needsLanguage`/`needsCountry` permanently true. The
	 * user owns explicit changes via the Preferences screen; we should
	 * never re-seed defaults on top.
	 */
	const seedLocaleDefaultsIntoProfile = async (authUserId: string): Promise<void> => {
		const masterSeededFlag = await AsyncStorage.getItem(`@locale_seeded:${authUserId}`).catch(() => null);
		if (masterSeededFlag) return;

		const profile = await profileApi.getProfileByAuthUserId(authUserId).catch(() => null);
		if (!profile?.id) return;

		const currentCurrency = String((profile as any)?.userSettings?.preferredCurrency || '').trim().toUpperCase();
		const detectedCurrency = detectDefaultCurrency();
		const detectedLanguage = detectDeviceLanguageCode();
		const detectedRegion = detectDeviceRegionCode();

		const currencySeededFlag = await AsyncStorage.getItem(`@currency_seeded:${authUserId}`).catch(() => null);
		const currentLooksLikeDbDefault =
			currentCurrency === 'USD' && Boolean(detectedCurrency) && detectedCurrency !== 'USD';
		const needsCurrency = !currentCurrency || (!currencySeededFlag && currentLooksLikeDbDefault);
		const needsLanguage = !String((profile as any)?.userSettings?.language || '').trim();
		const needsCountry = !String((profile as any)?.countryCode || '').trim();

		if (!needsCurrency && !needsLanguage && !needsCountry) {
			// Profile already coherent — mark seeded so we never round-trip
			// these PATCHes again on future logins.
			await AsyncStorage.setItem(`@locale_seeded:${authUserId}`, '1').catch(() => null);
			return;
		}

		try {
			if (needsCountry && detectedRegion) {
				await profileApi.updateProfile(profile.id, { countryCode: detectedRegion }).catch(() => null);
			}

			const settingsPayload: Record<string, unknown> = {};
			if (needsCurrency) settingsPayload.preferredCurrency = detectedCurrency;
			if (needsLanguage && detectedLanguage) settingsPayload.language = detectedLanguage;
			if (Object.keys(settingsPayload).length > 0) {
				if ((profile as any)?.userSettings?.id) {
					await profileApi.updateProfileSettings(profile.id, settingsPayload as any);
				} else {
					await profileApi.createProfileSettings(profile.id, settingsPayload as any);
				}
			}

			if (needsCurrency) {
				await AsyncStorage.setItem(`@currency_seeded:${authUserId}`, '1').catch(() => null);
			}
			// Master flag: regardless of which fields we patched, we made
			// the one-time defaults pass for this account. Later changes
			// happen via the Preferences screen, never via this seed.
			await AsyncStorage.setItem(`@locale_seeded:${authUserId}`, '1').catch(() => null);
		} catch {
			// best-effort
		}
	};

	useEffect(() => {
		let disposed = false;
		let timeoutId: ReturnType<typeof setTimeout> | null = null;
		let interactionHandle: { cancel?: () => void } | null = null;
		if (!user?.id) {
			void stopLiveLocationSync();
			return;
		}

		interactionHandle = InteractionManager.runAfterInteractions(() => {
			timeoutId = setTimeout(() => {
				if (disposed) return;
				void startLiveLocationSync(user.authUserId || user.id).catch(() => null);
			}, 600);
		});

		return () => {
			if (disposed) return;
			disposed = true;
			if (timeoutId) {
				clearTimeout(timeoutId);
				timeoutId = null;
			}
			interactionHandle?.cancel?.();
			void stopLiveLocationSync();
		};
	}, [user?.id]);

	useEffect(() => {
		if (!user?.authUserId || user?.actorId) return;

		let cancelled = false;

		void (async () => {
			const actorFromAuthContext = await resolveActorIdFromAuthContext();
			const resolvedActorId = actorFromAuthContext;
			if (cancelled || !resolvedActorId) return;

			runtimeActorId = resolvedActorId;
			setUser((prev) => {
				if (!prev) return prev;
				if (prev.actorId === resolvedActorId) return prev;
				const next = { ...prev, actorId: resolvedActorId };
				runtimeUser = next;
				return next;
			});

			if (AUTH_DEBUG) {
				console.log('[AuthContext:hydrate-actor]', {
					authUserId: user.authUserId,
					resolvedActorId,
					actorSource: actorFromAuthContext ? 'auth-context' : 'profile-fallback',
				});
			}
		})();

		return () => {
			cancelled = true;
		};
	}, [user?.actorId, user?.authUserId]);

	useEffect(() => {
		const useRemoteServicesInDev = process.env.EXPO_PUBLIC_USE_REMOTE_SERVICES === '1';
		// In dev, derive host from Expo to reach local services when env vars are missing.
		const isDevRuntime = typeof __DEV__ !== 'undefined' ? __DEV__ : process.env.NODE_ENV === 'development';
		const explicitDevHostRaw = String(process.env.EXPO_PUBLIC_DEV_HOST || '').trim();
		const explicitDevHost = explicitDevHostRaw ? explicitDevHostRaw.replace(/^https?:\/\//i, '').split(':')[0] : null;
		const devHostUri = isDevRuntime
			? explicitDevHost ||
				Constants.expoConfig?.hostUri ||
				(Constants as any)?.expoGoConfig?.debuggerHost ||
				(Constants as any)?.manifest?.debuggerHost ||
				null
			: null;
		const devHost = devHostUri ? String(devHostUri).split(':')[0] : null;
		const normalizedDevHost =
			devHost === 'localhost' || devHost === '127.0.0.1'
				? Platform.OS === 'android'
					? '10.0.2.2'
					: devHost
				: devHost;
		const devBaseUrl = normalizedDevHost ? `http://${normalizedDevHost}` : null;
		const devUrls = devBaseUrl
			? {
				auth: `${devBaseUrl}:3000`,
				storage: `${devBaseUrl}:3001`,
				profile: `${devBaseUrl}:3003`,
				wiki: `${devBaseUrl}:3004`,
				governance: `${devBaseUrl}:3005`,
				search: `${devBaseUrl}:3006`,
				inventory: `${devBaseUrl}:3007`,
				trading: `${devBaseUrl}:3008`,
				social: `${devBaseUrl}:3009`,
				notifications: `${devBaseUrl}:3010`,
				content: `${devBaseUrl}:3011`,
				automatics: `${devBaseUrl}:3012`,
				billing: `${devBaseUrl}:3013`,
				ads: `${devBaseUrl}:3014`,
			}
			: {};
		const renderUrls = {
			auth: API_URLS.auth,
			storage: API_URLS.storage,
			profile: API_URLS.profile,
			wiki: API_URLS.wiki,
			governance: API_URLS.governance,
			search: API_URLS.search,
			inventory: API_URLS.inventory,
			trading: API_URLS.trading,
			social: API_URLS.social,
			notifications: API_URLS.notifications,
			content: API_URLS.content,
			automatics: API_URLS.automatics,
			billing: API_URLS.billing,
			ads: API_URLS.ads,
		};
		const pickServiceUrl = (envValue: string | undefined, localValue: string | undefined, renderValue: string) => {
			if (isDevRuntime && !useRemoteServicesInDev) {
				// Prefer runtime-detected local host to avoid stale .env.dev IP values.
				if (localValue) return localValue;
				if (envValue && !/onrender\.com/i.test(envValue)) return envValue;
				return renderValue;
			}
			return envValue || localValue || renderValue;
		};
		const apiOverrides = {
			auth: pickServiceUrl(process.env.EXPO_PUBLIC_AUTH_API, devUrls.auth, renderUrls.auth),
			storage: pickServiceUrl(process.env.EXPO_PUBLIC_STORAGE_API, devUrls.storage, renderUrls.storage),
			profile: pickServiceUrl(process.env.EXPO_PUBLIC_PROFILE_API, devUrls.profile, renderUrls.profile),
			wiki: pickServiceUrl(process.env.EXPO_PUBLIC_WIKI_API, devUrls.wiki, renderUrls.wiki),
			governance: pickServiceUrl(process.env.EXPO_PUBLIC_GOVERNANCE_API, devUrls.governance, renderUrls.governance),
			search: pickServiceUrl(process.env.EXPO_PUBLIC_SEARCH_API, devUrls.search, renderUrls.search),
			inventory: pickServiceUrl(process.env.EXPO_PUBLIC_INVENTORY_API, devUrls.inventory, renderUrls.inventory),
			trading: pickServiceUrl(process.env.EXPO_PUBLIC_TRADING_API, devUrls.trading, renderUrls.trading),
			social: pickServiceUrl(process.env.EXPO_PUBLIC_SOCIAL_API, devUrls.social, renderUrls.social),
			notifications: pickServiceUrl(
				process.env.EXPO_PUBLIC_NOTIFICATIONS_API,
				devUrls.notifications,
				renderUrls.notifications
			),
			content: pickServiceUrl(process.env.EXPO_PUBLIC_CONTENT_API, devUrls.content, renderUrls.content),
			automatics: pickServiceUrl(process.env.EXPO_PUBLIC_AUTOMATICS_API, devUrls.automatics, renderUrls.automatics),
			billing: pickServiceUrl(process.env.EXPO_PUBLIC_BILLING_API, devUrls.billing, renderUrls.billing),
			ads: pickServiceUrl(process.env.EXPO_PUBLIC_ADS_API, devUrls.ads, renderUrls.ads),
		};
		const normalizeReleaseUrl = (value: string | undefined, fallback: string) => {
			if (!value) return fallback;
			const lower = value.toLowerCase();
			if (lower.includes('localhost') || lower.includes('127.0.0.1') || lower.startsWith('http://')) {
				return fallback;
			}
			return value;
		};
		const releaseSafeOverrides = isDevRuntime
			? apiOverrides
			: {
				auth: normalizeReleaseUrl(apiOverrides.auth, renderUrls.auth),
				storage: normalizeReleaseUrl(apiOverrides.storage, renderUrls.storage),
				profile: normalizeReleaseUrl(apiOverrides.profile, renderUrls.profile),
				wiki: normalizeReleaseUrl(apiOverrides.wiki, renderUrls.wiki),
				governance: normalizeReleaseUrl(apiOverrides.governance, renderUrls.governance),
				search: normalizeReleaseUrl(apiOverrides.search, renderUrls.search),
				inventory: normalizeReleaseUrl(apiOverrides.inventory, renderUrls.inventory),
				trading: normalizeReleaseUrl(apiOverrides.trading, renderUrls.trading),
				social: normalizeReleaseUrl(apiOverrides.social, renderUrls.social),
				notifications: normalizeReleaseUrl(apiOverrides.notifications, renderUrls.notifications),
				content: normalizeReleaseUrl(apiOverrides.content, renderUrls.content),
				automatics: normalizeReleaseUrl(apiOverrides.automatics, renderUrls.automatics),
				billing: normalizeReleaseUrl(apiOverrides.billing, renderUrls.billing),
				ads: normalizeReleaseUrl(apiOverrides.ads, renderUrls.ads),
			};
		// Never log endpoints in production; in dev, avoid noisy logs unless debugging.
		const sanitizedOverrides = Object.fromEntries(
			Object.entries(releaseSafeOverrides).filter(([, value]) => typeof value === 'string' && value.length > 0)
		) as Partial<typeof API_URLS>;
		if (AUTH_DEBUG) {
			const authBase = sanitizedOverrides.auth || API_URLS.auth;
			console.log(
				`[AuthDebug] authBase=${authBase} nodeEnv=${process.env.NODE_ENV} dev=${isDevRuntime} remoteInDev=${useRemoteServicesInDev}`
			);
		}
		setApiUrls(sanitizedOverrides);
		// Never fall back to persistent storage: a missing runtime token means the session
		// ended (app closed without remember-me, or logout). Returning null forces the SDK
		// to treat the request as unauthenticated instead of silently replaying a stale /
		// expired token from storage and producing confusing 401 cascades.
		setAuthTokenProvider(async () => runtimeAccessToken);
		setActorIdProvider(() => runtimeActorId);

		const loadCachedUser = async () => {
			try {
				// If provider remounts during the same app runtime, keep in-memory auth state.
				if (runtimeUser && runtimeAccessToken) {
					setUser(runtimeUser);
					return;
				}

				// Session restoration is now UNCONDITIONAL (modern UX standard):
				// the session is kept until the user explicitly logs out OR the
				// backend invalidates the token. The legacy REMEMBER_KEY gate is
				// intentionally bypassed — it caused silent session loss every
				// time Android evicted the JS process while the app was
				// backgrounded (which is routine OS behaviour on low-RAM
				// devices and after extended background time). Keeping users
				// signed in protects D1 retention which is a Phase 3 KPI.
				const [storedToken, storedUserRaw] = await Promise.all([
					getAuthToken(),
					AsyncStorage.getItem(USER_KEY),
				]);

				if (!storedToken) {
					// No token persisted → genuine logged-out state. Make sure
					// USER_KEY isn't dangling (could happen after a partial wipe).
					if (storedUserRaw) {
						await AsyncStorage.removeItem(USER_KEY);
					}
					clearRuntimeSession();
					return;
				}

				runtimeAccessToken = storedToken;

				let restoredUser: User | null = null;
				if (storedUserRaw) {
					try {
						restoredUser = normalizeStoredUser(JSON.parse(storedUserRaw));
					} catch {
						restoredUser = null;
					}
				}

				if (!restoredUser) {
					try {
						const context = await authApi.getContext();
						const currentUser = await authApi.getCurrentUser().catch(() => null);
						const authUserId = String(context?.authUserId || currentUser?.id || '').trim();
						const actorIdFromContext = String(
							context?.actorId || context?.personal?.actorId || context?.organization?.actorId || ''
						).trim();
						const actorId = actorIdFromContext || await resolveActorIdFromAuthContext();
						if (!authUserId || !actorId) {
							throw new Error('invalid_cached_context');
						}

						const role = normalizeRole(context?.personal?.role || context?.organization?.role || Role.COLLECTOR);
						restoredUser = {
							id: authUserId,
							authUserId,
							actorId,
							email: currentUser?.email || '',
							emailConfirmed: !!currentUser?.email_confirmed_at,
							role,
							displayRole: ROLE_LABELS[role],
							organizationId: context?.organization?.organizationId || null,
							membershipRole: context?.organization?.role || null,
						};
					} catch {
						clearRuntimeSession();
						await clearPersistedSession();
						return;
					}
				} else {
					// We had a cached user blob AND a token. Before trusting them,
					// validate the token against the auth service: if it has
					// expired or been revoked server-side, every subsequent API
					// call would silently 401 (empty feed, empty inventory, no
					// notifications) without ever bouncing the user back to the
					// login screen. Validating once at boot turns that silent
					// broken state into an explicit "session expired" sign-out.
					try {
						const context = await authApi.getContext();
						const validAuthUserId = String(context?.authUserId || '').trim();
						if (!validAuthUserId) {
							throw new Error('session_invalid');
						}
					} catch {
						clearRuntimeSession();
						await clearPersistedSession();
						await AsyncStorage.multiRemove([REMEMBER_KEY, USER_KEY]).catch(() => null);
						return;
					}
				}

				applyRuntimeSession(restoredUser, storedToken);

				if (AUTH_DEBUG) {
					console.log('[AuthContext:restore-session]', {
						authUserId: restoredUser.authUserId,
						actorId: restoredUser.actorId || null,
						hasToken: true,
					});
				}
			} catch {
				clearRuntimeSession();
			} finally {
				setLoading(false);
			}
		};

		// Call loadCachedUser and wait for it to complete before effect ends
		void (async () => {
			await loadCachedUser();
		})();

		return () => {
			setAuthTokenProvider(async () => null);
			setActorIdProvider(() => null);
		};
	}, []);

	const setRememberSession = async (remember: boolean): Promise<void> => {
		// Vestigial API — the session is now always persisted (see login()).
		// We keep the writer for backwards compatibility but it no longer
		// affects whether the session survives app restarts. The flag is
		// still useful as a hint for the biometric convenience layer.
		await AsyncStorage.setItem(REMEMBER_KEY, remember ? 'true' : 'false');
	};

	const login = async (email: string, password: string, _rememberMe: boolean = false) => {
		setLoading(true);
		try {
			const normalizedEmail = email.replace(/[\u200B-\u200D\uFEFF]/g, '').trim().toLowerCase();
			const rawPassword = password;
			const trimmedPassword = rawPassword.trim();
			const noInvisiblePassword = rawPassword.replace(/[\u200B-\u200D\uFEFF]/g, '');
			const normalizedPassword = noInvisiblePassword.normalize('NFKC');
			const passwordCandidates = Array.from(
				new Set([rawPassword, trimmedPassword, noInvisiblePassword, normalizedPassword].filter((candidate) => candidate.length > 0))
			);

			let context: any;
			let lastError: any;
			for (let index = 0; index < passwordCandidates.length; index += 1) {
				const candidate = passwordCandidates[index];
				try {
					context = await authApi.login({ email: normalizedEmail, password: candidate });
					lastError = null;
					break;
				} catch (attemptError: any) {
					lastError = attemptError;
					const message = String(attemptError?.message || '');
					const isInvalidCredentials = /invalid login credentials|invalid credentials/i.test(message);
					if (!isInvalidCredentials || index === passwordCandidates.length - 1) {
						throw attemptError;
					}
				}
			}

			if (!context && lastError) {
				throw lastError;
			}
			const role = normalizeRole(context?.personal?.role || context?.organization?.role || Role.COLLECTOR);
			const authUserId = context?.authUserId || context?.session?.user?.id || '';
			const authEmail = context?.session?.user?.email || normalizedEmail;
			const emailConfirmed = !!context?.session?.user?.email_confirmed_at;
			const accessToken = context?.session?.access_token as string | undefined;

			if (!authUserId || !accessToken) {
				setLoading(false);
				return { success: false, error: 'No se pudo obtener sesión' };
			}

			// The auth service already computed the actorId as part of login context.
			// Use it as canonical source; if missing, consult auth context only.
			const actorIdFromContext = String(context?.actorId || context?.personal?.actorId || context?.organization?.actorId || '').trim();
			const resolvedActorId = actorIdFromContext || await resolveActorIdFromAuthContext();
			if (!resolvedActorId) {
				setLoading(false);
				await authApi.logout().catch(() => null);
				clearRuntimeSession();
				await clearPersistedSession();
				return { success: false, error: 'No se pudo obtener actorId canónico de la sesión.' };
			}
			runtimeActorId = resolvedActorId;

			if (process.env.EXPO_PUBLIC_AUTH_DEBUG === '1') {
				console.log('[AuthContext:login]', {
					authUserId,
					resolvedActorId,
					actorSource: actorIdFromContext ? 'login-context' : 'auth-context',
					hasToken: !!accessToken,
				});
			}

			// Extract org membership context if user belongs to an organization
			const loginOrgId = context?.organization?.organizationId || null;
			const loginMemberRole = context?.organization?.role || null;

			const nextUser: User = {
				id: authUserId,
				authUserId,
				actorId: resolvedActorId,
				email: authEmail ?? '',
				emailConfirmed,
				role,
				displayRole: ROLE_LABELS[role],
				organizationId: loginOrgId,
				membershipRole: loginMemberRole,
			};
			applyRuntimeSession(nextUser, accessToken);
			// Access control is local UI-only; no logging.
			void ROLE_PERMISSIONS[role];
			// Session is ALWAYS persisted (modern UX standard: stay logged in
			// until explicit logout). The legacy `_rememberMe` parameter is now
			// vestigial and only kept for backwards compatibility with the
			// login screen's checkbox — it no longer controls token lifecycle.
			await setAuthToken(accessToken);
			await AsyncStorage.setItem(USER_KEY, JSON.stringify(nextUser));
			// Keep REMEMBER_KEY at 'true' so legacy code paths that still consult
			// it (or older app installs migrating forward) behave consistently.
			await AsyncStorage.setItem(REMEMBER_KEY, 'true');
			void _rememberMe;
			// Fire-and-forget: seed locale-derived defaults (currency, language,
			// region) into the user's profile settings the FIRST time we see this
			// account. Subsequent logins will not overwrite an explicit user
			// preference. This eliminates the USD-default footgun for new users
			// outside the US.
			void seedLocaleDefaultsIntoProfile(authUserId).catch(() => null);

			// Analytics + pioneer auto-claim. Both are fire-and-forget and never
			// block the auth path. Pioneer claim is idempotent (local flag +
			// server email unique constraint), so retries on every login are safe.
			analytics.identify(resolvedActorId, { email: authEmail ?? null, role });
			analytics.setUser({
				role,
				organizationId: loginOrgId,
				membershipRole: loginMemberRole,
				emailConfirmed,
			});
			analytics.track('login_succeeded', { role });
			void tryClaimPioneer({ email: authEmail ?? '', source: 'mobile-login' });

			setLoading(false);
			return { success: true };
		} catch (error: any) {
			if (AUTH_DEBUG) {
				console.log('[AuthDebug] loginError', {
					message: error?.message,
					statusCode: error?.statusCode,
					data: error?.data,
				});
			}
			setLoading(false);
			return { success: false, error: error.message || 'Error de conexión' };
		}
	};

	const logout = async (): Promise<{ success: boolean; error?: string }> => {
		setLoading(true);
		try {
			await authApi.logout();
			clearRuntimeSession();
			await clearPersistedSession();
			await AsyncStorage.multiRemove([REMEMBER_KEY, USER_KEY]);
			analytics.track('logout');
			analytics.reset();
			// Local-first inventory state belongs to the actor; on logout it
			// must be cleared so the next user starts from a fresh slate and
			// queued mutations cannot be re-attributed.
			try {
				const { resetInventoryStore } = await import('../stores/inventory');
				resetInventoryStore();
			} catch {
				// Non-fatal: store module failed to load, but session is still
				// invalidated on the server side.
			}
			setLoading(false);
			return { success: true };
		} catch (error: any) {
			clearRuntimeSession();
			await clearPersistedSession();
			await AsyncStorage.multiRemove([REMEMBER_KEY, USER_KEY]);
			try {
				const { resetInventoryStore } = await import('../stores/inventory');
				resetInventoryStore();
			} catch {
				// Non-fatal.
			}
			setLoading(false);
			return { success: false, error: error.message || 'Error de conexión' };
		}
	};

	const createAccount = async (email: string, password: string, username?: string, displayName?: string) => {
		try {
			const normalizedEmail = email.trim().toLowerCase();
			analytics.track('signup_started');
			await authApi.register({
				email: normalizedEmail,
				password,
				...(username && { username }),
				...(displayName && { displayName }),
			});
			analytics.track('signup_completed');
			return { success: true };
		} catch (error: any) {
			// Anti-cold-start: if a previous retry already created the account,
			// the server now answers "already exists" — treat it as success.
			if (isAlreadyExistsError(error)) {
				analytics.track('signup_completed', { idempotent: true });
				return { success: true };
			}
			return { success: false, error: error.message || 'Error de conexión' };
		}
	};

	const verifyAccount = async (email: string) => {
		try {
			await authApi.resendVerificationCode(email.trim().toLowerCase());
			return { success: true };
		} catch (error: any) {
			return { success: false, error: error.message || 'Error de conexión' };
		}
	};

	/**
	 * Verifica el código de email.
	 * Si el backend devuelve una sesión, hace auto-login sin pasar por el formulario de login.
	 * @param isOrgMember - true cuando el usuario fue invitado como miembro de organización
	 */
	const verifyAccountWithCode = async (email: string, code: string, isOrgMember = false) => {
		try {
			const normalizedEmail = email.trim().toLowerCase();
			const trimmedCode = code.trim();

			// isOrgMember uses the org verification endpoint; individual uses the standard one
			const context = isOrgMember
				? await authApi.verifyOrgEmail(normalizedEmail, trimmedCode)
				: await authApi.verifyEmail(normalizedEmail, trimmedCode);
			const firstMembership = getFirstActorMembership(context?.actorMemberships);

			if (AUTH_DEBUG) {
				console.log('[AuthContext:verify-response]', {
					email: normalizedEmail,
					isOrgMember,
					hasSession: !!context?.session,
					hasAccessToken: !!context?.session?.access_token,
					authUserId: context?.authUserId || context?.session?.user?.id || null,
					actorIdFromPayload: context?.actorId || context?.personal?.actorId || context?.organization?.actorId || null,
					hasMemberships: Array.isArray(context?.actorMemberships) ? context.actorMemberships.length : 0,
				});
			}

			// If backend returned a session, auto-login — no manual re-login needed
			const accessToken = context?.session?.access_token as string | undefined;
			let hydrated = false;
			let hydrationFailureReason: string | null = null;
			if (accessToken) {
				const authUserId = String(context?.authUserId || context?.session?.user?.id || '').trim();
				const authEmail = String(context?.session?.user?.email || normalizedEmail || '').trim();
				const emailConfirmed = !!context?.session?.user?.email_confirmed_at;
				const role = normalizeRole(context?.personal?.role || context?.organization?.role || Role.COLLECTOR);

				// CRITICAL: set token first so downstream getContext()/SDK requests are authenticated
				runtimeAccessToken = accessToken;

				const actorIdFromContext = String(context?.actorId || context?.personal?.actorId || context?.organization?.actorId || '').trim();
				const resolvedActorId = actorIdFromContext || await resolveActorIdFromAuthContext();

				if (AUTH_DEBUG) {
					console.log('[AuthContext:verify-resolve-actor]', {
						authUserId,
						actorIdFromContext: actorIdFromContext || null,
						actorIdResolved: resolvedActorId || null,
						resolvedActorId: resolvedActorId || null,
					});
				}

				if (resolvedActorId) {
					const verifyOrgId = context?.organization?.organizationId || firstMembership?.organizationActorId || null;
					const verifyMemberRole = context?.organization?.role || firstMembership?.role || null;

					runtimeActorId = resolvedActorId;

					const nextUser: User = {
						id: authUserId,
						authUserId,
						actorId: resolvedActorId,
						email: authEmail ?? '',
						emailConfirmed,
						role,
						displayRole: ROLE_LABELS[role],
						organizationId: verifyOrgId,
						membershipRole: verifyMemberRole,
					};
					runtimeUser = nextUser;
					setUser(nextUser);
					hydrated = true;
					// Persist the freshly-verified session so it survives the app
					// being killed/backgrounded by the OS. Consistent with the
					// modern "stay logged in" policy applied in login(); the user
					// only loses the session via explicit logout.
					try {
						await setAuthToken(accessToken);
						await AsyncStorage.setItem(USER_KEY, JSON.stringify(nextUser));
						await AsyncStorage.setItem(REMEMBER_KEY, 'true');
					} catch {
						// Storage failures here are non-fatal: the runtime session
						// still works for the current app instance.
					}

					if (AUTH_DEBUG) {
						console.log('[AuthContext:verify-auto-login]', {
							authUserId,
							resolvedActorId,
							isOrgMember,
							hasOrgContext: !!verifyOrgId,
						});
					}

					// Analytics + pioneer auto-claim on first successful verify.
					// The first Play closed-testing cohort is exactly the pioneer
					// population we want tagged for retention analysis. Fire-and-
					// forget; local idempotency flag prevents repeats.
					analytics.identify(resolvedActorId, { email: authEmail ?? null, role });
					analytics.setUser({
						role,
						organizationId: verifyOrgId,
						membershipRole: verifyMemberRole,
						emailConfirmed,
					});
					analytics.track('verify_email_succeeded', { isOrgMember });
					void tryClaimPioneer({ email: authEmail ?? '', source: 'mobile-signup-verify' });
				} else {
					hydrationFailureReason = 'actor_not_resolved';
				}
			} else {
				hydrationFailureReason = 'missing_access_token';
			}

			if (!hydrated) {
				// Prevent partial runtime state that can lead to route loops/reloads.
				clearRuntimeSession();
				await clearPersistedSession();

				if (AUTH_DEBUG) {
					console.log('[AuthContext:verify-auto-login-fallback]', {
						email: normalizedEmail,
						isOrgMember,
						reason: hydrationFailureReason,
						hasUser: !!runtimeUser,
						hasActor: !!runtimeActorId,
					});
				}

				// Keep explicit behavior: verification succeeded, but session hydration was incomplete.
				// Returning autoLoggedIn=false keeps user on explicit login path instead of looping in loading states.
				return { success: true, autoLoggedIn: false };
			}

			return { success: true, autoLoggedIn: true };
		} catch (error: any) {
			if (AUTH_DEBUG) {
				console.log('[AuthContext:verify-error]', {
					message: error?.message || String(error),
					statusCode: error?.statusCode,
					data: error?.data,
				});
			}
			return { success: false, error: error.message || 'Error de conexión' };
		}
	};

	const changePassword = async (_currentPassword: string, _newPassword: string) => {
		setLoading(false);
		return { success: false, error: 'Cambio de contraseña no soportado en la app móvil aún.' };
	};

	const deleteAccount = async (_deep = false) => {
		setLoading(false);
		return { success: false, error: 'No es posible eliminar la cuenta desde la app. Contacta soporte.' };
	};

	const recoverPassword = async (email: string) => {
		try {
			await authApi.forgotPassword(email.trim().toLowerCase());
			return { success: true };
		} catch (error: any) {
			return { success: false, error: error.message || 'Error de conexión' };
		}
	};

	const verifyPasswordResetCode = async (email: string, code: string) => {
		try {
			await authApi.verifyPasswordResetCode(email.trim().toLowerCase(), code.trim());
			return { success: true };
		} catch (error: any) {
			return { success: false, error: error.message || 'Error de conexión' };
		}
	};

	const resetPasswordWithCode = async (email: string, code: string, newPassword: string) => {
		try {
			await authApi.resetPassword(email.trim().toLowerCase(), code.trim(), newPassword);
			return { success: true };
		} catch (error: any) {
			return { success: false, error: error.message || 'Error de conexión' };
		}
	};

	return (
		<AuthContext.Provider value={{
			user,
			authUserId,
			actorId,
			organizationId,
			membershipRole,
			loading,
			login,
			setRememberSession,
			logout,
			createAccount,
			verifyAccount,
			verifyAccountWithCode,
			changePassword,
			deleteAccount,
			recoverPassword,
			verifyPasswordResetCode,
			resetPasswordWithCode
		}}>
			{children}
		</AuthContext.Provider>
	);
};

export const useAuth = () => {
	const context = useContext(AuthContext);
	if (!context) throw new Error('useAuth debe usarse dentro de AuthProvider');
	return context;
};
