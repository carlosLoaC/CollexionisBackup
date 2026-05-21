import { useCollectorResponsive } from '@/hooks/use-collector-responsive';
import { contentApi, GeoCity, GeoCountry, GeoRegion, profileApi, storageApi } from '@collexionis/lib';
import { getMyProfileLocalFirst, saveMyProfileSnapshot } from '@/utils/profile-local-first';
import { localFirst } from '@/utils/local-first-cache';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { ThemedText } from '@/components/ui/themed-text';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';
import { Fonts, withAlpha } from '@/constants/globals';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { SettingsContent } from './Settings';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

type CountryOption = GeoCountry;

type RegionOption = GeoRegion;

type CityOption = GeoCity;

type SelectorKind = 'country' | 'region' | 'city' | null;

export default function ProfileScreen() {
  const palette = useThemePalette();
  const responsive = useCollectorResponsive();
  const { user, logout } = useAuth();
  const { t } = useI18n();
  const displayName = user?.email?.split('@')[0] || t('preferences.fallbackName');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [profile, setProfile] = useState<any>(null);
  const [achievementCount, setAchievementCount] = useState(0);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [countries, setCountries] = useState<CountryOption[]>([]);
  const [regions, setRegions] = useState<RegionOption[]>([]);
  const [cities, setCities] = useState<CityOption[]>([]);
  const [loadingCountries, setLoadingCountries] = useState(false);
  const [loadingRegions, setLoadingRegions] = useState(false);
  const [loadingCities, setLoadingCities] = useState(false);

  const [avatarModalVisible, setAvatarModalVisible] = useState(false);
  const [selectorOpen, setSelectorOpen] = useState<SelectorKind>(null);

  const [profileForm, setProfileForm] = useState({
    displayName: '',
    username: '',
    bio: '',
    countryCode: '',
    stateCode: '',
    city: '',
    locale: '',
    timezone: '',
    avatarUrl: '',
  });

  const hasProfile = Boolean(profile);

  const loadCountries = useCallback(async () => {
    try {
      setLoadingCountries(true);
      const result = await localFirst<any[]>({
        key: `@content/countries`,
        fetcher: () => contentApi.getCountries() as Promise<any[]>,
        staleMs: 7 * 24 * 60 * 60_000,
      });
      const next = result
        .filter((entry) => entry?.isoCode && entry?.name)
        .sort((a, b) => a.name.localeCompare(b.name, 'es'));
      setCountries(next);
    } catch {
      setCountries([]);
    } finally {
      setLoadingCountries(false);
    }
  }, []);

  const loadRegions = useCallback(async (countryCode: string) => {
    if (!countryCode) {
      setRegions([]);
      return;
    }

    try {
      setLoadingRegions(true);
      const result = await localFirst<any[]>({
        key: `@content/regions:${countryCode}`,
        fetcher: () => contentApi.getRegions(countryCode) as Promise<any[]>,
        staleMs: 7 * 24 * 60 * 60_000,
      });
      const next = result
        .filter((entry) => entry?.stateCode && entry?.name)
        .sort((a, b) => a.name.localeCompare(b.name, 'es'));
      setRegions(next);
    } catch {
      setRegions([]);
    } finally {
      setLoadingRegions(false);
    }
  }, []);

  const loadCities = useCallback(async (countryCode: string, stateCode: string) => {
    if (!countryCode || !stateCode) {
      setCities([]);
      return;
    }

    try {
      setLoadingCities(true);
      const result = await localFirst<any[]>({
        key: `@content/cities:${countryCode}:${stateCode}`,
        fetcher: () => contentApi.getCities(countryCode, stateCode) as Promise<any[]>,
        staleMs: 7 * 24 * 60 * 60_000,
      });
      const next = result
        .filter((entry) => entry?.name)
        .sort((a, b) => a.name.localeCompare(b.name, 'es'));
      setCities(next);
    } catch {
      setCities([]);
    } finally {
      setLoadingCities(false);
    }
  }, []);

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

      const me = await getMyProfileLocalFirst(user.id, {
        force: mode === 'refresh',
        onLocalHit: (snap) => {
          setProfile(snap);
          if (Array.isArray((snap as any)?.profileAchievements)) {
            setAchievementCount((snap as any).profileAchievements.length);
          }
        },
      }).catch(() => null);

      setProfile(me);
      const profileAchievements = Array.isArray(me?.profileAchievements) ? me.profileAchievements.length : null;
      if (profileAchievements !== null) {
        setAchievementCount(profileAchievements);
      }

      setProfileForm({
        displayName: me?.displayName || '',
        username: me?.username || '',
        bio: me?.bio || '',
        countryCode: me?.countryCode || '',
        stateCode: '',
        city: me?.city || '',
        locale: me?.locale || '',
        timezone: me?.timezone || '',
        avatarUrl: me?.avatarUrl || '',
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar perfil');
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void load('initial');
  }, [load]);

  useEffect(() => {
    let active = true;
    void localFirst<any[]>({
      key: `@profile/allAchievements`,
      fetcher: () => profileApi.getAllAchievements() as Promise<any[]>,
      staleMs: 24 * 60 * 60_000,
    })
      .then((achievements) => {
        if (!active) return;
        setAchievementCount(Array.isArray(achievements) ? achievements.length : 0);
      })
      .catch(() => {
        if (!active) return;
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!profileForm.countryCode) {
      setRegions([]);
      setCities([]);
      return;
    }
    void loadRegions(profileForm.countryCode);
  }, [loadRegions, profileForm.countryCode]);

  useEffect(() => {
    if (!profileForm.countryCode || !profileForm.stateCode) {
      setCities([]);
      return;
    }
    void loadCities(profileForm.countryCode, profileForm.stateCode);
  }, [loadCities, profileForm.countryCode, profileForm.stateCode]);

  const changeAvatar = useCallback(async () => {
    if (!user?.id || !profile?.id) return;

    setError(null);
    setSuccess(null);

    try {
      setUploadingAvatar(true);
      const imagePicker = await import('expo-image-picker').catch(() => null);
      if (!imagePicker) {
        throw new Error('El selector de imágenes no está disponible en este build.');
      }

      const permission = await imagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        throw new Error('Se requiere permiso para acceder a tus fotos');
      }

      const result = await imagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.6,
        base64: true,
      });

      if (result.canceled || !result.assets?.[0]) return;

      const asset = result.assets[0];
      if (!asset.base64) throw new Error('No se pudo leer la imagen seleccionada');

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
      if (!url) throw new Error('No se recibió URL del avatar');

      await profileApi.updateProfile(profile.id, {
        avatarUrl: url,
      });

      setProfile((prev: any) => ({ ...prev, avatarUrl: url }));
      setProfileForm((prev) => ({ ...prev, avatarUrl: url }));
      await load('refresh');
      setAvatarModalVisible(false);
      setSuccess(upload.Persisted ? 'Avatar cargado correctamente' : 'Avatar cargado y perfil actualizado');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar avatar');
    } finally {
      setUploadingAvatar(false);
    }
  }, [load, profile?.id, user?.id]);

  const saveProfile = useCallback(async () => {
    if (!profile?.id) return;

    try {
      setSavingProfile(true);
      setError(null);
      setSuccess(null);

      await profileApi.updateProfile(profile.id, {
        displayName: profileForm.displayName || undefined,
        username: profileForm.username || undefined,
        bio: profileForm.bio || undefined,
        countryCode: profileForm.countryCode || undefined,
        city: profileForm.city || undefined,
        locale: profileForm.locale || undefined,
        timezone: profileForm.timezone || undefined,
        avatarUrl: profileForm.avatarUrl || undefined,
      });

      setSuccess('Perfil actualizado correctamente');
      await load('refresh');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo actualizar perfil');
    } finally {
      setSavingProfile(false);
    }
  }, [load, profile?.id, profileForm]);

  const tokenBalance = Number(profile?.tokenBalance ?? profile?.tokens ?? 0);
  const profileLevel = Number(profile?.level ?? 1);
  const profileXp = Number(profile?.xp ?? 0);
  const reputation = Number(profile?.actor?.reputationScore ?? 0);
  const trustLevel = Number(profile?.actor?.trustLevel ?? 1);

  const selectedCountryLabel =
    countries.find((entry) => entry.isoCode === profileForm.countryCode)?.name ||
    profileForm.countryCode ||
    'Seleccionar país';

  const selectedRegionLabel =
    regions.find((entry) => entry.stateCode === profileForm.stateCode)?.name ||
    profileForm.stateCode ||
    'Seleccionar región';

  const selectedCityLabel = profileForm.city || 'Seleccionar ciudad';

  const selectorData = useMemo(() => {
    if (selectorOpen === 'country') {
      return countries.map((entry) => ({ key: entry.isoCode, label: `${entry.name} (${entry.isoCode})` }));
    }
    if (selectorOpen === 'region') {
      return regions.map((entry) => ({ key: entry.stateCode, label: `${entry.name} (${entry.stateCode})` }));
    }
    if (selectorOpen === 'city') {
      return cities.map((entry) => ({ key: entry.name, label: entry.name }));
    }
    return [];
  }, [cities, countries, regions, selectorOpen]);

  const onSelectOption = (value: string) => {
    if (selectorOpen === 'country') {
      setProfileForm((prev) => ({ ...prev, countryCode: value, stateCode: '', city: '' }));
    } else if (selectorOpen === 'region') {
      setProfileForm((prev) => ({ ...prev, stateCode: value, city: '' }));
    } else if (selectorOpen === 'city') {
      setProfileForm((prev) => ({ ...prev, city: value }));
    }
    setSelectorOpen(null);
  };

  const onOpenSelector = useCallback((kind: SelectorKind) => {
    if (kind === 'country' && countries.length === 0 && !loadingCountries) {
      void loadCountries();
    }
    setSelectorOpen(kind);
  }, [countries.length, loadCountries, loadingCountries]);

  return (
    <>
      <ApiDataTab
        title="menu.items.Profile"
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRefresh={() => void load('refresh')}
        header={{
          chips: [
            { key: 'level', icon: 'star', label: 'Nivel', value: profileLevel, tone: 'cta' },
            { key: 'xp', icon: 'flash', label: 'XP', value: profileXp, tone: 'info' },
            { key: 'reputation', icon: 'trophy', label: 'Reputación', value: reputation, tone: 'success' },
          ],
        }}
        contentContainerStyle={{
          paddingHorizontal: hasProfile ? Math.max(12, responsive.gutter) : 0,
          gap: Math.max(10, responsive.gap),
          paddingBottom: Math.max(20, responsive.gutter + 8),
        }}
      >
        {hasProfile ? (
          <>
            {success ? <ThemedText style={[styles.success, { color: palette.collectorSuccess }]}>{success}</ThemedText> : null}

            <View
              style={[
                styles.heroSection,
                {
                  borderColor: withAlpha(palette.accentGold, 0.34),
                  backgroundColor: withAlpha(palette.accentGold, 0.04),
                },
              ]}
            >
              <View style={styles.profileRow}>
                <Pressable onPress={() => setAvatarModalVisible(true)}>
                  {profileForm.avatarUrl ? (
                    <Image source={{ uri: profileForm.avatarUrl }} style={[styles.avatarImage, { borderColor: palette.collectorBorderStrong }]} />
                  ) : (
                    <View style={[styles.avatar, { backgroundColor: palette.actionBlue }]}>
                      <ThemedText style={[styles.avatarText, { color: palette.primaryForeground }]}>
                        {(profileForm.displayName || displayName).slice(0, 1).toUpperCase()}
                      </ThemedText>
                    </View>
                  )}
                </Pressable>

                <View style={styles.profileMeta}>
                  <ThemedText style={[styles.name, { color: palette.collectorTextHeading }]}>{profileForm.displayName || displayName}</ThemedText>
                  <ThemedText style={[styles.role, { color: palette.collectorTextMeta }]}>{profile?.actor?.role || user?.displayRole || user?.role || '—'}</ThemedText>
                  <ThemedText style={[styles.avatarHint, { color: palette.collectorTextMeta }]}>Toca el avatar para ver opciones</ThemedText>
                </View>
              </View>
            </View>

            <View style={styles.formSection}>
              <View style={styles.formGrid}>
                <Field label="Display Name" value={profileForm.displayName} onChange={(value) => setProfileForm((prev) => ({ ...prev, displayName: value }))} palette={palette} />
                <Field label="Username" value={profileForm.username} onChange={(value) => setProfileForm((prev) => ({ ...prev, username: value }))} palette={palette} />
                <Field label="Bio" value={profileForm.bio} onChange={(value) => setProfileForm((prev) => ({ ...prev, bio: value }))} palette={palette} multiline />

                <SelectorField
                  label="País"
                  value={loadingCountries ? 'Cargando países...' : selectedCountryLabel}
                  onPress={() => onOpenSelector('country')}
                  disabled={loadingCountries}
                  palette={palette}
                />
                <SelectorField
                  label="Región"
                  value={loadingRegions ? 'Cargando regiones...' : selectedRegionLabel}
                  onPress={() => onOpenSelector('region')}
                  disabled={!profileForm.countryCode || loadingRegions || regions.length === 0}
                  palette={palette}
                />
                <SelectorField
                  label="Ciudad"
                  value={loadingCities ? 'Cargando ciudades...' : selectedCityLabel}
                  onPress={() => onOpenSelector('city')}
                  disabled={!profileForm.countryCode || !profileForm.stateCode || loadingCities || cities.length === 0}
                  palette={palette}
                />

                <Field label="Locale" value={profileForm.locale} onChange={(value) => setProfileForm((prev) => ({ ...prev, locale: value }))} palette={palette} />
                <Field label="Timezone" value={profileForm.timezone} onChange={(value) => setProfileForm((prev) => ({ ...prev, timezone: value }))} palette={palette} />
              </View>

              <TouchableOpacity
                style={[styles.primaryButton, { borderColor: palette.collectorBorderStrong, backgroundColor: palette.collectorSurfaceAlt }]}
                onPress={() => void saveProfile()}
                disabled={savingProfile}
              >
                <ThemedText style={[styles.primaryButtonText, { color: palette.actionBlue }]}>
                  {savingProfile ? 'Guardando perfil...' : 'Guardar perfil'}
                </ThemedText>
              </TouchableOpacity>
            </View>

            <View
              style={[
                styles.metricsSection,
                {
                  borderColor: withAlpha(palette.ivoryWhite, 0.16),
                  backgroundColor: withAlpha(palette.ivoryWhite, 0.02),
                },
              ]}
            >
              <View style={styles.actionList}>
                <MetricRow label="Nivel" value={String(profileLevel)} palette={palette} />
                <MetricRow label="XP" value={String(profileXp)} palette={palette} />
                <MetricRow label="Tokens" value={String(tokenBalance)} palette={palette} />
                <MetricRow label="Reputación" value={String(reputation)} palette={palette} />
                <MetricRow label="Trust Level" value={String(trustLevel)} palette={palette} />
                <MetricRow label="Logros" value={String(achievementCount)} palette={palette} />
                <MetricRow label="Email" value={user?.email || '—'} palette={palette} />
                <MetricRow label="Actor ID" value={profile?.actor?.id || '—'} palette={palette} />
              </View>

              <TouchableOpacity
                style={[styles.logoutButton, { borderColor: palette.collectorBorderStrong, backgroundColor: palette.collectorSurfaceAlt }]}
                onPress={() => logout()}
              >
                <ThemedText style={[styles.logoutText, { color: palette.collectorDanger }]}>Cerrar sesión</ThemedText>
              </TouchableOpacity>
            </View>
          </>
        ) : null}

        <View
          style={[
            styles.settingsShell,
            {
              borderColor: withAlpha(palette.ivoryWhite, 0.16),
              backgroundColor: withAlpha(palette.ivoryWhite, 0.02),
            },
          ]}
        >
          <SettingsContent />
        </View>
      </ApiDataTab>

      <Modal visible={avatarModalVisible} transparent animationType="fade" onRequestClose={() => setAvatarModalVisible(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setAvatarModalVisible(false)}>
          <Pressable style={[styles.modalCard, { backgroundColor: palette.collectorSurface, borderColor: palette.collectorBorderStrong }]} onPress={() => undefined}>
            {profileForm.avatarUrl ? (
              <Image source={{ uri: profileForm.avatarUrl }} style={[styles.avatarPreview, { borderColor: palette.collectorBorderStrong }]} />
            ) : (
              <View style={[styles.avatarPreviewFallback, { backgroundColor: palette.actionBlue }]}>
                <ThemedText style={[styles.avatarText, { color: palette.primaryForeground }]}>
                  {(profileForm.displayName || displayName).slice(0, 1).toUpperCase()}
                </ThemedText>
              </View>
            )}

            <TouchableOpacity
              style={[styles.modalAction, { borderColor: palette.collectorBorderStrong, backgroundColor: palette.collectorSurfaceAlt }]}
              onPress={() => void changeAvatar()}
              disabled={uploadingAvatar}
            >
              <ThemedText style={[styles.modalActionText, { color: palette.actionBlue }]}>
                {uploadingAvatar ? 'Subiendo avatar...' : 'Cambiar avatar'}
              </ThemedText>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.modalAction, { borderColor: palette.collectorBorderSoft, backgroundColor: palette.collectorSurfaceAlt }]}
              onPress={() => setAvatarModalVisible(false)}
            >
              <ThemedText style={[styles.modalActionText, { color: palette.collectorTextMeta }]}>Cerrar</ThemedText>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={Boolean(selectorOpen)} transparent animationType="fade" onRequestClose={() => setSelectorOpen(null)}>
        <Pressable style={styles.modalOverlay} onPress={() => setSelectorOpen(null)}>
          <Pressable style={[styles.modalCard, { backgroundColor: palette.collectorSurface, borderColor: palette.collectorBorderStrong }]} onPress={() => undefined}>
            <ThemedText style={[styles.modalTitle, { color: palette.collectorTextHeading }]}>Seleccionar</ThemedText>
            <FlatList
              data={selectorData}
              keyExtractor={(item) => item.key}
              style={styles.selectorList}
              initialNumToRender={20}
              maxToRenderPerBatch={20}
              windowSize={5}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.selectorItem, { borderBottomColor: palette.collectorBorderSoft }]}
                  onPress={() => onSelectOption(item.key)}
                >
                  <ThemedText style={[styles.selectorText, { color: palette.collectorTextBody }]}>{item.label}</ThemedText>
                </TouchableOpacity>
              )}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

