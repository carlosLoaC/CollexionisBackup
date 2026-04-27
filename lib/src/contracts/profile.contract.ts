export interface ProfileSettingsInput {
  language?: string;
  theme?: 'LIGHT' | 'DARK' | 'SYSTEM';
  notificationsEnabled?: boolean;
  preferredCurrency?: string;
  locationPrecision?: 'off' | 'approximate' | 'exact';
  lastLatitude?: number;
  lastLongitude?: number;
  lastLocationAccuracy?: number;
  lastLocationUpdatedAt?: string;
}

export interface OrganizationSettingsInput {
  language?: string;
  theme?: 'LIGHT' | 'DARK' | 'SYSTEM';
  notificationsEnabled?: boolean;
  preferredCurrency?: string;
}

export interface ProfileUpdateInput {
  displayName?: string;
  username?: string;
  avatarUrl?: string;
  bio?: string;
  countryCode?: string;
  city?: string;
  geoCountryCode?: string;
  geoCity?: string;
  locale?: string;
  timezone?: string;
}

export interface ReputationUpdateInput {
  trustScore?: number;
  badges?: string[];
  reason?: string;
}

export interface AdminProfilesQuery {
  page?: number;
  limit?: number;
  role?: string;
  status?: string;
  search?: string;
}

export interface AdminProfilesResponse {
  items: ProfileListEntry[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ProfileListEntry {
  id: string;
  username?: string;
  displayName?: string;
  avatarUrl?: string;
  role?: string;
  status?: string;
  [key: string]: unknown;
}

export interface ProfileMessageResponse {
  message: string;
}

export interface AchievementCreateInput {
  code: string;
  title: string;
  description?: string;
  category?: string;
  iconUrl?: string;
  xpReward?: number;
}

export interface ProfileActor {
  id?: string;
  username?: string;
  displayName?: string;
  nickname?: string;
  avatarUrl?: string;
  organizationId?: string | null;
  organization?: {
    id?: string;
    name?: string;
    publicName?: string;
    legalName?: string;
    slug?: string;
    [key: string]: unknown;
  } | null;
  [key: string]: unknown;
}

export interface ProfileByAuthUserIdResponse {
  id?: string;
  username?: string;
  displayName?: string;
  nickname?: string;
  avatarUrl?: string;
  role?: string;
  status?: string;
  bio?: string;
  countryCode?: string;
  city?: string;
  geoCountryCode?: string;
  geoCity?: string;
  locale?: string;
  timezone?: string;
  actor?: ProfileActor;
  userSettings?: ProfileSettingsResponse;
  organizationSettings?: OrganizationSettingsResponse;
  [key: string]: unknown;
}

export interface ReputationBadgeEntry {
  code?: string;
  label?: string;
  [key: string]: unknown;
}

export interface ReputationResponse {
  actorId: string;
  trustScore?: number;
  badges?: ReputationBadgeEntry[];
  [key: string]: unknown;
}

export interface ReputationOverviewResponse {
  actorId: string;
  score?: number;
  level?: string;
  [key: string]: unknown;
}

export interface ProfileSettingsResponse extends ProfileSettingsInput {
  id?: string;
  profileId?: string;
  [key: string]: unknown;
}

export interface OrganizationSettingsResponse extends OrganizationSettingsInput {
  id?: string;
  organizationId?: string;
  [key: string]: unknown;
}

export interface AchievementResponse {
  id: string;
  code: string;
  title: string;
  name?: string;
  description?: string;
  category?: string;
  iconUrl?: string;
  xpReward?: number;
  [key: string]: unknown;
}
