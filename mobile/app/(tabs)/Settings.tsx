import { profileApi } from '@collexionis/lib';
import { getMyProfileLocalFirst } from '@/utils/profile-local-first';
import { ThemedText } from '@/components/ui/themed-text';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTheme } from '@/contexts/ThemeContext';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';
import { useBiometrics } from '@/hooks/use-biometrics';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Switch, TextInput, TouchableOpacity, View } from 'react-native';

type OptionalUpdatesModule = {
	runtimeVersion?: string;
	manifest?: {
		android?: { versionCode?: number | string };
		ios?: { buildNumber?: string };
	};
	updateId?: string;
	channel?: string;
};

const FALLBACK_LANGUAGE_LABELS: Record<string, string> = {
	es: 'Español',
	en: 'English',
	pt: 'Português',
	fr: 'Français',
	de: 'Deutsch',
	it: 'Italiano',
	nl: 'Nederlands',
	ru: 'Русский',
	uk: 'Українська',
	tr: 'Türkçe',
	ar: 'العربية',
	hi: 'हिन्दी',
	zh: '中文',
	ja: '日本語',
	ko: '한국어',
	id: 'Bahasa Indonesia',
	ms: 'Bahasa Melayu',
	th: 'ไทย',
	vi: 'Tiếng Việt',
	pl: 'Polski',
	cs: 'Čeština',
	sv: 'Svenska',
	no: 'Norsk',
	da: 'Dansk',
	fi: 'Suomi',
};

function getLanguageDisplayName(code: string, uiLocale: string): string {
	const normalizedCode = code.toLowerCase();
	const shortCode = normalizedCode.split('-')[0];

	try {
		const displayNames = new Intl.DisplayNames([uiLocale, shortCode, 'en'], { type: 'language' });
		const localized = displayNames.of(shortCode);
		if (localized) return localized;
	} catch {
		// noop
	}

	return FALLBACK_LANGUAGE_LABELS[shortCode] || shortCode.toUpperCase();
}

