import { ThemedText } from '@/components/ui/themed-text';
import { LEGAL_VERSIONS, type LegalDocumentId } from '@/constants/legal-versions';
import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useLegalConsentStatus, type ConsentableDocumentId } from '@/hooks/use-legal-consent';
import { useState } from 'react';
import { Linking, StyleSheet, TouchableOpacity, View } from 'react-native';

/**
 * Legal documents exposed in Settings. Order is the one we want users to see.
 */
const DOC_ORDER: readonly LegalDocumentId[] = [
	'TERMS',
	'PRIVACY',
	'COOKIES',
	'DMCA',
	'COMMUNITY',
	'MARKETPLACE',
	'ECONOMY',
	'ACCOUNT_DELETION',
] as const;

const LABEL_KEYS: Record<LegalDocumentId, string> = {
	TERMS: 'settings.legal.docs.terms',
	PRIVACY: 'settings.legal.docs.privacy',
	COOKIES: 'settings.legal.docs.cookies',
	DMCA: 'settings.legal.docs.dmca',
	COMMUNITY: 'settings.legal.docs.community',
	MARKETPLACE: 'settings.legal.docs.marketplace',
	ECONOMY: 'settings.legal.docs.economy',
	ACCOUNT_DELETION: 'settings.legal.docs.accountDeletion',
};

export function LegalSettings() {
	const palette = useThemePalette();
	const { t, locale } = useI18n();
	const { statuses, loading, reAccept } = useLegalConsentStatus();
	const [busyId, setBusyId] = useState<ConsentableDocumentId | null>(null);
	const [actionResult, setActionResult] = useState<string>('');

	const formatDate = (iso: string): string => {
		try {
			return new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(new Date(`${iso}T00:00:00Z`));
		} catch {
			return iso;
		}
	};

	const openDoc = async (url: string) => {
		try {
			await Linking.openURL(url);
		} catch {
			setActionResult(t('settings.legal.openError'));
		}
	};

	const needsReAccept = statuses.filter((s) => s.needsReAccept);

	const handleReAccept = async (id: ConsentableDocumentId) => {
		setBusyId(id);
		setActionResult('');
		const result = await reAccept(id);
		setBusyId(null);
		setActionResult(
			result.success
				? t('settings.legal.reAcceptSuccess')
				: `${t('settings.legal.reAcceptError')} · ${result.error}`,
		);
	};

	return (
		<View style={styles.section}>
			<ThemedText style={[styles.sectionTitle, { color: palette.ivoryWhite, marginTop: 18 }]}>
				{t('settings.legal.sectionTitle')}
			</ThemedText>

			{!loading && needsReAccept.length > 0 ? (
				<View
					style={[
						styles.themeCard,
						{
							borderColor: palette.accent,
							backgroundColor: `${palette.card}80`,
						},
					]}
				>
					<ThemedText style={[styles.themeLabel, { color: palette.ivoryWhite }]}>
						{t('settings.legal.updatesAvailableTitle')}
					</ThemedText>
					<ThemedText style={[styles.themeMeta, { color: palette.textSecondary, marginTop: 4 }]}>
						{t('settings.legal.updatesAvailableHint')}
					</ThemedText>
					{needsReAccept.map((s) => {
						const doc = LEGAL_VERSIONS[s.id];
						return (
							<View key={`re-${s.id}`} style={{ marginTop: 10 }}>
								<ThemedText style={[styles.themeMeta, { color: palette.textSecondary }]}>
									{`${t(LABEL_KEYS[s.id])} · ${t('settings.legal.yourVersion')} ${s.acceptedVersion} → ${t('settings.legal.newVersion')} ${s.currentVersion}`}
								</ThemedText>
								<View style={{ flexDirection: 'row', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
									<TouchableOpacity
										onPress={() => void openDoc(doc.url)}
										style={[
											styles.smallBtn,
											{ borderColor: palette.uiListBorder, backgroundColor: palette.uiListBg },
										]}
										activeOpacity={0.7}
									>
										<ThemedText style={[styles.smallBtnLabel, { color: palette.textPrimary }]}>
											{t('settings.legal.readAction')}
										</ThemedText>
									</TouchableOpacity>
									<TouchableOpacity
										onPress={() => void handleReAccept(s.id)}
										disabled={busyId === s.id}
										style={[
											styles.smallBtn,
											{
												borderColor: palette.accent,
												backgroundColor: palette.accent,
												opacity: busyId === s.id ? 0.6 : 1,
											},
										]}
										activeOpacity={0.7}
									>
										<ThemedText style={[styles.smallBtnLabel, { color: palette.accentForeground }]}>
											{busyId === s.id ? t('settings.checkingUpdates') : t('settings.legal.reAcceptAction')}
										</ThemedText>
									</TouchableOpacity>
								</View>
							</View>
						);
					})}
				</View>
			) : null}

			<View style={styles.themeList}>
				{DOC_ORDER.map((id) => {
					const doc = LEGAL_VERSIONS[id];
					return (
						<TouchableOpacity
							key={id}
							onPress={() => void openDoc(doc.url)}
							style={[
								styles.themeCard,
								{ borderColor: palette.uiListBorder, backgroundColor: palette.uiListBg },
							]}
							activeOpacity={0.7}
						>
							<ThemedText style={[styles.themeLabel, { color: palette.ivoryWhite }]}>
								{t(LABEL_KEYS[id])}
							</ThemedText>
							<ThemedText style={[styles.themeMeta, { color: palette.textSecondary }]}>
								{formatDate(doc.effectiveDate)}
							</ThemedText>
						</TouchableOpacity>
					);
				})}
			</View>

			{actionResult ? (
				<View style={[styles.themeCard, { borderColor: palette.steelGray, backgroundColor: `${palette.card}80` }]}>
					<ThemedText style={[styles.themeMeta, { color: palette.textSecondary }]}>{actionResult}</ThemedText>
				</View>
			) : null}
		</View>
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
	themeCard: {
		borderWidth: 1,
		borderRadius: 12,
		paddingVertical: 12,
		paddingHorizontal: 14,
		marginBottom: 10,
	},
	themeLabel: {
		fontSize: 15,
		fontWeight: '700',
	},
	themeMeta: {
		fontSize: 13,
		marginTop: 2,
	},
	smallBtn: {
		borderWidth: 1,
		borderRadius: 10,
		paddingVertical: 8,
		paddingHorizontal: 12,
	},
	smallBtnLabel: {
		fontSize: 13,
		fontWeight: '600',
	},
});