function MetricRow({
  label,
  value,
  palette,
}: {
  label: string;
  value: string;
  palette: ReturnType<typeof useThemePalette>;
}) {
  return (
    <View style={styles.actionRow}>
      <ThemedText style={[styles.actionLabel, { color: palette.collectorTextHeading }]}>{label}</ThemedText>
      <ThemedText style={[styles.actionValue, { color: palette.collectorTextMeta }]} numberOfLines={1}>
        {value}
      </ThemedText>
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
      <ThemedText style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>{label}</ThemedText>
      <TextInput
        value={value}
        onChangeText={onChange}
        multiline={multiline}
        style={[
          styles.input,
          multiline ? styles.inputMultiline : null,
          {
            borderColor: palette.collectorBorderStrong,
            color: palette.collectorTextHeading,
            backgroundColor: palette.collectorSurfaceAlt,
          },
        ]}
      />
    </View>
  );
}

function SelectorField({
  label,
  value,
  onPress,
  disabled,
  palette,
}: {
  label: string;
  value: string;
  onPress: () => void;
  disabled?: boolean;
  palette: ReturnType<typeof useThemePalette>;
}) {
  return (
    <View style={styles.fieldWrap}>
      <ThemedText style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>{label}</ThemedText>
      <TouchableOpacity
        style={[
          styles.selectInput,
          {
            borderColor: palette.collectorBorderStrong,
            backgroundColor: palette.collectorSurfaceAlt,
            opacity: disabled ? 0.55 : 1,
          },
        ]}
        disabled={disabled}
        onPress={onPress}
      >
        <ThemedText style={[styles.selectText, { color: palette.collectorTextHeading }]} numberOfLines={1}>
          {value}
        </ThemedText>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  success: { fontSize: 11, fontWeight: '600', letterSpacing: 1.1, textTransform: 'uppercase' },
  heroSection: {
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
    marginBottom: 8,
  },
  formSection: { gap: 10 },
  metricsSection: {
    paddingTop: 10,
    paddingBottom: 10,
    paddingHorizontal: 12,
    gap: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
  },
  settingsShell: {
    marginTop: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 2,
  },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  avatarImage: { width: 72, height: 72, borderRadius: 36, borderWidth: StyleSheet.hairlineWidth },
  profileMeta: { flex: 1, gap: 2 },
  avatarText: { fontWeight: '700', fontSize: 20 },
  name: {
    fontFamily: Fonts.serif,
    fontSize: 27,
    lineHeight: 30,
    letterSpacing: 0.2,
  },
  role: { fontSize: 11, textTransform: 'uppercase', letterSpacing: 1.1, fontWeight: '600' },
  avatarHint: { fontSize: 11, opacity: 0.78 },
  formGrid: { gap: 10 },
  fieldWrap: { gap: 6 },
  fieldLabel: { fontSize: 10, letterSpacing: 1.2, textTransform: 'uppercase', fontWeight: '600' },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 13,
  },
  inputMultiline: { minHeight: 86, textAlignVertical: 'top' },
  selectInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  selectText: { fontSize: 13 },
  actionList: { gap: 2 },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    minHeight: 34,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.1)',
    paddingVertical: 4,
  },
  actionLabel: { fontSize: 11, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 },
  actionValue: { fontSize: 12, flexShrink: 1, textAlign: 'right', fontVariant: ['tabular-nums'] },
  primaryButton: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, paddingVertical: 11, alignItems: 'center' },
  primaryButtonText: { fontSize: 13, fontWeight: '700', letterSpacing: 0.4 },
  logoutButton: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  logoutText: { fontSize: 14, fontWeight: '600' },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  modalCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    padding: 14,
    gap: 10,
    maxHeight: '80%',
  },
  avatarPreview: {
    width: 180,
    height: 180,
    borderRadius: 90,
    borderWidth: StyleSheet.hairlineWidth,
    alignSelf: 'center',
  },
  avatarPreviewFallback: {
    width: 180,
    height: 180,
    borderRadius: 90,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalAction: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    minHeight: 42,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalActionText: {
    fontSize: 14,
    fontWeight: '700',
  },
  modalTitle: {
    fontFamily: Fonts.serifSemiBold,
    fontSize: 22,
    letterSpacing: 0.2,
  },
  selectorList: {
    maxHeight: 320,
  },
  selectorItem: {
    minHeight: 44,
    justifyContent: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 2,
  },
  selectorText: {
    fontSize: 14,
  },
});
