import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { withAlpha } from '../../constants/globals';
import { useThemePalette } from '../../hooks/use-theme-palette';

type AmbientHaloProps = {
	/** 0-1, position of the halo center on X axis. Default 0.5 */
	centerX?: number;
	/** 0-1, position on Y axis. Default 0.28 (upper third). */
	centerY?: number;
	/** 0-1, intensity of the halo light. Default 0.14 (very subtle). */
	intensity?: number;
	/** 0-1, strength of the bottom vignette. Default 0.55. */
	vignette?: number;
};

/**
 * Japanese-minimalist ambient light: radial highlight + bottom vignette.
 *
 * Draws one spotlight in the upper area (where the mark sits) and a gentle
 * darkening at the bottom. This is what gives premium depth without touching
 * content. Absolute, non-interactive.
 */
export default function AmbientHalo({
	centerX = 0.5,
	centerY = 0.28,
	intensity = 0.14,
	vignette = 0.55,
}: AmbientHaloProps) {
	const palette = useThemePalette();

	return (
		<View pointerEvents="none" style={StyleSheet.absoluteFillObject}>
			<Svg width="100%" height="100%" style={StyleSheet.absoluteFillObject}>
				<Defs>
					<RadialGradient
						id="collexionis-halo"
						cx={`${centerX * 100}%`}
						cy={`${centerY * 100}%`}
						r="62%"
						fx={`${centerX * 100}%`}
						fy={`${centerY * 100}%`}
					>
						<Stop offset="0%" stopColor={palette.accent} stopOpacity={intensity} />
						<Stop offset="38%" stopColor={palette.accent} stopOpacity={intensity * 0.35} />
						<Stop offset="78%" stopColor={palette.accent} stopOpacity={0} />
					</RadialGradient>
				</Defs>
				<Rect x="0" y="0" width="100%" height="100%" fill="url(#collexionis-halo)" />
			</Svg>
			<LinearGradient
				colors={[
					withAlpha(palette.background, 0),
					withAlpha(palette.background, 0),
					withAlpha(palette.background, vignette * 0.35),
					withAlpha(palette.background, vignette),
				]}
				locations={[0, 0.48, 0.82, 1]}
				start={{ x: 0.5, y: 0 }}
				end={{ x: 0.5, y: 1 }}
				style={StyleSheet.absoluteFillObject}
			/>
		</View>
	);
}