export function SettingsContent() {
	const palette = useThemePalette();
	const { user, actorId, logout } = useAuth();
	const { theme } = useTheme();
	const { setTheme } = useTheme();
	const { locale, setLocale, availableLocales, t } = useI18n();
	const [themeSelectorOpen, setThemeSelectorOpen] = useState(false);
	const [languageSelectorOpen, setLanguageSelectorOpen] = useState(false);
	const [updateResult, setUpdateResult] = useState<string>('');
	const [checkingUpdates, setCheckingUpdates] = useState(false);
	const [updateAvailable, setUpdateAvailable] = useState(false);
	const [cameraPermissionStatus, setCameraPermissionStatus] = useState<'granted' | 'denied' | 'undetermined'>('undetermined');
	const [pushPermissionStatus, setPushPermissionStatus] = useState<'granted' | 'denied' | 'undetermined'>('undetermined');
	const [deviceActionResult, setDeviceActionResult] = useState('');
	const [requestingCamera, setRequestingCamera] = useState(false);
	const [requestingPush, setRequestingPush] = useState(false);
	const [verifyingBiometric, setVerifyingBiometric] = useState(false);
	const [profileData, setProfileData] = useState<any>(null);
	const [profileSettingsBusy, setProfileSettingsBusy] = useState(false);
	const [profileSettingsMessage, setProfileSettingsMessage] = useState('');
	const [preferredCurrency, setPreferredCurrency] = useState('USD');
	const [notificationsEnabled, setNotificationsEnabled] = useState(true);
	const biometrics = useBiometrics();

	const localeOptions = useMemo(
		() =>
			availableLocales.map((code) => ({
				key: code,
				label: getLanguageDisplayName(code, locale),
			})),
		[availableLocales, locale]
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

	const permissionStatusLabel = useCallback(
		(status: 'granted' | 'denied' | 'undetermined') => {
			if (status === 'granted') return t('settings.devicePermissions.statusGranted');
			if (status === 'denied') return t('settings.devicePermissions.statusDenied');
			return t('settings.devicePermissions.statusUndetermined');
		},
		[t]
	);

	const refreshPermissionStatus = useCallback(async () => {
		try {
			const [camera, push] = await Promise.all([
				ImagePicker.getCameraPermissionsAsync(),
				Notifications.getPermissionsAsync(),
			]);

			setCameraPermissionStatus(camera.status);
			setPushPermissionStatus(push.status);
		} catch {
			setCameraPermissionStatus('undetermined');
			setPushPermissionStatus('undetermined');
		}
	}, []);

	const requestCameraPermission = useCallback(async () => {
		setRequestingCamera(true);
		setDeviceActionResult('');

		try {
			const result = await ImagePicker.requestCameraPermissionsAsync();
			setCameraPermissionStatus(result.status);
			setDeviceActionResult(
				result.granted ? t('settings.devicePermissions.cameraGranted') : t('settings.devicePermissions.cameraDenied')
			);
		} catch {
			setDeviceActionResult(t('settings.devicePermissions.cameraError'));
		} finally {
			setRequestingCamera(false);
		}
	}, [t]);

	const requestPushPermission = useCallback(async () => {
		setRequestingPush(true);
		setDeviceActionResult('');

		try {
			const result = await Notifications.requestPermissionsAsync();
			setPushPermissionStatus(result.status);
			setDeviceActionResult(
				result.granted ? t('settings.devicePermissions.pushGranted') : t('settings.devicePermissions.pushDenied')
			);
		} catch {
			setDeviceActionResult(t('settings.devicePermissions.pushError'));
		} finally {
			setRequestingPush(false);
		}
	}, [t]);

	const verifyBiometricNow = useCallback(async () => {
		setVerifyingBiometric(true);
		setDeviceActionResult('');

		try {
			const ok = await biometrics.authenticate(t('settings.devicePermissions.biometricPrompt'));
			setDeviceActionResult(ok ? t('settings.devicePermissions.biometricOk') : t('settings.devicePermissions.biometricCancelled'));
		} catch {
			setDeviceActionResult(t('settings.devicePermissions.biometricError'));
		} finally {
			setVerifyingBiometric(false);
		}
	}, [biometrics.authenticate, t]);

	const disableBiometricAccess = useCallback(async () => {
		setDeviceActionResult('');
		await biometrics.disableBiometricLogin();
		setDeviceActionResult(t('settings.devicePermissions.biometricDisabled'));
	}, [biometrics.disableBiometricLogin, t]);

	const runtimeVersion = String((Constants as any)?.expoConfig?.runtimeVersion || 'unknown');
	const appVersion = String((Constants as any)?.expoConfig?.version || 'unknown');
	const buildVersion = String((Constants as any)?.expoConfig?.android?.versionCode || (Constants as any)?.expoConfig?.ios?.buildNumber || 'unknown');
	const updateId = 'embedded';
	const releaseChannel = String((Constants as any)?.expoConfig?.updates?.channel || 'unknown');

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
		} catch (error: any) {
			setUpdateAvailable(false);
			setUpdateResult(`${t('settings.updateError')} · ${error?.message || 'unknown'}`);
		}
	}, [t]);

	const loadProfileData = useCallback(async () => {
		if (!user?.id) return;
		try {
			const profile = await getMyProfileLocalFirst(user.id, {
				onLocalHit: (snap) => {
					setProfileData(snap);
					setPreferredCurrency((snap as any)?.userSettings?.preferredCurrency || 'USD');
					setNotificationsEnabled((snap as any)?.userSettings?.notificationsEnabled ?? true);
				},
			});
			setProfileData(profile);
			setPreferredCurrency(profile?.userSettings?.preferredCurrency || 'USD');
			setNotificationsEnabled(profile?.userSettings?.notificationsEnabled ?? true);
		} catch {
			setProfileData(null);
		}
	}, [user?.id]);

	const saveProfileSettings = useCallback(async () => {
		if (!profileData?.id) {
			setProfileSettingsMessage('No se encontró profile para guardar preferencias');
			return;
		}

		try {
			setProfileSettingsBusy(true);
			setProfileSettingsMessage('');
			const payload = {
				language: locale,
				theme: (theme || 'DARK').toUpperCase() as 'LIGHT' | 'DARK' | 'SYSTEM',
				notificationsEnabled,
				preferredCurrency: preferredCurrency.toUpperCase(),
			};

			if (profileData?.userSettings?.id) {
				await profileApi.updateProfileSettings(profileData.id, payload);
			} else {
				await profileApi.createProfileSettings(profileData.id, payload);
			}

			// Mark this user's currency as explicitly chosen so the login seeder
			// never overrides it again with a locale-detected value.
			if (user?.id) {
				await AsyncStorage.setItem(`@currency_seeded:${user.id}`, '1').catch(() => null);
			}

			setProfileSettingsMessage('Preferencias guardadas correctamente');
			await loadProfileData();
		} catch (error: any) {
			setProfileSettingsMessage(error?.message || 'No se pudieron guardar preferencias');
		} finally {
			setProfileSettingsBusy(false);
		}
	}, [loadProfileData, locale, notificationsEnabled, preferredCurrency, profileData?.id, profileData?.userSettings?.id, theme]);

	useEffect(() => {
		void checkUpdateAvailability();
		void refreshPermissionStatus();
		void biometrics.refreshStatus();
		void loadProfileData();
	}, [biometrics.refreshStatus, checkUpdateAvailability, loadProfileData, refreshPermissionStatus]);

	const checkAppUpdates = async () => {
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
		} catch (error: any) {
			setUpdateResult(`${t('settings.updateError')} · ${error?.message || 'unknown'}`);
		} finally {
			setCheckingUpdates(false);
		}
	};

	return (
		<>
			<View style={styles.section}>
				<ThemedText style={[styles.sectionTitle, { color: palette.ivoryWhite }]}>{t('settings.account')}</ThemedText>
				<View style={styles.themeList}>
					<View style={[styles.themeCard, { borderColor: palette.steelGray, backgroundColor: `${palette.card}80` }]}>
						<View style={styles.metaColumn}>
							<ThemedText style={[styles.themeLabel, { color: palette.ivoryWhite }]}>{profileData?.displayName || user?.email || 'Usuario'}</ThemedText>
							<ThemedText style={[styles.themeMeta, { color: palette.textSecondary }]}>{user?.email || '—'}</ThemedText>
							<ThemedText style={[styles.themeMeta, { color: palette.textSecondary }]}>Role: {profileData?.actor?.role || user?.displayRole || user?.role || '—'}</ThemedText>
							<ThemedText style={[styles.themeMeta, { color: palette.textSecondary }]}>Actor: {actorId || profileData?.actor?.id || '—'}</ThemedText>
						</View>
					</View>

					<View style={[styles.themeCard, { borderColor: palette.steelGray, backgroundColor: `${palette.card}80` }]}>
						<View style={styles.metaColumn}>
							<ThemedText style={[styles.themeLabel, { color: palette.ivoryWhite }]}>Preferencias de perfil</ThemedText>
							<ThemedText style={[styles.themeMeta, { color: palette.textSecondary }]}>Idioma: {activeLocaleLabel}</ThemedText>
							<ThemedText style={[styles.themeMeta, { color: palette.textSecondary }]}>Tema: {activeThemeLabel}</ThemedText>
						</View>
					</View>

					<View style={[styles.themeCard, { borderColor: palette.uiListBorder, backgroundColor: palette.uiListBg, flexDirection: 'column', alignItems: 'stretch' }]}>
						<ThemedText style={[styles.themeMeta, { color: palette.textSecondary, marginBottom: 8 }]}>Moneda preferida</ThemedText>
						<TextInput
							value={preferredCurrency}
							onChangeText={(value) => setPreferredCurrency(value.toUpperCase())}
							style={[styles.input, { borderColor: palette.uiListBorder, color: palette.textPrimary, backgroundColor: `${palette.background}CC` }]}
							placeholder="USD"
							placeholderTextColor={palette.textSecondary}
						/>
					</View>

					<View style={[styles.themeCard, { borderColor: palette.uiListBorder, backgroundColor: palette.uiListBg }]}>
						<ThemedText style={[styles.themeLabel, { color: palette.textPrimary }]}>Notificaciones en perfil</ThemedText>
						<Switch value={notificationsEnabled} onValueChange={setNotificationsEnabled} />
					</View>

					<TouchableOpacity
						onPress={() => void saveProfileSettings()}
						style={[styles.themeCard, { borderColor: palette.accent, backgroundColor: palette.uiListBg }]}
						activeOpacity={0.7}
						disabled={profileSettingsBusy}
					>
						<ThemedText style={[styles.themeLabel, { color: palette.textPrimary }]}>Guardar preferencias de perfil</ThemedText>
						<ThemedText style={[styles.themeMeta, { color: palette.textSecondary }]}>{profileSettingsBusy ? t('settings.checkingUpdates') : t('settings.execute')}</ThemedText>
					</TouchableOpacity>

					{profileSettingsMessage ? (
						<View style={[styles.themeCard, { borderColor: palette.steelGray, backgroundColor: `${palette.card}80` }]}>
							<ThemedText style={[styles.themeMeta, { color: palette.textSecondary }]}>{profileSettingsMessage}</ThemedText>
						</View>
					) : null}

					<TouchableOpacity
						onPress={() => void logout()}
						style={[styles.themeCard, { borderColor: palette.destructive, backgroundColor: palette.uiListBg }]}
						activeOpacity={0.7}
					>
						<ThemedText style={[styles.themeLabel, { color: palette.textPrimary }]}>Cerrar sesión</ThemedText>
						<ThemedText style={[styles.themeMeta, { color: palette.textSecondary }]}>{t('settings.execute')}</ThemedText>
					</TouchableOpacity>
				</View>

				<ThemedText style={[styles.sectionTitle, { color: palette.ivoryWhite }]}>{t('settings.theme')}</ThemedText>
				<View style={styles.themeList}>
					<TouchableOpacity
						onPress={() => setThemeSelectorOpen((prev) => !prev)}
						style={[
							styles.themeCard,
							{
								borderColor: themeSelectorOpen ? palette.accent : palette.uiListBorder,
								backgroundColor: palette.uiListBg,
							},
						]}
						activeOpacity={0.7}
					>
						<ThemedText style={[styles.themeLabel, { color: palette.textPrimary }]}>{activeThemeLabel}</ThemedText>
						<ThemedText style={[styles.themeMeta, { color: palette.textSecondary }]}>
							{themeSelectorOpen ? '▲' : '▼'}
						</ThemedText>
					</TouchableOpacity>

					{themeSelectorOpen && (
						<View style={styles.optionList}>
							{themeOptions.map((option) => {
								const isActive = theme === option.key;
								return (
									<TouchableOpacity
										key={option.key}
										onPress={() => {
											setTheme(option.key);
											setThemeSelectorOpen(false);
										}}
										style={[
											styles.optionRow,
											{
												borderColor: isActive ? palette.accent : palette.uiListBorder,
												backgroundColor: isActive ? palette.accent : palette.uiListBg,
											},
										]}
									>
										<ThemedText style={[styles.optionLabel, { color: isActive ? palette.accentForeground : palette.textPrimary }]}>
											{option.label}
										</ThemedText>
									</TouchableOpacity>
								);
							})}
						</View>
					)}
				</View>

				<ThemedText style={[styles.sectionTitle, { color: palette.ivoryWhite, marginTop: 18 }]}>{t('settings.language')}</ThemedText>
				<View style={styles.themeList}>
					<TouchableOpacity
						onPress={() => setLanguageSelectorOpen((prev) => !prev)}
						style={[
							styles.themeCard,
							{
								borderColor: languageSelectorOpen ? palette.accent : palette.uiListBorder,
								backgroundColor: palette.uiListBg,
							},
						]}
						activeOpacity={0.7}
					>
						<ThemedText style={[styles.themeLabel, { color: palette.textPrimary }]}>{activeLocaleLabel}</ThemedText>
						<ThemedText style={[styles.themeMeta, { color: palette.textSecondary }]}>
							{languageSelectorOpen ? '▲' : '▼'}
						</ThemedText>
					</TouchableOpacity>

					{languageSelectorOpen && (
						<View style={styles.optionList}>
							{localeOptions.map((option) => {
								const isActive = locale === option.key;
								return (
									<TouchableOpacity
										key={option.key}
										onPress={() => {
											void setLocale(option.key);
											setLanguageSelectorOpen(false);
										}}
										style={[
											styles.optionRow,
											{
												borderColor: isActive ? palette.accent : palette.uiListBorder,
												backgroundColor: isActive ? palette.accent : palette.uiListBg,
											},
										]}
									>
										<ThemedText style={[styles.optionLabel, { color: isActive ? palette.accentForeground : palette.textPrimary }]}>
											{option.label}
										</ThemedText>
									</TouchableOpacity>
								);
							})}
						</View>
					)}
				</View>

				<ThemedText style={[styles.sectionTitle, { color: palette.ivoryWhite, marginTop: 18 }]}>{t('settings.appInfo')}</ThemedText>
				<View style={styles.themeList}>
					<View style={[styles.themeCard, { borderColor: palette.steelGray, backgroundColor: `${palette.card}80` }]}>
						<View style={styles.metaColumn}>
							<ThemedText style={[styles.themeLabel, { color: palette.ivoryWhite }]}>{t('preferences.labels.version')}</ThemedText>
							<ThemedText style={[styles.themeMeta, { color: palette.textSecondary }]}>{appVersion} ({buildVersion})</ThemedText>
							<ThemedText style={[styles.themeMeta, { color: palette.textSecondary }]}>{t('preferences.labels.runtime')}: {runtimeVersion}</ThemedText>
							<ThemedText style={[styles.themeMeta, { color: palette.textSecondary }]}>{t('preferences.labels.channel')}: {releaseChannel}</ThemedText>
							<ThemedText style={[styles.themeMeta, { color: palette.textSecondary }]}>updateId: {updateId}</ThemedText>
						</View>
					</View>

					<TouchableOpacity
						onPress={() => void checkAppUpdates()}
						style={[
							styles.themeCard,
							{
								borderColor: updateAvailable ? palette.accent : palette.uiListBorder,
								backgroundColor: updateAvailable ? palette.accent : palette.uiListBg,
							},
						]}
						activeOpacity={0.7}
						disabled={checkingUpdates || !updateAvailable}
					>
						<ThemedText style={[styles.themeLabel, { color: updateAvailable ? palette.accentForeground : palette.textSecondary }]}>{t('settings.checkUpdates')}</ThemedText>
						<ThemedText style={[styles.themeMeta, { color: updateAvailable ? palette.accentForeground : palette.textSecondary }]}>
							{checkingUpdates ? t('settings.checkingUpdates') : t('settings.execute')}
						</ThemedText>
					</TouchableOpacity>

					{updateResult ? (
						<View style={[styles.themeCard, { borderColor: palette.steelGray, backgroundColor: `${palette.card}80` }]}>
							<ThemedText style={[styles.themeMeta, { color: palette.textSecondary }]}>{updateResult}</ThemedText>
						</View>
					) : null}
				</View>

				<ThemedText style={[styles.sectionTitle, { color: palette.ivoryWhite, marginTop: 18 }]}>{t('settings.devicePermissions.title')}</ThemedText>
				<View style={styles.themeList}>
					<View style={[styles.themeCard, { borderColor: palette.steelGray, backgroundColor: `${palette.card}80` }]}>
						<View style={styles.metaColumn}>
							<ThemedText style={[styles.themeLabel, { color: palette.ivoryWhite }]}>{t('settings.devicePermissions.camera')}</ThemedText>
							<ThemedText style={[styles.themeMeta, { color: palette.textSecondary }]}>
								{permissionStatusLabel(cameraPermissionStatus)}
							</ThemedText>
						</View>
					</View>

					<TouchableOpacity
						onPress={() => void requestCameraPermission()}
						style={[styles.themeCard, { borderColor: palette.accent, backgroundColor: palette.uiListBg }]}
						activeOpacity={0.7}
						disabled={requestingCamera}
					>
						<ThemedText style={[styles.themeLabel, { color: palette.textPrimary }]}>{t('settings.devicePermissions.requestCamera')}</ThemedText>
						<ThemedText style={[styles.themeMeta, { color: palette.textSecondary }]}>{requestingCamera ? t('settings.checkingUpdates') : t('settings.execute')}</ThemedText>
					</TouchableOpacity>

					<View style={[styles.themeCard, { borderColor: palette.steelGray, backgroundColor: `${palette.card}80` }]}>
						<View style={styles.metaColumn}>
							<ThemedText style={[styles.themeLabel, { color: palette.ivoryWhite }]}>{t('settings.devicePermissions.push')}</ThemedText>
							<ThemedText style={[styles.themeMeta, { color: palette.textSecondary }]}>
								{permissionStatusLabel(pushPermissionStatus)}
							</ThemedText>
						</View>
					</View>

					<TouchableOpacity
						onPress={() => void requestPushPermission()}
						style={[styles.themeCard, { borderColor: palette.accent, backgroundColor: palette.uiListBg }]}
						activeOpacity={0.7}
						disabled={requestingPush}
					>
						<ThemedText style={[styles.themeLabel, { color: palette.textPrimary }]}>{t('settings.devicePermissions.requestPush')}</ThemedText>
						<ThemedText style={[styles.themeMeta, { color: palette.textSecondary }]}>{requestingPush ? t('settings.checkingUpdates') : t('settings.execute')}</ThemedText>
					</TouchableOpacity>

					<View style={[styles.themeCard, { borderColor: palette.steelGray, backgroundColor: `${palette.card}80` }]}>
						<View style={styles.metaColumn}>
							<ThemedText style={[styles.themeLabel, { color: palette.ivoryWhite }]}>{t('settings.devicePermissions.biometric')}</ThemedText>
							<ThemedText style={[styles.themeMeta, { color: palette.textSecondary }]}>
								{biometrics.isAvailable ? t('settings.devicePermissions.biometricAvailable') : t('settings.devicePermissions.biometricNotAvailable')}
							</ThemedText>
							<ThemedText style={[styles.themeMeta, { color: palette.textSecondary }]}>
								{biometrics.isEnabled ? t('settings.devicePermissions.biometricEnabled') : t('settings.devicePermissions.biometricDisabledHint')}
							</ThemedText>
						</View>
					</View>

					{biometrics.isAvailable && (
						<TouchableOpacity
							onPress={() => void verifyBiometricNow()}
							style={[styles.themeCard, { borderColor: palette.accent, backgroundColor: palette.uiListBg }]}
							activeOpacity={0.7}
							disabled={verifyingBiometric || biometrics.isChecking}
						>
							<ThemedText style={[styles.themeLabel, { color: palette.textPrimary }]}>{t('settings.devicePermissions.verifyBiometric')}</ThemedText>
							<ThemedText style={[styles.themeMeta, { color: palette.textSecondary }]}>{verifyingBiometric ? t('settings.checkingUpdates') : t('settings.execute')}</ThemedText>
						</TouchableOpacity>
					)}

					{biometrics.isEnabled && (
						<TouchableOpacity
							onPress={() => void disableBiometricAccess()}
							style={[styles.themeCard, { borderColor: palette.accent, backgroundColor: palette.uiListBg }]}
							activeOpacity={0.7}
						>
							<ThemedText style={[styles.themeLabel, { color: palette.textPrimary }]}>{t('settings.devicePermissions.disableBiometric')}</ThemedText>
							<ThemedText style={[styles.themeMeta, { color: palette.textSecondary }]}>{t('settings.execute')}</ThemedText>
						</TouchableOpacity>
					)}

					{deviceActionResult ? (
						<View style={[styles.themeCard, { borderColor: palette.steelGray, backgroundColor: `${palette.card}80` }]}>
							<ThemedText style={[styles.themeMeta, { color: palette.textSecondary }]}>{deviceActionResult}</ThemedText>
						</View>
					) : null}
				</View>
			</View>
		</>
	);
}

