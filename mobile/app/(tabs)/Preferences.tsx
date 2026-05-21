import { profileApi, storageApi } from '@collexionis/lib';
import { getMyProfileLocalFirst } from '@/utils/profile-local-first';
import { localFirst } from '@/utils/local-first-cache';
import { ThemedText } from '@/components/ui/themed-text';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useGeographyOptions } from '@/hooks/use-geography-options';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, StyleSheet, Switch, TextInput, TouchableOpacity, View } from 'react-native';
import { type LocationPrecision, getLastLocationSync, getLocationPrecision, setLocationPrecision, syncLocationAfterLogin } from '../../utils/location-sync';

const FALLBACK_LANGUAGE_LABELS: Record<string, string> = {
  es: 'Español',
  en: 'English',
  pt: 'Português',
  fr: 'Français',
  de: 'Deutsch',
  it: 'Italiano',
  ru: 'Русский',
  uk: 'Українська',
  ar: 'العربية',
  hi: 'हिन्दी',
  zh: '中文',
  ja: '日本語',
  ko: '한국어',
  tr: 'Türkçe',
  pl: 'Polski',
  nl: 'Nederlands',
};

function getLanguageDisplayName(code: string, uiLocale: string): string {
  const normalizedCode = code.toLowerCase();
  const shortCode = normalizedCode.split('-')[0];

  try {
    const displayNames = new Intl.DisplayNames([uiLocale, shortCode, 'en'], { type: 'language' });
    const localized = displayNames.of(shortCode);
    if (localized) return localized;
  } catch {
  }

  return FALLBACK_LANGUAGE_LABELS[shortCode] || shortCode.toUpperCase();
}

