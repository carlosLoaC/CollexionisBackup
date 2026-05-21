/**
 * Local-first wrapper around `profileApi.getProfileByAuthUserId` (Plan
 * Maestro 2026 §3.5).
 *
 * Why: every screen in the app calls `getProfileByAuthUserId(user.id)` to
 * read the current user's own profile. Even with the in-memory TTL cache
 * (30s) inside `profile.api.ts`, every cold-start pays one network round
 * trip per session and consumes free-tier hours on Render.
 *
 * Strategy: the FIRST paint serves the persisted snapshot from disk. The
 * server is only contacted when the snapshot is older than the stale
 * threshold (24h by default) or when the caller explicitly opts in via
 * `force: true` (pull-to-refresh / preferences-saved hook).
 *
 * Mutations of profile data still go through `profileApi.updateProfile`
 * and `profileApi.updateProfileSettings`. After a successful mutation,
 * call `saveMyProfileSnapshot(authUserId, profile)` to refresh the local
 * copy so the next paint already shows the new state offline.
 */

import { profileApi, type ProfileByAuthUserIdResponse } from '@collexionis/lib';

import { localFirst, saveLocalSnapshot, clearLocalSnapshot } from './local-first-cache';

const profileKey = (authUserId: string) => `@profile:${authUserId}`;

export async function getProfileLocalFirst(
  authUserId: string,
  options?: { force?: boolean; onLocalHit?: (profile: ProfileByAuthUserIdResponse) => void },
): Promise<ProfileByAuthUserIdResponse> {
  return localFirst<ProfileByAuthUserIdResponse>({
    key: profileKey(authUserId),
    fetcher: () => profileApi.getProfileByAuthUserId(authUserId),
    staleMs: 24 * 60 * 60_000,
    force: options?.force,
    onLocalHit: options?.onLocalHit,
  });
}

/** Backwards-compat alias for "my own profile" callers. */
export const getMyProfileLocalFirst = getProfileLocalFirst;

export async function saveProfileSnapshot(
  authUserId: string,
  profile: ProfileByAuthUserIdResponse,
): Promise<void> {
  await saveLocalSnapshot(profileKey(authUserId), profile);
}

export const saveMyProfileSnapshot = saveProfileSnapshot;

/**
 * Drops the persisted snapshot for an authUserId. Call after a successful
 * mutation to force the next read to revalidate from the network. Cheaper
 * and safer than rebuilding the snapshot manually since the freshly-fetched
 * profile is the source of truth.
 */
export async function invalidateProfileSnapshot(authUserId: string): Promise<void> {
  await clearLocalSnapshot(profileKey(authUserId));
}
