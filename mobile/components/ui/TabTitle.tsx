import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/ui/themed-text';
import { Fonts, withAlpha } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';

type Props = {
	/** i18n key (e.g. "menu.items.Wallet") OR plain title text. */
	title: string;
	/** Optional eyebrow shown above the title in uppercase tracking. */
	eyebrow?: string;
};

/**
 * Section header for canonical tabs. Cormorant Garamond title with
 * optional small-caps eyebrow + delicate rule. Designed for sober,
 * editorial elegance — no shadows, no gradients on the type itself.
 */
export function TabTitle({ title, eyebrow }: Props) {
	const palette = useThemePalette();
	const { t } = useI18n();

	const resolved = (() => {
		if (!title) return '';
		if (title.includes('.')) {
			const translated = t(title);
			return translated && translated !== title ? translated : title.split('.').pop() || title;
		}
		return title;
	})();

	if (!resolved) return null;

	return (
		<View style={styles.root}>
			{eyebrow ? (
				<ThemedText style={[styles.eyebrow, { color: palette.textSecondary }]} numberOfLines={1}>
					{eyebrow.toUpperCase()}
				</ThemedText>
			) : null}
			<ThemedText style={[styles.title, { color: palette.ivoryWhite }]} numberOfLines={1}>
				{resolved}
			</ThemedText>
			<View style={[styles.rule, { backgroundColor: withAlpha(palette.accentGold, 0.55) }]} />
		</View>
	);
}

const styles = StyleSheet.create({
	root: {
		paddingBottom: 12,
	},
	eyebrow: {
		fontSize: 10,
		fontWeight: '600',
		letterSpacing: 2.4,
		marginBottom: 4,
		opacity: 0.75,
	},
	title: {
		fontFamily: Fonts.serif,
		fontSize: 30,
		lineHeight: 34,
		letterSpacing: 0.2,
	},
	rule: {
		marginTop: 10,
		width: 28,
		height: 1,
	},
});
