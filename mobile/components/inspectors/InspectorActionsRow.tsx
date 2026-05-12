import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useI18n } from '@/contexts/I18nContext';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ReportReasonModal, type ContentReportReason } from '@/components/ui/ReportReasonModal';
import { ActionPillButton, type ActionPillVariant } from '@/components/ui/ActionPillButton';

export type InspectorActionId = 'wiki' | 'move' | 'gift' | 'transfer' | 'report' | 'delete' | 'price';

export interface InspectorActionsRowProps {
  enabled: ReadonlyArray<InspectorActionId>;
  onWiki?: () => void;
  onMove?: () => void;
  onGift?: () => void;
  onTransfer?: () => void;
  /** Called once user picked a reason in the custom report modal. */
  onReport?: (reason: ContentReportReason) => void | Promise<void>;
  onDelete?: () => void | Promise<void>;
  busyAction?: InspectorActionId | null;
  /** Per-action i18n key override (e.g. `deleteItem` for Item.inspector). */
  labelKeyOverrides?: Partial<Record<InspectorActionId, string>>;
}

interface ButtonSpec {
  id: InspectorActionId;
  icon: React.ComponentProps<typeof ActionPillButton>['icon'];
  labelKey: string;
  variant: ActionPillVariant;
  onPress?: () => void;
}

/**
 * Vertical action stack rendered at the BOTTOM of the inspector body.
 *
 * Visual rules (matched to the original "Ver en Wiki" pill exactly):
 *  - icon + centered label + chevron, no icon container, same paddings.
 *  - `wiki`   → outlined: gold tint on neutral surface (the canonical look).
 *  - `move`   → INVERSE of wiki: filled gold surface, dark text/icon.
 *  - `gift`   → outlined: collectorAccent tint on neutral surface.
 *  - `delete` → outlined RED (hardcoded danger color), red text/icon. A
 *    custom in-app `ConfirmDialog` (with X close) is shown before invoking.
 *  - `report` → gray surface, ivory white text. Picks a reason via custom
 *    `ReportReasonModal` (with X close) before delegating to caller.
 *
 * Render order: wiki → move → gift → delete → report.
 */
export const InspectorActionsRow: React.FC<InspectorActionsRowProps> = ({
  enabled,
  onWiki,
  onMove,
  onGift,
  onTransfer,
  onReport,
  onDelete,
  busyAction,
  labelKeyOverrides,
}) => {
  const { t } = useI18n();

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const allButtons = useMemo<ReadonlyArray<ButtonSpec>>(
    () => [
      {
        id: 'wiki',
        icon: 'book-outline',
        variant: 'wiki-outline',
        labelKey: labelKeyOverrides?.wiki ?? 'inspectorActions.wiki',
        onPress: onWiki,
      },
      {
        id: 'move',
        icon: 'swap-horizontal-outline',
        variant: 'move-filled',
        labelKey: labelKeyOverrides?.move ?? 'inspectorActions.move',
        onPress: onMove,
      },
      {
        id: 'transfer',
        icon: 'paper-plane-outline',
        variant: 'move-filled',
        labelKey: labelKeyOverrides?.transfer ?? 'inspectorActions.transfer',
        onPress: onTransfer,
      },
      {
        id: 'gift',
        icon: 'gift-outline',
        variant: 'gift-outline',
        labelKey: labelKeyOverrides?.gift ?? 'inspectorActions.gift',
        onPress: onGift,
      },
      {
        id: 'delete',
        icon: 'trash-outline',
        variant: 'danger-filled',
        labelKey: labelKeyOverrides?.delete ?? 'inspectorActions.delete',
        onPress: onDelete ? () => setConfirmDeleteOpen(true) : undefined,
      },
      // `report` rendered LAST per design spec.
      {
        id: 'report',
        icon: 'flag-outline',
        variant: 'report-filled',
        labelKey: labelKeyOverrides?.report ?? 'inspectorActions.report',
        onPress: onReport ? () => setReportOpen(true) : undefined,
      },
    ],
    [onWiki, onMove, onGift, onTransfer, onReport, onDelete, labelKeyOverrides],
  );

  const visible = useMemo(
    () => allButtons.filter((b) => enabled.includes(b.id) && Boolean(b.onPress)),
    [allButtons, enabled],
  );

  if (visible.length === 0) return null;

  return (
    <>
      <View style={styles.stack}>
        {visible.map((btn) => {
          const isBusy = busyAction === btn.id;
          return (
            <ActionPillButton
              key={btn.id}
              icon={btn.icon}
              label={t(btn.labelKey)}
              variant={btn.variant}
              showChevron
              busy={isBusy}
              disabled={isBusy}
              onPress={btn.onPress}
              style={styles.row}
            />
          );
        })}
      </View>

      <ConfirmDialog
        visible={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={async () => {
          setConfirmDeleteOpen(false);
          if (onDelete) await onDelete();
        }}
        title={t('inspectorActions.deleteConfirmTitle')}
        body={t('inspectorActions.deleteConfirmBody')}
        confirmLabel={t('inspectorActions.confirm')}
        variant="danger"
        busy={busyAction === 'delete'}
      />

      <ReportReasonModal
        visible={reportOpen}
        onClose={() => setReportOpen(false)}
        onPick={(reason) => {
          if (onReport) void onReport(reason);
        }}
      />
    </>
  );
};

const styles = StyleSheet.create({
  stack: {
    flexDirection: 'column',
    gap: 10,
    // No horizontal padding: rely on the body container's margins so each
    // pill spans edge-to-edge in line with the data rows above.
    paddingHorizontal: 0,
    paddingTop: 14,
    paddingBottom: 18,
  },
  // Mirrors `wikiLinkRow` from Collection.inspector exactly.
  row: {
    marginTop: 2,
    width: '100%',
  },
});
