import { Image, StyleSheet, View } from 'react-native';

import { BRAND_MARK_SHADOW } from '../../common/brand-depth';

type CollexionisMarkProps = {
size?: number;
};

/**
 * Official Collexionis monogram, displayed EXACTLY as authored.
 *
 * No tinting. No MaskedView overlays. No gradient lift. The source PNG
 * is rendered unmodified so the metallic texture, bullets and ring
 * volumes remain intact across every screen and theme.
 *
 * A single subtle drop shadow (BRAND_MARK_SHADOW) is applied to give
 * the mark physical weight without altering its appearance — the
 * shadow falls behind the image, not on it.
 *
 * Asset: assets/images/logo-cx.transparent.png (identical to the
 * canonical Cx-removebg.png master).
 */
export default function CollexionisMark({ size = 64 }: CollexionisMarkProps) {
return (
<View style={[styles.wrap, BRAND_MARK_SHADOW, { width: size, height: size }]}>
<Image
source={require('../../assets/images/logo-cx.transparent.png')}
resizeMode="contain"
style={{ width: size, height: size }}
fadeDuration={0}
/>
</View>
);
}

const styles = StyleSheet.create({
wrap: {
alignItems: 'center',
justifyContent: 'center',
},
});