export default function PreferencesScreen() {
  const palette = useThemePalette();
  const router = useRouter();
  const { user, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const { locale, setLocale, availableLocales, t } = useI18n();

  const [profileExpanded, setProfileExpanded] = useState(false);
  const [settingsExpanded, setSettingsExpanded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [profile, setProfile] = useState<any>(null);
  const [achievementCount, setAchievementCount] = useState(0);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingAccountPrefs, setSavingAccountPrefs] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const [themeSelectorOpen, setThemeSelectorOpen] = useState(false);
  const [languageSelectorOpen, setLanguageSelectorOpen] = useState(false);
  const [countrySelectorOpen, setCountrySelectorOpen] = useState(false);
  const [stateSelectorOpen, setStateSelectorOpen] = useState(false);
  const [citySelectorOpen, setCitySelectorOpen] = useState(false);
  const [currencySelectorOpen, setCurrencySelectorOpen] = useState(false);
  const [locationSelectorOpen, setLocationSelectorOpen] = useState(false);
  const [selectedStateCode, setSelectedStateCode] = useState('');
  const [locationMode, setLocationMode] = useState<LocationPrecision>('off');
  const [lastLocationSync, setLastLocationSync] = useState<string>('');
  const [syncingLocation, setSyncingLocation] = useState(false);
  const [updateResult, setUpdateResult] = useState('');
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);

  const [profileForm, setProfileForm] = useState({
    displayName: '',
    username: '',
    avatarUrl: '',
    bio: '',
    countryCode: '',
    city: '',
    locale: '',
    timezone: '',
  });

  const [accountPrefsForm, setAccountPrefsForm] = useState({
    notificationsEnabled: true,
    preferredCurrency: 'USD',
  });

  const {
    countries,
    currencies,
    getDefaultCurrencyForCountry,
    getStatesForCountry,
    getCitiesForSelection,
  } = useGeographyOptions(locale);

  const displayName = user?.email?.split('@')[0] || user?.id?.slice(0, 8) || 'User';
  const runtimeVersion = String((Constants as any)?.expoConfig?.runtimeVersion || 'unknown');
  const appVersion = String((Constants as any)?.expoConfig?.version || 'unknown');
  const buildVersion = String((Constants as any)?.expoConfig?.android?.versionCode || (Constants as any)?.expoConfig?.ios?.buildNumber || 'unknown');
  const releaseChannel = String((Constants as any)?.expoConfig?.updates?.channel || 'unknown');

  const localeOptions = useMemo(
    () => availableLocales.map((code) => ({ key: code, label: getLanguageDisplayName(code, locale) })),
    [availableLocales, locale]
  );

  const countryOptions = useMemo(
    () => countries,
    [countries]
  );

  const currencyOptions = useMemo(
    () => currencies.map((code) => ({
      key: code,
      label: code,
    })),
    [currencies]
  );

  const stateOptions = useMemo(
    () => getStatesForCountry(profileForm.countryCode),
    [getStatesForCountry, profileForm.countryCode]
  );

  const cityOptions = useMemo(
    () => getCitiesForSelection(profileForm.countryCode, selectedStateCode),
    [getCitiesForSelection, profileForm.countryCode, selectedStateCode]
  );

  const themeOptions = useMemo(
    () => [
      { key: 'petrolio' as const, label: t('settings.themeOption.petrolio') },
      { key: 'amatista' as const, label: t('settings.themeOption.amatista') },
      { key: 'dark' as const, label: t('settings.themeOption.dark') },
    ],
    [t]
  );

  const activeThemeLabel = useMemo(
    () => themeOptions.find((option) => option.key === theme)?.label || theme,
    [theme, themeOptions]
  );

  const activeLocaleLabel = useMemo(
    () => localeOptions.find((option) => option.key === locale)?.label || locale,
    [locale, localeOptions]
  );

  const activeCountryCode = String(profileForm.countryCode || '').toUpperCase();
  const activeCurrencyCode = String(accountPrefsForm.preferredCurrency || 'USD').toUpperCase();

  const activeCountryLabel = useMemo(
    () => countryOptions.find((option) => option.key === activeCountryCode)?.label || (activeCountryCode || '—'),
    [activeCountryCode, countryOptions]
  );

  const activeStateLabel = useMemo(
    () => stateOptions.find((option) => option.key === selectedStateCode)?.label || (selectedStateCode || '—'),
    [selectedStateCode, stateOptions]
  );

  const activeCityLabel = useMemo(
    () => cityOptions.find((option) => option.key === profileForm.city)?.label || (profileForm.city || '—'),
    [cityOptions, profileForm.city]
  );

  const activeCurrencyLabel = useMemo(
    () => currencyOptions.find((option) => option.key === activeCurrencyCode)?.label || activeCurrencyCode,
    [activeCurrencyCode, currencyOptions]
  );

  const locationOptions = useMemo(
    () => [
      { key: 'off' as const, label: t('preferences.location.off') },
      { key: 'approximate' as const, label: t('preferences.location.approximate') },
      { key: 'exact' as const, label: t('preferences.location.exact') },
    ],
    [t]
  );

  const activeLocationLabel = useMemo(
    () => locationOptions.find((option) => option.key === locationMode)?.label || locationMode,
    [locationMode, locationOptions]
  );

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    if (!user?.id) {
      setLoading(false);
      return;
    }

    try {
      if (mode === 'initial') setLoading(true);
      else setRefreshing(true);
      setError(null);
      setSuccess(null);

      const [me, achievements] = await Promise.all([
        getMyProfileLocalFirst(user.id, { force: mode === 'refresh' }).catch(() => null),
        localFirst<any[]>({
          key: `@profile/allAchievements`,
          fetcher: () => profileApi.getAllAchievements() as Promise<any[]>,
          staleMs: 24 * 60 * 60_000,
          force: mode === 'refresh',
        }).catch(() => []),
      ]);

      setProfile(me);
      setAchievementCount(Array.isArray(achievements) ? achievements.length : 0);
      setProfileForm({
        displayName: me?.displayName || '',
        username: me?.username || '',
        avatarUrl: me?.avatarUrl || '',
        bio: me?.bio || '',
        countryCode: me?.countryCode || '',
        city: me?.city || '',
        locale: me?.locale || '',
        timezone: me?.timezone || '',
      });

      setAccountPrefsForm({
        notificationsEnabled: me?.userSettings?.notificationsEnabled ?? true,
        preferredCurrency: me?.userSettings?.preferredCurrency || 'USD',
      });

      const persistedLocationPrecision = String(me?.userSettings?.locationPrecision || '').toLowerCase();
      if (persistedLocationPrecision === 'off' || persistedLocationPrecision === 'approximate' || persistedLocationPrecision === 'exact') {
        setLocationMode(persistedLocationPrecision as LocationPrecision);
        await setLocationPrecision(persistedLocationPrecision as LocationPrecision);
      }

      const persistedLocationTimestamp = me?.userSettings?.lastLocationUpdatedAt;
      if (persistedLocationTimestamp) {
        setLastLocationSync(String(persistedLocationTimestamp));
      }

      setSelectedStateCode('');
    } catch (e) {
      setError(e instanceof Error ? e.message : t('preferences.errors.load'));
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, [t, user?.id]);

  useEffect(() => {
    void load('initial');
  }, [load]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const [mode, last] = await Promise.all([getLocationPrecision(), getLastLocationSync()]);
      if (!mounted) return;
      setLocationMode(mode);
      setLastLocationSync(last?.timestamp || '');
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const uploadAvatar = useCallback(async () => {
    if (!user?.id || !profile?.id) return;
    setError(null);
    setSuccess(null);
    try {
      setUploadingAvatar(true);
      const imagePicker = await import('expo-image-picker').catch(() => null);
      if (!imagePicker) throw new Error(t('preferences.errors.imagePickerUnavailable'));

      const permission = await imagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) throw new Error(t('preferences.errors.photosPermissionRequired'));

      const result = await imagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.9,
        base64: true,
      });

      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      if (!asset.base64) throw new Error(t('preferences.errors.imageReadFailed'));

      const mimeType = asset.mimeType || 'image/jpeg';
      const upload = await storageApi.upload({
        Scope: 'profileAvatarByAuthUser',
        EntityId: user.id,
        Base64: `data:${mimeType};base64,${asset.base64}`,
        MimeType: mimeType,
        FileName: asset.fileName || `avatar-${Date.now()}.jpg`,
        Persist: true,
        MakePublic: true,
      });

      const url = upload.PublicUrl || upload.SignedUrl;
      if (!url) throw new Error(t('preferences.errors.avatarUrlMissing'));

      await profileApi.updateProfile(profile.id, {
        avatarUrl: url,
      });

      setProfileForm((prev) => ({ ...prev, avatarUrl: url }));
      await load('refresh');
      setSuccess(t('preferences.success.avatarUploaded'));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('preferences.errors.uploadAvatar'));
    } finally {
      setUploadingAvatar(false);
    }
  }, [load, profile?.id, t, user?.id]);

  const saveProfile = useCallback(async () => {
    if (!profile?.id) return;
    try {
      setSavingProfile(true);
      setError(null);
      setSuccess(null);

      await profileApi.updateProfile(profile.id, {
        displayName: profileForm.displayName || undefined,
        username: profileForm.username || undefined,
        avatarUrl: profileForm.avatarUrl || undefined,
        bio: profileForm.bio || undefined,
        countryCode: profileForm.countryCode || undefined,
        city: profileForm.city || undefined,
        locale: profileForm.locale || undefined,
        timezone: profileForm.timezone || undefined,
      });

      setSuccess(t('preferences.success.profileSaved'));
      await load('refresh');
    } catch (e) {
      setError(e instanceof Error ? e.message : t('preferences.errors.saveProfile'));
    } finally {
      setSavingProfile(false);
    }
  }, [load, profile?.id, profileForm, t]);

  const saveAccountPrefs = useCallback(async () => {
    if (!profile?.id) return;
    try {
      setSavingAccountPrefs(true);
      setError(null);
      setSuccess(null);

      const payload = {
        language: locale,
        preferredCurrency: activeCurrencyCode,
        notificationsEnabled: accountPrefsForm.notificationsEnabled,
        locationPrecision: locationMode,
      };

      await profileApi.updateProfile(profile.id, {
        countryCode: activeCountryCode || undefined,
        city: profileForm.city || undefined,
      });

      if (profile?.userSettings?.id) {
        await profileApi.updateProfileSettings(profile.id, payload as any);
      } else {
        await profileApi.createProfileSettings(profile.id, payload as any);
      }

      // Mark currency as explicitly chosen so the login seeder never overrides
      // it again with a locale-detected value.
      if (user?.id) {
        await AsyncStorage.setItem(`@currency_seeded:${user.id}`, '1').catch(() => null);
      }

      setSuccess(t('preferences.success.settingsSaved'));
      await load('refresh');
    } catch (e) {
      setError(e instanceof Error ? e.message : t('preferences.errors.saveSettings'));
    } finally {
      setSavingAccountPrefs(false);
    }
  }, [accountPrefsForm.notificationsEnabled, activeCountryCode, activeCurrencyCode, load, locale, locationMode, profile?.id, profile?.userSettings?.id, profileForm.city, t, user?.id]);

  const checkUpdateAvailability = useCallback(async () => {
    try {
      if (__DEV__) {
        setUpdateAvailable(false);
        setUpdateResult(t('settings.updateDev'));
        return;
      }

      let Updates: typeof import('expo-updates') | null = null;
      try {
        Updates = require('expo-updates') as typeof import('expo-updates');
      } catch {
        setUpdateAvailable(false);
        setUpdateResult(t('settings.updateUnavailable'));
        return;
      }

      if (!Updates?.isEnabled) {
        setUpdateAvailable(false);
        setUpdateResult(t('settings.updateUnavailable'));
        return;
      }

      const updateCheck = await Updates.checkForUpdateAsync();
      setUpdateAvailable(Boolean(updateCheck.isAvailable));
      setUpdateResult(updateCheck.isAvailable ? t('settings.updateAvailable') : t('settings.updateNone'));
    } catch (e: any) {
      setUpdateAvailable(false);
      setUpdateResult(`${t('settings.updateError')} · ${e?.message || 'unknown'}`);
    }
  }, [t]);

  useEffect(() => {
    void checkUpdateAvailability();
  }, [checkUpdateAvailability]);

  const checkAppUpdates = useCallback(async () => {
    setCheckingUpdates(true);
    try {
      if (!updateAvailable) {
        setUpdateResult(__DEV__ ? t('settings.updateDev') : t('settings.updateNone'));
        return;
      }

      let Updates: typeof import('expo-updates') | null = null;
      try {
        Updates = require('expo-updates') as typeof import('expo-updates');
      } catch {
        setUpdateResult(t('settings.updateUnavailable'));
        return;
      }

      if (!Updates?.isEnabled) {
        setUpdateResult(t('settings.updateUnavailable'));
        return;
      }

      const updateFetch = await Updates.fetchUpdateAsync();
      if (updateFetch.isNew) {
        setUpdateResult(t('settings.updateReady'));
        await Updates.reloadAsync();
        return;
      }

      setUpdateAvailable(false);
      setUpdateResult(t('settings.updateNone'));
    } catch (e: any) {
      setUpdateResult(`${t('settings.updateError')} · ${e?.message || 'unknown'}`);
    } finally {
      setCheckingUpdates(false);
    }
  }, [t, updateAvailable]);

  const handleLogout = useCallback(async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
      router.replace('/Main');
    } finally {
      setLoggingOut(false);
    }
  }, [loggingOut, logout, router]);

  const handleLocationModeChange = useCallback(async (nextMode: LocationPrecision) => {
    setLocationMode(nextMode);
    await setLocationPrecision(nextMode);
    setLocationSelectorOpen(false);
  }, []);

  const handleSyncLocationNow = useCallback(async () => {
    if (!user?.id || syncingLocation) return;
    setSyncingLocation(true);
    try {
      await syncLocationAfterLogin(user.id);
      const last = await getLastLocationSync();
      setLastLocationSync(last?.timestamp || '');
      setSuccess(t('preferences.success.locationSynced'));
      setError(null);
      await load('refresh');
    } catch {
      setError(t('preferences.errors.locationSync'));
    } finally {
      setSyncingLocation(false);
    }
  }, [load, syncingLocation, t, user?.id]);

  return (
    <ApiDataTab
      title=""
      loading={loading}
      refreshing={refreshing}
      error={error}
      onRefresh={() => void load('refresh')}
      contentContainerStyle={{ paddingBottom: 96 }}
    >
      <View style={styles.container}>
        {success ? <ThemedText style={[styles.success, { color: palette.accent }]}>{success}</ThemedText> : null}

        <Section
          title={t('preferences.sections.profile')}
          expanded={profileExpanded}
          onToggle={() => setProfileExpanded((prev) => !prev)}
          palette={palette}
        >
          <View style={styles.profileRow}>
            {profileForm.avatarUrl ? (
              <Image source={{ uri: profileForm.avatarUrl }} style={[styles.avatarImage, { borderColor: palette.steelGray }]} />
            ) : (
              <View style={[styles.avatarFallback, { backgroundColor: palette.pastelGold }]}>
                <ThemedText style={[styles.avatarText, { color: palette.emeraldNight }]}>
                  {(profileForm.displayName || displayName).slice(0, 1).toUpperCase()}
                </ThemedText>
              </View>
            )}
            <View style={styles.profileMeta}>
              <ThemedText style={[styles.name, { color: palette.ivoryWhite }]}>{profileForm.displayName || displayName}</ThemedText>
              <ThemedText style={[styles.role, { color: palette.textSecondary }]}>{profile?.actor?.role || user?.displayRole || user?.role || '—'}</ThemedText>
            </View>
          </View>

          <TouchableOpacity
            style={[styles.primaryButton, { borderColor: palette.steelGray, backgroundColor: `${palette.card}CC` }]}
            onPress={() => void uploadAvatar()}
            disabled={uploadingAvatar}
          >
            <ThemedText style={[styles.primaryButtonText, { color: palette.ivoryWhite }]}>
              {uploadingAvatar ? t('preferences.actions.uploadingAvatar') : t('preferences.actions.changeAvatar')}
            </ThemedText>
          </TouchableOpacity>

          <Field label={t('preferences.labels.displayName')} value={profileForm.displayName} onChange={(value) => setProfileForm((prev) => ({ ...prev, displayName: value }))} palette={palette} />
          <Field label={t('preferences.labels.username')} value={profileForm.username} onChange={(value) => setProfileForm((prev) => ({ ...prev, username: value }))} palette={palette} />
          <Field label={t('preferences.labels.avatarUrl')} value={profileForm.avatarUrl} onChange={(value) => setProfileForm((prev) => ({ ...prev, avatarUrl: value }))} palette={palette} />
          <Field label={t('preferences.labels.bio')} value={profileForm.bio} onChange={(value) => setProfileForm((prev) => ({ ...prev, bio: value }))} palette={palette} multiline />
          <Field label={t('preferences.labels.country')} value={profileForm.countryCode} onChange={(value) => setProfileForm((prev) => ({ ...prev, countryCode: value.toUpperCase() }))} palette={palette} />
          <Field label={t('preferences.labels.city')} value={profileForm.city} onChange={(value) => setProfileForm((prev) => ({ ...prev, city: value }))} palette={palette} />
          <Field label={t('preferences.labels.locale')} value={profileForm.locale} onChange={(value) => setProfileForm((prev) => ({ ...prev, locale: value }))} palette={palette} />
          <Field label={t('preferences.labels.timezone')} value={profileForm.timezone} onChange={(value) => setProfileForm((prev) => ({ ...prev, timezone: value }))} palette={palette} />

          <View style={styles.metricRow}>
            <ThemedText style={[styles.metricLabel, { color: palette.textSecondary }]}>{t('preferences.labels.achievements')}</ThemedText>
            <ThemedText style={[styles.metricValue, { color: palette.ivoryWhite }]}>{achievementCount}</ThemedText>
          </View>

          <TouchableOpacity
            style={[styles.primaryButton, { borderColor: palette.steelGray, backgroundColor: `${palette.card}CC` }]}
            onPress={() => void saveProfile()}
            disabled={savingProfile}
          >
            <ThemedText style={[styles.primaryButtonText, { color: palette.ivoryWhite }]}>
              {savingProfile ? t('preferences.actions.savingProfile') : t('preferences.actions.saveProfile')}
            </ThemedText>
          </TouchableOpacity>
        </Section>

        <Section
          title={t('preferences.sections.settings')}
          expanded={settingsExpanded}
          onToggle={() => setSettingsExpanded((prev) => !prev)}
          palette={palette}
        >
          <View style={styles.selectorWrap}>
            <TouchableOpacity
              onPress={() => setThemeSelectorOpen((prev) => !prev)}
              style={[styles.selectorHead, { borderColor: themeSelectorOpen ? palette.accent : palette.uiListBorder, backgroundColor: palette.uiListBg }]}
              activeOpacity={0.75}
            >
              <ThemedText style={[styles.selectorLabel, { color: palette.textPrimary }]}>{t('preferences.labels.theme')}: {activeThemeLabel}</ThemedText>
              <ThemedText style={[styles.selectorArrow, { color: palette.textSecondary }]}>{themeSelectorOpen ? '▲' : '▼'}</ThemedText>
            </TouchableOpacity>
            {themeSelectorOpen ? (
              <View style={styles.selectorOptions}>
                {themeOptions.map((option) => {
                  const isActive = option.key === theme;
                  return (
                    <TouchableOpacity
                      key={option.key}
                      onPress={() => {
                        setTheme(option.key);
                        setThemeSelectorOpen(false);
                      }}
                      style={[
                        styles.selectorOption,
                        {
                          borderColor: isActive ? palette.accent : palette.uiListBorder,
                          backgroundColor: isActive ? palette.accent : palette.uiListBg,
                        },
                      ]}
                    >
                      <ThemedText style={[styles.selectorOptionText, { color: isActive ? palette.accentForeground : palette.textPrimary }]}>{option.label}</ThemedText>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}
          </View>

          <View style={styles.selectorWrap}>
            <TouchableOpacity
              onPress={() => setLanguageSelectorOpen((prev) => !prev)}
              style={[styles.selectorHead, { borderColor: languageSelectorOpen ? palette.accent : palette.uiListBorder, backgroundColor: palette.uiListBg }]}
              activeOpacity={0.75}
            >
              <ThemedText style={[styles.selectorLabel, { color: palette.textPrimary }]}>{t('preferences.labels.language')}: {activeLocaleLabel}</ThemedText>
              <ThemedText style={[styles.selectorArrow, { color: palette.textSecondary }]}>{languageSelectorOpen ? '▲' : '▼'}</ThemedText>
            </TouchableOpacity>
            {languageSelectorOpen ? (
              <View style={styles.selectorOptions}>
                {localeOptions.map((option) => {
                  const isActive = option.key === locale;
                  return (
                    <TouchableOpacity
                      key={option.key}
                      onPress={() => {
                        void setLocale(option.key);
                        setLanguageSelectorOpen(false);
                      }}
                      style={[
                        styles.selectorOption,
                        {
                          borderColor: isActive ? palette.accent : palette.uiListBorder,
                          backgroundColor: isActive ? palette.accent : palette.uiListBg,
                        },
                      ]}
                    >
                      <ThemedText style={[styles.selectorOptionText, { color: isActive ? palette.accentForeground : palette.textPrimary }]}>{option.label}</ThemedText>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}
          </View>

          <View style={styles.selectorWrap}>
            <TouchableOpacity
              onPress={() => setCountrySelectorOpen((prev) => !prev)}
              style={[styles.selectorHead, { borderColor: countrySelectorOpen ? palette.accent : palette.uiListBorder, backgroundColor: palette.uiListBg }]}
              activeOpacity={0.75}
            >
              <ThemedText style={[styles.selectorLabel, { color: palette.textPrimary }]}>{t('preferences.labels.country')}: {activeCountryLabel}</ThemedText>
              <ThemedText style={[styles.selectorArrow, { color: palette.textSecondary }]}>{countrySelectorOpen ? '▲' : '▼'}</ThemedText>
            </TouchableOpacity>
            {countrySelectorOpen ? (
              <View style={styles.selectorOptions}>
                {countryOptions.map((option) => {
                  const isActive = option.key === activeCountryCode;
                  return (
                    <TouchableOpacity
                      key={option.key}
                      onPress={() => {
                        setProfileForm((prev) => ({ ...prev, countryCode: option.key }));
                        setSelectedStateCode('');
                        setProfileForm((prev) => ({ ...prev, city: '' }));
                        setAccountPrefsForm((prev) => ({ ...prev, preferredCurrency: getDefaultCurrencyForCountry(option.key) }));
                        setCountrySelectorOpen(false);
                      }}
                      style={[
                        styles.selectorOption,
                        {
                          borderColor: isActive ? palette.accent : palette.uiListBorder,
                          backgroundColor: isActive ? palette.accent : palette.uiListBg,
                        },
                      ]}
                    >
                      <ThemedText style={[styles.selectorOptionText, { color: isActive ? palette.accentForeground : palette.textPrimary }]}>{option.label}</ThemedText>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}
          </View>

          <View style={styles.selectorWrap}>
            <TouchableOpacity
              onPress={() => setStateSelectorOpen((prev) => !prev)}
              style={[styles.selectorHead, { borderColor: stateSelectorOpen ? palette.accent : palette.uiListBorder, backgroundColor: palette.uiListBg }]}
              activeOpacity={0.75}
              disabled={!profileForm.countryCode || stateOptions.length === 0}
            >
              <ThemedText style={[styles.selectorLabel, { color: palette.textPrimary }]}>Departamento/Estado: {activeStateLabel}</ThemedText>
              <ThemedText style={[styles.selectorArrow, { color: palette.textSecondary }]}>{stateSelectorOpen ? '▲' : '▼'}</ThemedText>
            </TouchableOpacity>
            {stateSelectorOpen ? (
              <View style={styles.selectorOptions}>
                {stateOptions.map((option) => {
                  const isActive = option.key === selectedStateCode;
                  return (
                    <TouchableOpacity
                      key={option.key}
                      onPress={() => {
                        setSelectedStateCode(option.key);
                        setProfileForm((prev) => ({ ...prev, city: '' }));
                        setStateSelectorOpen(false);
                      }}
                      style={[
                        styles.selectorOption,
                        {
                          borderColor: isActive ? palette.accent : palette.uiListBorder,
                          backgroundColor: isActive ? palette.accent : palette.uiListBg,
                        },
                      ]}
                    >
                      <ThemedText style={[styles.selectorOptionText, { color: isActive ? palette.accentForeground : palette.textPrimary }]}>{option.label}</ThemedText>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}
          </View>

          <View style={styles.selectorWrap}>
            <TouchableOpacity
              onPress={() => setCitySelectorOpen((prev) => !prev)}
              style={[styles.selectorHead, { borderColor: citySelectorOpen ? palette.accent : palette.uiListBorder, backgroundColor: palette.uiListBg }]}
              activeOpacity={0.75}
              disabled={!profileForm.countryCode || cityOptions.length === 0}
            >
              <ThemedText style={[styles.selectorLabel, { color: palette.textPrimary }]}>{t('preferences.labels.city')}: {activeCityLabel}</ThemedText>
              <ThemedText style={[styles.selectorArrow, { color: palette.textSecondary }]}>{citySelectorOpen ? '▲' : '▼'}</ThemedText>
            </TouchableOpacity>
            {citySelectorOpen ? (
              <View style={styles.selectorOptions}>
                {cityOptions.map((option) => {
                  const isActive = option.key === profileForm.city;
                  return (
                    <TouchableOpacity
                      key={option.key}
                      onPress={() => {
                        setProfileForm((prev) => ({ ...prev, city: option.key }));
                        setCitySelectorOpen(false);
                      }}
                      style={[
                        styles.selectorOption,
                        {
                          borderColor: isActive ? palette.accent : palette.uiListBorder,
                          backgroundColor: isActive ? palette.accent : palette.uiListBg,
                        },
                      ]}
                    >
                      <ThemedText style={[styles.selectorOptionText, { color: isActive ? palette.accentForeground : palette.textPrimary }]}>{option.label}</ThemedText>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}
          </View>

          <View style={styles.selectorWrap}>
            <TouchableOpacity
              onPress={() => setCurrencySelectorOpen((prev) => !prev)}
              style={[styles.selectorHead, { borderColor: currencySelectorOpen ? palette.accent : palette.uiListBorder, backgroundColor: palette.uiListBg }]}
              activeOpacity={0.75}
            >
              <ThemedText style={[styles.selectorLabel, { color: palette.textPrimary }]}>{t('preferences.labels.currency')}: {activeCurrencyLabel}</ThemedText>
              <ThemedText style={[styles.selectorArrow, { color: palette.textSecondary }]}>{currencySelectorOpen ? '▲' : '▼'}</ThemedText>
            </TouchableOpacity>
            {currencySelectorOpen ? (
              <View style={styles.selectorOptions}>
                {currencyOptions.map((option) => {
                  const isActive = option.key === activeCurrencyCode;
                  return (
                    <TouchableOpacity
                      key={option.key}
                      onPress={() => {
                        setAccountPrefsForm((prev) => ({ ...prev, preferredCurrency: option.key }));
                        setCurrencySelectorOpen(false);
                      }}
                      style={[
                        styles.selectorOption,
                        {
                          borderColor: isActive ? palette.accent : palette.uiListBorder,
                          backgroundColor: isActive ? palette.accent : palette.uiListBg,
                        },
                      ]}
                    >
                      <ThemedText style={[styles.selectorOptionText, { color: isActive ? palette.accentForeground : palette.textPrimary }]}>{option.label}</ThemedText>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}
          </View>

          <View style={styles.selectorWrap}>
            <TouchableOpacity
              onPress={() => setLocationSelectorOpen((prev) => !prev)}
              style={[styles.selectorHead, { borderColor: locationSelectorOpen ? palette.accent : palette.uiListBorder, backgroundColor: palette.uiListBg }]}
              activeOpacity={0.75}
            >
              <ThemedText style={[styles.selectorLabel, { color: palette.textPrimary }]}>{t('preferences.location.label')}: {activeLocationLabel}</ThemedText>
              <ThemedText style={[styles.selectorArrow, { color: palette.textSecondary }]}>{locationSelectorOpen ? '▲' : '▼'}</ThemedText>
            </TouchableOpacity>
            {locationSelectorOpen ? (
              <View style={styles.selectorOptions}>
                {locationOptions.map((option) => {
                  const isActive = option.key === locationMode;
                  return (
                    <TouchableOpacity
                      key={option.key}
                      onPress={() => void handleLocationModeChange(option.key)}
                      style={[
                        styles.selectorOption,
                        {
                          borderColor: isActive ? palette.accent : palette.uiListBorder,
                          backgroundColor: isActive ? palette.accent : palette.uiListBg,
                        },
                      ]}
                    >
                      <ThemedText style={[styles.selectorOptionText, { color: isActive ? palette.accentForeground : palette.textPrimary }]}>{option.label}</ThemedText>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}
          </View>

          <TouchableOpacity
            style={[styles.primaryButton, { borderColor: palette.steelGray, backgroundColor: `${palette.card}CC` }]}
            onPress={() => void handleSyncLocationNow()}
            disabled={syncingLocation || locationMode === 'off'}
          >
            <ThemedText style={[styles.primaryButtonText, { color: palette.ivoryWhite }]}>
              {syncingLocation ? t('preferences.location.syncing') : t('preferences.location.syncNow')}
            </ThemedText>
          </TouchableOpacity>

          {lastLocationSync ? (
            <ThemedText style={[styles.infoText, { color: palette.textSecondary }]}>
              {t('preferences.location.lastSync')}: {new Date(lastLocationSync).toLocaleString(locale)}
            </ThemedText>
          ) : null}

          <View style={styles.switchRow}>
            <ThemedText style={[styles.metricLabel, { color: palette.ivoryWhite }]}>{t('preferences.labels.notifications')}</ThemedText>
            <Switch
              value={accountPrefsForm.notificationsEnabled}
              onValueChange={(value) => setAccountPrefsForm((prev) => ({ ...prev, notificationsEnabled: value }))}
            />
          </View>

          <View style={[styles.infoBox, { borderColor: palette.steelGray, backgroundColor: `${palette.card}80` }]}>
            <ThemedText style={[styles.infoText, { color: palette.textSecondary }]}>{t('preferences.labels.version')}: {appVersion} ({buildVersion})</ThemedText>
            <ThemedText style={[styles.infoText, { color: palette.textSecondary }]}>{t('preferences.labels.runtime')}: {runtimeVersion}</ThemedText>
            <ThemedText style={[styles.infoText, { color: palette.textSecondary }]}>{t('preferences.labels.channel')}: {releaseChannel}</ThemedText>
          </View>

          <TouchableOpacity
            onPress={() => void checkAppUpdates()}
            style={[
              styles.primaryButton,
              {
                borderColor: updateAvailable ? palette.accent : palette.uiListBorder,
                backgroundColor: updateAvailable ? palette.accent : palette.uiListBg,
              },
            ]}
            disabled={checkingUpdates || !updateAvailable}
          >
            <ThemedText style={[styles.primaryButtonText, { color: updateAvailable ? palette.accentForeground : palette.textSecondary }]}>
              {checkingUpdates ? t('settings.checkingUpdates') : t('settings.checkUpdates')}
            </ThemedText>
          </TouchableOpacity>

          {updateResult ? <ThemedText style={[styles.infoText, { color: palette.textSecondary }]}>{updateResult}</ThemedText> : null}

          <TouchableOpacity
            style={[styles.primaryButton, { borderColor: palette.steelGray, backgroundColor: `${palette.card}CC` }]}
            onPress={() => void saveAccountPrefs()}
            disabled={savingAccountPrefs}
          >
            <ThemedText style={[styles.primaryButtonText, { color: palette.ivoryWhite }]}>
              {savingAccountPrefs ? t('preferences.actions.savingSettings') : t('preferences.actions.saveSettings')}
            </ThemedText>
          </TouchableOpacity>
        </Section>

        <View style={styles.logoutFloatingWrap}>
          <TouchableOpacity
            style={[styles.logoutFloatingButton, { borderColor: palette.steelGray, backgroundColor: palette.card }]}
            onPress={() => void handleLogout()}
            disabled={loggingOut}
          >
            <ThemedText style={[styles.logoutFloatingText, { color: palette.ivoryWhite }]}>
              {loggingOut ? t('preferences.actions.loggingOut') : t('preferences.actions.logout')}
            </ThemedText>
          </TouchableOpacity>
        </View>
      </View>
    </ApiDataTab>
  );
}

function Section({
  title,
  expanded,
  onToggle,
  children,
  palette,
}: {
  title: string;
  expanded: boolean;
  onToggle: () => void;
  children: React.ReactNode;
  palette: ReturnType<typeof useThemePalette>;
}) {
  return (
    <View style={[styles.section, { borderColor: palette.steelGray, backgroundColor: `${palette.card}B3` }]}>
      <TouchableOpacity style={styles.sectionHeader} onPress={onToggle} activeOpacity={0.8}>
        <ThemedText style={[styles.sectionTitle, { color: palette.ivoryWhite }]}>{title}</ThemedText>
        <ThemedText style={[styles.chevron, { color: palette.textSecondary }]}>{expanded ? '▲' : '▼'}</ThemedText>
      </TouchableOpacity>
      {expanded ? <View style={styles.sectionBody}>{children}</View> : null}
    </View>
  );
}

function Field({
  label,
  value,
  onChange,
  palette,
  multiline = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  palette: ReturnType<typeof useThemePalette>;
  multiline?: boolean;
}) {
  return (
    <View style={styles.fieldWrap}>
      <ThemedText style={[styles.fieldLabel, { color: palette.textSecondary }]}>{label}</ThemedText>
      <TextInput
        value={value}
        onChangeText={onChange}
        multiline={multiline}
        style={[
          styles.input,
          multiline ? styles.inputMultiline : null,
          { borderColor: palette.steelGray, color: palette.ivoryWhite, backgroundColor: `${palette.background}CC` },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    gap: 8,
  },
  success: {
    fontSize: 12,
    fontWeight: '600',
  },
  section: {
    borderWidth: 1,
    borderRadius: 0,
    borderTopWidth: 0,
    borderLeftWidth: 0,
    borderRightWidth: 0,
    overflow: 'hidden',
  },
  sectionHeader: {
    minHeight: 48,
    paddingHorizontal: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  chevron: {
    fontSize: 12,
    fontWeight: '700',
  },
  sectionBody: {
    paddingHorizontal: 4,
    paddingBottom: 14,
    gap: 10,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarImage: {
    width: 62,
    height: 62,
    borderRadius: 31,
    borderWidth: 1,
  },
  avatarFallback: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 20,
    fontWeight: '700',
  },
  profileMeta: {
    flex: 1,
  },
  name: {
    fontSize: 16,
    fontWeight: '700',
  },
  role: {
    fontSize: 12,
    marginTop: 2,
  },
  fieldWrap: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 12,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
  },
  inputMultiline: {
    minHeight: 86,
    textAlignVertical: 'top',
  },
  metricRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  metricLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  metricValue: {
    fontSize: 13,
    fontWeight: '700',
  },
  selectorWrap: {
    gap: 8,
  },
  selectorHead: {
    borderWidth: 1,
    borderRadius: 8,
    minHeight: 42,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selectorLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  selectorArrow: {
    fontSize: 12,
    fontWeight: '700',
  },
  selectorOptions: {
    gap: 6,
    paddingLeft: 10,
  },
  selectorOption: {
    borderWidth: 1,
    borderRadius: 8,
    minHeight: 40,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  selectorOptionText: {
    fontSize: 13,
    fontWeight: '600',
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  infoBox: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 3,
  },
  infoText: {
    fontSize: 12,
    fontWeight: '500',
  },
  primaryButton: {
    borderWidth: 1,
    borderRadius: 8,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  primaryButtonText: {
    fontSize: 13,
    fontWeight: '700',
  },
  logoutFloatingWrap: {
    alignItems: 'center',
    marginTop: 8,
  },
  logoutFloatingButton: {
    minHeight: 46,
    minWidth: 220,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  logoutFloatingText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
