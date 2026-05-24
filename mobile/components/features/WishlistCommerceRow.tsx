/**
 * WishlistCommerceRow
 *
 * Shared action row rendered inside the inspectors (Item / Collection) when
 * the inspector is opened from the Wishlist (Deseos) tab.
 *
 * Plan Maestro 2026 — Monetization rails:
 *  - Advisor: passive watcher (notifies when a match shows up on the market).
 *    Cost: 2 tokens per activation cycle (DEBIT_ADVISOR_QUERY).
 *  - Agent: active automator (auto-bids / purchases / trades on the user's
 *    behalf). Cost: 5 tokens (DEBIT_AGENT_ACTIVATION).
 *  - Remove: deletes the wishlist entry. Free.
 *
 * Visual contract:
 *  - Three equally-sized buttons in a single row.
 *  - Each button shows an icon + label + token cost chip (or "free" for
 *    Remove).
 *  - ON state: filled accent; OFF state: subtle outline.
 */
import { FontAwesome5, Ionicons } from '@expo/vector-icons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CoinStackIcon } from '@/components/ui/icons/CoinStackIcon';
import { useI18n } from '@/contexts/I18nContext';
import { withAlpha } from '@/constants/globals';
import { useThemePalette } from '@/hooks/use-theme-palette';

// Token costs are intentionally hard-coded here so the UI never lies about
// the FLOOR price even if a backend roundtrip is in-flight. They must mirror
// the billing policy v2 (services/domains/billing/policies/token-pricing.v2.json)
// and the floor in SystemSetting `tokens.price_table`. Real per-item charge
// may be higher (scarcity) but is capped server-side by marketValueCap.
const ADVISOR_TOKEN_COST = 2;
const AGENT_TOKEN_COST = 6;

type IconSpec =
  | { family: 'ionicons'; name: React.ComponentProps<typeof Ionicons>['name'] }
  | { family: 'material'; name: React.ComponentProps<typeof MaterialCommunityIcons>['name'] }
  | { family: 'fontawesome5'; name: React.ComponentProps<typeof FontAwesome5>['name'] };

export type WishlistCommerceRowProps = {
  advisorEnabled: boolean;
  agentEnabled: boolean;
  disabled?: boolean;
  onToggleAdvisor: () => void;
  onToggleAgent: () => void;
  onRemove: () => void;
};

export function WishlistCommerceRow({
  advisorEnabled,
  agentEnabled,
  disabled = false,
  onToggleAdvisor,
  onToggleAgent,
  onRemove,
}: WishlistCommerceRowProps) {
  const palette = useThemePalette();
  const { t } = useI18n();

  const onColor = palette.collectorAccent;
  const offBorder = withAlpha(palette.collectorBorderSoft, 0.6);
  const offSurface = withAlpha(palette.collectorSurfaceSoft, 0.7);
  const destructive = palette.destructive;

  return (
    <View style={styles.row}>
      <CommerceButton
        active={advisorEnabled}
        disabled={disabled}
        onPress={onToggleAdvisor}
        icon={{ family: 'ionicons', name: 'megaphone' }}
        label={t('wishlistCommerce.advisor', { defaultValue: 'Advisor' })}
        cost={ADVISOR_TOKEN_COST}
        activeColor={onColor}
        offBorder={offBorder}
        offSurface={offSurface}
        palette={palette}
      />
      <CommerceButton
        active={agentEnabled}
        disabled={disabled}
        onPress={onToggleAgent}
        icon={{ family: 'material', name: 'incognito' }}
        label={t('wishlistCommerce.agent', { defaultValue: 'Agente' })}
        cost={AGENT_TOKEN_COST}
        activeColor={onColor}
        offBorder={offBorder}
        offSurface={offSurface}
        palette={palette}
      />
      <CommerceButton
        active={false}
        disabled={disabled}
        onPress={onRemove}
        icon={{ family: 'ionicons', name: 'close-circle-outline' }}
        label={t('inspectorMisc.wishlistRemove', { defaultValue: 'Quitar' })}
        cost={null}
        activeColor={destructive}
        offBorder={withAlpha(destructive, 0.45)}
        offSurface={withAlpha(destructive, 0.12)}
        palette={palette}
        destructive
      />
    </View>
  );
}

type CommerceButtonProps = {
  active: boolean;
  disabled: boolean;
  onPress: () => void;
  icon: IconSpec;
  label: string;
  cost: number | null;
  activeColor: string;
  offBorder: string;
  offSurface: string;
  palette: ReturnType<typeof useThemePalette>;
  destructive?: boolean;
};

function CommerceButton({
  active,
  disabled,
  onPress,
  icon,
  label,
  cost,
  activeColor,
  offBorder,
  offSurface,
  palette,
  destructive,
}: CommerceButtonProps) {
  const bg = active ? withAlpha(activeColor, 0.18) : offSurface;
  const border = active ? withAlpha(activeColor, 0.7) : offBorder;
  const fg = destructive
    ? activeColor
    : active
      ? activeColor
      : palette.ivoryWhite;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: bg,
          borderColor: border,
          opacity: disabled ? 0.55 : pressed ? 0.85 : 1,
        },
      ]}
    >
      <View style={styles.iconWrap}>
        {icon.family === 'ionicons' ? (
          <Ionicons name={icon.name} size={28} color={fg} />
        ) : icon.family === 'fontawesome5' ? (
          <FontAwesome5 name={icon.name} size={26} color={fg} />
        ) : (
          <MaterialCommunityIcons name={icon.name} size={28} color={fg} />
        )}
      </View>
      {cost == null ? (
        <Text style={[styles.labelSingle, { color: fg }]} numberOfLines={1}>{label}</Text>
      ) : (
        <View style={styles.textCol}>
          <Text style={[styles.label, { color: fg }]} numberOfLines={1}>{label}</Text>
          <View style={styles.costRow}>
            <FontAwesome5 name="coins" size={10} color={palette.pastelGold} solid />
            <Text style={[styles.costText, { color: palette.pastelGold }]}>{cost}</Text>
          </View>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  button: {
    flex: 1,
    minHeight: 56,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconWrap: {
    width: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
    flexDirection: 'column',
    justifyContent: 'center',
    gap: 2,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  labelSingle: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  costRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  costText: {
    fontSize: 10,
    fontWeight: '700',
  },
});
