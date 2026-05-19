import { ThemedText } from '@/components/ui/themed-text';
import { withAlpha } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { tEnum } from '@/utils/inspector-i18n';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

type StarCollectionStep = 'acquisition' | 'selection';

type StarCollectionProps = {
	visible: boolean;
	acquisitionOptions: readonly string[];
	selectedAcquisitionType: string;
	step: StarCollectionStep;
	pricePaidText: string;
	requiresPricePaid: boolean;
	errorText?: string | null;
	busy?: boolean;
	onSelectAcquisitionType: (type: string) => void;
	onChangePricePaidText: (value: string) => void;
	onContinue: () => void;
	onFinalize: () => void;
};

export function StarCollection({
	visible,
	acquisitionOptions,
	selectedAcquisitionType,
	step,
	pricePaidText,
	requiresPricePaid,
	errorText,
	busy = false,
	onSelectAcquisitionType,
	onChangePricePaidText,
	onContinue,
}: StarCollectionProps) {
	const palette = useThemePalette();
	const { t } = useI18n();
	const [expanded, setExpanded] = useState(false);

	if (!visible) return null;
	if (step === 'selection') return null;

	const goldStrong = withAlpha(palette.pastelGold, 0.85);
	const goldSoft = withAlpha(palette.pastelGold, 0.42);
	const goldGhost = withAlpha(palette.pastelGold, 0.16);
	const borderSoft = withAlpha(palette.collectorBorderSoft, 0.32);

	const selectedLabel = selectedAcquisitionType
		? tEnum(t, 'acquisition', selectedAcquisitionType)
		: t('inspectorMisc.starCollectionPickerPlaceholder');

	return (
		<View style={styles.outer}>
			<View style={styles.column}>
				<View style={[styles.divider, { backgroundColor: goldSoft }]} />

				<ThemedText style={[styles.lead, { color: palette.collectorTextHeading }]}>
					{t('inspectorMisc.starCollectionAcquisitionLead')}
				</ThemedText>

				<ThemedText style={[styles.body, { color: palette.collectorTextMeta }]}>
					{t('inspectorMisc.starCollectionAcquisitionBody')}
				</ThemedText>

				<View style={styles.pickerWrap}>
					<ThemedText style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>
						{t('inspectorMisc.starCollectionPickerLabel')}
					</ThemedText>
					<Pressable
						onPress={() => setExpanded((v) => !v)}
						style={[
							styles.pickerHead,
							{
								borderColor: expanded ? goldStrong : goldSoft,
								backgroundColor: expanded ? goldGhost : 'transparent',
							},
						]}
					>
						<ThemedText
							style={[
								styles.pickerHeadText,
								{ color: selectedAcquisitionType ? palette.pastelGold : palette.collectorTextMeta },
							]}
						>
							{selectedLabel}
						</ThemedText>
						<ThemedText style={[styles.pickerCaret, { color: palette.pastelGold }]}>
							{expanded ? '▴' : '▾'}
						</ThemedText>
					</Pressable>

					{expanded ? (
						<View style={[styles.pickerList, { borderColor: goldSoft }]}>
							{acquisitionOptions.map((option, idx) => {
								const isSelected = option === selectedAcquisitionType;
								return (
									<Pressable
										key={option}
										onPress={() => {
											onSelectAcquisitionType(option);
											setExpanded(false);
										}}
										style={[
											styles.pickerItem,
											idx > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: borderSoft } : null,
											isSelected ? { backgroundColor: goldGhost } : null,
										]}
									>
										<ThemedText
											style={[
												styles.pickerItemText,
												{ color: isSelected ? palette.pastelGold : palette.collectorTextHeading },
											]}
										>
											{tEnum(t, 'acquisition', option)}
										</ThemedText>
									</Pressable>
								);
							})}
						</View>
					) : null}
				</View>

				{requiresPricePaid ? (
					<View style={styles.priceWrap}>
						<ThemedText style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>
							{t('inspectorMisc.starCollectionPricePrompt')}
						</ThemedText>
						<TextInput
							value={pricePaidText}
							onChangeText={onChangePricePaidText}
							placeholder={t('inspectorMisc.starCollectionPricePlaceholder')}
							placeholderTextColor={withAlpha(palette.collectorTextMeta, 0.55)}
							keyboardType="decimal-pad"
							style={[
								styles.priceInput,
								{ color: palette.collectorTextHeading, borderColor: goldSoft },
							]}
						/>
					</View>
				) : null}

				<ThemedText style={[styles.nudge, { color: palette.collectorTextMeta }]}>
					{t('inspectorMisc.starCollectionAcquisitionNextStep')}
				</ThemedText>

				{errorText ? (
					<ThemedText style={[styles.errorText, { color: palette.collectorDanger }]}>
						{errorText}
					</ThemedText>
				) : null}

				<Pressable
					onPress={onContinue}
					disabled={busy}
					style={[
						styles.primaryButton,
						{ borderColor: goldStrong, backgroundColor: goldGhost },
						busy ? { opacity: 0.6 } : null,
					]}
				>
					<ThemedText style={[styles.primaryButtonText, { color: palette.pastelGold }]}>
						{t('inspectorMisc.starCollectionContinue')}
					</ThemedText>
				</Pressable>

				<View style={[styles.divider, { backgroundColor: goldSoft, marginTop: 4 }]} />
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	outer: {
		width: '100%',
		flexGrow: 1,
		alignItems: 'center',
		justifyContent: 'center',
		paddingVertical: 12,
	},
	column: {
		width: '100%',
		maxWidth: 360,
		gap: 14,
		alignItems: 'stretch',
	},
	divider: {
		height: 1,
		width: 64,
		alignSelf: 'center',
		opacity: 0.7,
	},
	lead: {
		fontSize: 16,
		fontWeight: '700',
		letterSpacing: 0.2,
		lineHeight: 22,
		textAlign: 'center',
	},
	body: {
		fontSize: 13,
		lineHeight: 19,
		fontWeight: '400',
		textAlign: 'center',
	},
	pickerWrap: {
		gap: 6,
		marginTop: 4,
	},
	fieldLabel: {
		fontSize: 11,
		fontWeight: '600',
		letterSpacing: 0.6,
		textTransform: 'uppercase',
		textAlign: 'center',
	},
	pickerHead: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		borderWidth: 1,
		borderRadius: 12,
		paddingHorizontal: 16,
		paddingVertical: 12,
	},
	pickerHeadText: {
		fontSize: 14,
		fontWeight: '700',
		letterSpacing: 0.2,
	},
	pickerCaret: {
		fontSize: 14,
		fontWeight: '700',
		marginLeft: 8,
	},
	pickerList: {
		marginTop: 6,
		borderWidth: 1,
		borderRadius: 12,
		overflow: 'hidden',
	},
	pickerItem: {
		paddingHorizontal: 16,
		paddingVertical: 12,
		alignItems: 'center',
		justifyContent: 'center',
	},
	pickerItemText: {
		fontSize: 13.5,
		fontWeight: '600',
		letterSpacing: 0.2,
		textAlign: 'center',
	},
	priceWrap: {
		gap: 6,
		marginTop: 2,
	},
	priceInput: {
		borderWidth: 1,
		borderRadius: 12,
		paddingHorizontal: 14,
		paddingVertical: 11,
		fontSize: 14,
		fontWeight: '600',
		textAlign: 'center',
	},
	nudge: {
		fontSize: 12.5,
		lineHeight: 18,
		fontWeight: '500',
		fontStyle: 'italic',
		marginTop: 4,
		textAlign: 'center',
	},
	errorText: {
		fontSize: 12,
		lineHeight: 18,
		fontWeight: '600',
		textAlign: 'center',
	},
	primaryButton: {
		marginTop: 6,
		borderWidth: 1,
		borderRadius: 14,
		paddingVertical: 13,
		alignItems: 'center',
		justifyContent: 'center',
	},
	primaryButtonText: {
		fontSize: 12.5,
		fontWeight: '800',
		letterSpacing: 1.2,
		textTransform: 'uppercase',
	},
});
