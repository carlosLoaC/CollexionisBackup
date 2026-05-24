import { FontAwesome5, Ionicons } from '@expo/vector-icons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useRef, type ComponentProps } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';

import { CoinStackIcon } from '@/components/ui/icons/CoinStackIcon';
import { ThemedText } from '@/components/ui/themed-text';
import { withAlpha } from '@/constants/globals';
import { useThemePalette } from '@/hooks/use-theme-palette';

type IoniconsName = ComponentProps<typeof Ionicons>['name'];
type MaterialName = ComponentProps<typeof MaterialCommunityIcons>['name'];
type FontAwesome5Name = ComponentProps<typeof FontAwesome5>['name'];

export type ContextualChipTone = 'info' | 'cta' | 'warn' | 'success';
export type ContextualChipIconFamily = 'ionicons' | 'material' | 'fontawesome5' | 'coinstack';

export interface ContextualChip {
	key: string;
	icon?: IoniconsName | MaterialName | FontAwesome5Name;
	/** Optional icon family. Defaults to 'ionicons'. */
	iconFamily?: ContextualChipIconFamily;
	/** Optional rotation in degrees applied to the icon. Animated when value changes. */
	iconRotateDeg?: number;
	label: string;
	value?: string | number;
	tone?: ContextualChipTone;
	active?: boolean;
	onPress?: () => void;
}

export interface ContextualHeaderProps {
	chips?: ContextualChip[];
	rightSlot?: React.ReactNode;
}

export function ContextualHeader({ chips, rightSlot }: ContextualHeaderProps) {
	const palette = useThemePalette();
	const hasChips = Array.isArray(chips) && chips.length > 0;
	if (!hasChips && !rightSlot) return null;

	return (
		<View style={styles.root}>
			{hasChips ? (
				<View style={styles.chipsRow}>
					{chips!.map((chip) => {
						const tone = chip.tone ?? 'info';
						const tones = resolveTone(tone, palette);
						const hasValue = chip.value !== undefined && chip.value !== null && chip.value !== '';
						const iconColor = chip.onPress ? tones.fg : tones.fgStrong;
						const content = (
							<>
								{chip.icon ? (
									<AnimatedChipIcon
										name={chip.icon as any}
										family={chip.iconFamily}
										color={iconColor}
										rotateDeg={chip.iconRotateDeg ?? 0}
									/>
								) : null}
								<ThemedText
									style={[chip.onPress ? styles.chipLabel : styles.plainLabel, { color: chip.onPress ? tones.fg : tones.fgStrong }]}
									numberOfLines={1}
								>
									{chip.label.toUpperCase()}
								</ThemedText>
								{hasValue ? (
									<>
										{chip.onPress ? <View style={[styles.chipDivider, { backgroundColor: tones.border }]} /> : <View style={styles.plainDivider} />}
										<ThemedText style={[chip.onPress ? styles.chipValue : styles.plainValue, { color: chip.onPress ? tones.fgStrong : tones.fgStrong }]} numberOfLines={1}>
											{String(chip.value)}
										</ThemedText>
									</>
								) : null}
							</>
						);

						if (chip.onPress) {
							return (
								<Pressable
									key={chip.key}
									onPress={chip.onPress}
									style={({ pressed }: { pressed?: boolean }) => [
										styles.chip,
										{
											backgroundColor: tones.bg,
											borderColor: tones.border,
											opacity: pressed ? 0.85 : 1,
										},
									]}
								>
									{content}
								</Pressable>
							);
						}

						return <View key={chip.key} style={styles.plainChip}>{content}</View>;
					})}
				</View>
			) : (
				<View style={{ flex: 1 }} />
			)}
			{rightSlot ? <View style={styles.rightSlot}>{rightSlot}</View> : null}
		</View>
	);
}

interface AnimatedChipIconProps {
	name: IoniconsName | MaterialName | FontAwesome5Name;
	family?: ContextualChipIconFamily;
	color: string;
	rotateDeg: number;
}

function AnimatedChipIcon({ name, family, color, rotateDeg }: AnimatedChipIconProps) {
	const rotation = useRef(new Animated.Value(rotateDeg)).current;
	useEffect(() => {
		Animated.timing(rotation, {
			toValue: rotateDeg,
			duration: 220,
			easing: Easing.out(Easing.cubic),
			useNativeDriver: true,
		}).start();
	}, [rotateDeg, rotation]);
	const transform = [
		{
			rotate: rotation.interpolate({
				inputRange: [0, 360],
				outputRange: ['0deg', '360deg'],
			}),
		},
	];
	return (
		<Animated.View style={[styles.chipIcon, { transform }]}>
			{family === 'material' ? (
				<MaterialCommunityIcons name={name as any} size={12} color={color} />
			) : family === 'fontawesome5' ? (
				<FontAwesome5 name={name as any} size={12} color={color} solid />
			) : family === 'coinstack' ? (
				<CoinStackIcon size={13} color={color} />
			) : (
				<Ionicons name={name as any} size={12} color={color} />
			)}
		</Animated.View>
	);
}

function resolveTone(tone: ContextualChipTone, palette: ReturnType<typeof useThemePalette>) {
	switch (tone) {
		case 'cta':
			return {
				bg: withAlpha(palette.accentGold, 0.10),
				border: withAlpha(palette.accentGold, 0.55),
				fg: palette.accentGold,
				fgStrong: palette.accentGold,
			};
		case 'warn':
			return {
				bg: withAlpha(palette.collectorDanger, 0.08),
				border: withAlpha(palette.collectorDanger, 0.35),
				fg: palette.collectorDanger,
				fgStrong: palette.collectorDanger,
			};
		case 'success':
			return {
				bg: withAlpha(palette.collectorSuccess, 0.08),
				border: withAlpha(palette.collectorSuccess, 0.35),
				fg: palette.collectorSuccess,
				fgStrong: palette.collectorSuccess,
			};
		case 'info':
		default:
			return {
				bg: withAlpha(palette.ivoryWhite, 0.04),
				border: withAlpha(palette.ivoryWhite, 0.14),
				fg: palette.textSecondary,
				fgStrong: palette.textPrimary,
			};
	}
}

const styles = StyleSheet.create({
	root: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		paddingBottom: 14,
	},
	chipsRow: {
		flex: 1,
		flexDirection: 'row',
		flexWrap: 'wrap',
		gap: 6,
	},
	chip: {
		flexDirection: 'row',
		alignItems: 'center',
		borderWidth: StyleSheet.hairlineWidth,
		borderRadius: 999,
		paddingHorizontal: 11,
		paddingVertical: 6,
	},
	plainChip: {
		flexDirection: 'row',
		alignItems: 'center',
		paddingHorizontal: 0,
		paddingVertical: 0,
	},
	chipIcon: {
		marginRight: 6,
	},
	chipLabel: {
		fontSize: 10,
		fontWeight: '600',
		letterSpacing: 1.1,
	},
	plainLabel: {
		fontSize: 10,
		fontWeight: '600',
		letterSpacing: 0.9,
	},
	chipDivider: {
		width: StyleSheet.hairlineWidth,
		height: 12,
		marginHorizontal: 8,
		opacity: 0.85,
	},
	plainDivider: {
		width: 6,
	},
	chipValue: {
		fontSize: 12.5,
		fontWeight: '700',
		letterSpacing: 0.2,
		fontVariant: ['tabular-nums'],
	},
	plainValue: {
		fontSize: 12.5,
		fontWeight: '700',
		letterSpacing: 0.2,
		fontVariant: ['tabular-nums'],
	},
	rightSlot: {
		marginLeft: 'auto',
	},
});
