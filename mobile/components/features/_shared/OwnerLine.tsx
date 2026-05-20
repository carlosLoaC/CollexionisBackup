// =============================================================================
//  OwnerLine — sober, single-row owner identity strip for the showcase card.
// =============================================================================
//
//  This is the *info-area* incarnation of owner social proof: a tiny avatar
//  (or initial monogram) followed by the display name and, optionally, the
//  city. It lives **inside** the content block — never on top of the image —
//  so the photograph keeps its full visual weight and the card reads as a
//  professional vitrine plaque rather than a marketplace listing covered in
//  chips.
//
//  Privacy: only public-safe Profile fields are accepted (displayName, city,
//  avatarUrl). No email, no profile id, no settings.
// =============================================================================

import { withAlpha } from '@/constants/globals';
import { CachedImage } from '@/components/ui/CachedImage';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { Ionicons } from '@expo/vector-icons';
import { Image, StyleSheet, Text, View } from 'react-native';

type OwnerLineProps = {
  /** Public display name. If missing the line is not rendered. */
  displayName?: string;
  /** Optional avatar URL. Falls back to initial-monogram if absent. */
  avatarUrl?: string;
  /** Optional city / location suffix. */
  city?: string;
  /** Optional distance suffix (already formatted, e.g. "~0 m" or "~2.3 km"). */
  distance?: string;
  /** Avatar diameter in px. */
  size?: number;
  /** Primary text font size. */
  fontSize?: number;
  /** Font family for the name. */
  fontFamily?: string;
  /** Verified collector — renders a blue check after the name. */
  verified?: boolean;
};

export function OwnerLine({
  displayName,
  avatarUrl,
  city,
  distance,
  size = 14,
  fontSize = 11,
  fontFamily,
  verified = false,
}: OwnerLineProps) {
  const palette = useThemePalette();
  const trimmedName = String(displayName || '').trim();
  if (!trimmedName) return null;

  const initial = trimmedName.charAt(0).toUpperCase();
  const trimmedCity = String(city || '').trim();
  const trimmedDistance = String(distance || '').trim();
  // Single editorial micro-line: "Mario · Cali · ~0 m"
  const tailSegments = [trimmedCity, trimmedDistance].filter(Boolean);

  return (
    <View style={styles.row}>
      <View
        style={[
          styles.avatar,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderColor: withAlpha(palette.uiBadgeAccentText, 0.45),
            backgroundColor: withAlpha(palette.uiBadgeAccentText, 0.10),
          },
        ]}
      >
        {avatarUrl ? (
          <CachedImage
            source={{ uri: avatarUrl }}
            style={{ width: size, height: size, borderRadius: size / 2 }}
            resizeMode="cover"
          />
        ) : (
          <Text
            style={{
              color: palette.uiBadgeAccentText,
              fontSize: Math.max(7, Math.round(size * 0.52)),
              fontWeight: '700',
              letterSpacing: 0.3,
            }}
          >
            {initial}
          </Text>
        )}
      </View>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.85}
        style={{
          flex: 1,
          color: palette.uiMeta,
          fontSize,
          fontFamily,
          letterSpacing: 0.3,
        }}
      >
        <Text style={{ color: palette.ivoryWhite, fontWeight: '600' }}>{trimmedName}</Text>
        {verified ? (
          <Text>
            {'  '}
            <Ionicons name="checkmark-circle" size={Math.round(fontSize + 1)} color="#3B82F6" />
          </Text>
        ) : null}
        {tailSegments.length ? `  ·  ${tailSegments.join('  ·  ')}` : ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  avatar: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
});