export default function SettingsScreen() {
	const { t } = useI18n();
	return (
		<ApiDataTab title={t('settings.title')} loading={false}>
			<SettingsContent />
		</ApiDataTab>
	);
}

const styles = StyleSheet.create({
	section: {
		paddingTop: 2,
	},
	sectionTitle: {
		fontSize: 20,
		fontWeight: '800',
		marginBottom: 8,
	},
	themeList: {
		gap: 0,
	},
	optionList: {
		gap: 0,
		paddingLeft: 10,
	},
	themeCard: {
		borderWidth: 1,
		borderRadius: 0,
		borderTopWidth: 0,
		borderLeftWidth: 0,
		borderRightWidth: 0,
		paddingVertical: 14,
		paddingHorizontal: 4,
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
	},
	optionRow: {
		borderWidth: 1,
		borderRadius: 0,
		borderTopWidth: 0,
		borderLeftWidth: 0,
		borderRightWidth: 0,
		paddingVertical: 12,
		paddingHorizontal: 4,
	},
	optionLabel: {
		fontSize: 14,
		fontWeight: '700',
	},
	themeLabel: {
		fontSize: 15,
		fontWeight: '700',
	},
	themeMeta: {
		fontSize: 12,
		fontWeight: '500',
	},
	metaColumn: {
		gap: 3,
		flex: 1,
	},
	input: {
		borderWidth: 1,
		borderRadius: 8,
		paddingHorizontal: 10,
		paddingVertical: 8,
		fontSize: 13,
	},
});
