import { profileApi } from '@collexionis/lib';
import { getMyProfileLocalFirst } from '@/utils/profile-local-first';
import { localFirst } from '@/utils/local-first-cache';
import { ThemedText } from '@/components/ui/themed-text';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { useAuth } from '@/contexts/AuthContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Switch, TextInput, TouchableOpacity, View } from 'react-native';

export default function OrgSettingsScreen() {
	const palette = useThemePalette();
	const { user } = useAuth();
	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [success, setSuccess] = useState<string | null>(null);
	const [organizationId, setOrganizationId] = useState<string | null>(null);
	const [form, setForm] = useState({
		language: 'es',
		theme: 'DARK' as 'LIGHT' | 'DARK' | 'SYSTEM',
		notificationsEnabled: true,
		preferredCurrency: 'USD',
	});

	const load = useCallback(async () => {
		if (!user?.id) {
			setLoading(false);
			return;
		}

		try {
			setLoading(true);
			setError(null);
			setSuccess(null);
			const me = await getMyProfileLocalFirst(user.id);
			const orgId = me?.actor?.organizationId || null;
			setOrganizationId(orgId);

			if (!orgId) {
				setLoading(false);
				return;
			}

			const settings = await localFirst<any>({
				key: `@profile/orgSettings:${orgId}`,
				fetcher: () => profileApi.getOrganizationSettings(orgId),
				staleMs: 30 * 60_000,
			}).catch(() => null);
			if (settings) {
				setForm({
					language: settings.language || 'es',
					theme: settings.theme || 'DARK',
					notificationsEnabled: settings.notificationsEnabled ?? true,
					preferredCurrency: settings.preferredCurrency || 'USD',
				});
			}
		} catch (e) {
			setError(e instanceof Error ? e.message : 'No se pudieron cargar las configuraciones de organización');
		} finally {
			setLoading(false);
		}
	}, [user?.id]);

	const save = useCallback(async () => {
		if (!organizationId) {
			setError('No hay organización vinculada para este usuario.');
			return;
		}

		try {
			setSaving(true);
			setError(null);
			setSuccess(null);
			const payload = {
				language: form.language,
				theme: form.theme,
				notificationsEnabled: form.notificationsEnabled,
				preferredCurrency: form.preferredCurrency.toUpperCase(),
			};

			await profileApi.updateOrganizationSettings(organizationId, payload).catch(async () => {
				await profileApi.createOrganizationSettings(organizationId, payload);
			});

			setSuccess('Configuración de organización guardada correctamente.');
		} catch (e) {
			setError(e instanceof Error ? e.message : 'No se pudo guardar la configuración de organización');
		} finally {
			setSaving(false);
		}
	}, [form, organizationId]);

	useEffect(() => {
		void load();
	}, [load]);

	return (
		<ApiDataTab title="menu.items.OrgSettings" loading={loading} error={error} onRefresh={() => void load()}>
			{!organizationId ? (
				<ThemedText style={[styles.message, { color: palette.textSecondary }]}>Este usuario no tiene organización vinculada.</ThemedText>
			) : (
				<View style={styles.content}>
					<View style={[styles.section, { borderColor: palette.steelGray, backgroundColor: `${palette.card}66` }]}>
						<ThemedText style={[styles.sectionTitle, { color: palette.ivoryWhite }]}>Identidad y Preferencias</ThemedText>
					<Field label="Idioma" value={form.language} onChange={(value) => setForm((prev) => ({ ...prev, language: value }))} palette={palette} />
					<Field
						label="Tema (LIGHT|DARK|SYSTEM)"
						value={form.theme}
						onChange={(value) => setForm((prev) => ({ ...prev, theme: (value || 'DARK') as 'LIGHT' | 'DARK' | 'SYSTEM' }))}
						palette={palette}
					/>
					<Field
						label="Moneda preferida (ISO, ej: USD)"
						value={form.preferredCurrency}
						onChange={(value) => setForm((prev) => ({ ...prev, preferredCurrency: value.toUpperCase() }))}
						palette={palette}
					/>
					</View>

					<View style={[styles.section, { borderColor: palette.steelGray, backgroundColor: `${palette.card}4D` }]}>
						<View style={styles.switchRow}>
						<ThemedText style={[styles.switchLabel, { color: palette.ivoryWhite }]}>Notificaciones</ThemedText>
						<Switch
							value={form.notificationsEnabled}
							onValueChange={(value) => setForm((prev) => ({ ...prev, notificationsEnabled: value }))}
						/>
						</View>
					</View>

					<TouchableOpacity
						style={[styles.saveButton, { borderColor: palette.steelGray, backgroundColor: `${palette.card}99` }]}
						onPress={() => void save()}
						disabled={saving}
					>
						<ThemedText style={[styles.saveText, { color: palette.ivoryWhite }]}>
							{saving ? 'Guardando...' : 'Guardar configuración de organización'}
						</ThemedText>
					</TouchableOpacity>

					{success ? <ThemedText style={[styles.message, { color: palette.accent }]}>{success}</ThemedText> : null}
				</View>
			)}
		</ApiDataTab>
	);
}

function Field({
	label,
	value,
	onChange,
	palette,
}: {
	label: string;
	value: string;
	onChange: (value: string) => void;
	palette: ReturnType<typeof useThemePalette>;
}) {
	return (
		<View style={styles.fieldWrap}>
			<ThemedText style={[styles.fieldLabel, { color: palette.textSecondary }]}>{label}</ThemedText>
			<TextInput
				value={value}
				onChangeText={onChange}
				style={[styles.input, { borderColor: palette.steelGray, color: palette.ivoryWhite, backgroundColor: `${palette.background}CC` }]}
			/>
		</View>
	);
}

const styles = StyleSheet.create({
	content: {
		gap: 12,
	},
	section: {
		borderWidth: 1,
		borderRadius: 10,
		padding: 14,
		gap: 12,
	},
	sectionTitle: {
		fontSize: 13,
		fontWeight: '700',
	},
	message: {
		fontSize: 13,
		fontWeight: '500',
	},
	fieldWrap: {
		gap: 7,
	},
	fieldLabel: {
		fontSize: 12,
		fontWeight: '600',
	},
	input: {
		borderWidth: 1,
		borderRadius: 8,
		paddingHorizontal: 10,
		paddingVertical: 9,
		fontSize: 13,
	},
	switchRow: {
		flexDirection: 'row',
		justifyContent: 'space-between',
		alignItems: 'center',
	},
	switchLabel: {
		fontSize: 14,
		fontWeight: '500',
	},
	saveButton: {
		borderWidth: 1,
		borderRadius: 10,
		paddingVertical: 10,
		alignItems: 'center',
	},
	saveText: {
		fontSize: 14,
		fontWeight: '700',
	},
});
