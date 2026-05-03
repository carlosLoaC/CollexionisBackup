import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { reportClientIncident } from '@/utils/report-client-incident';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { ThemedText } from './themed-text';

function classifyError(raw: string): 'connection' | 'server' | 'unknown' {
  const lower = String(raw || '').toLowerCase();
  if (/timeout|tiempo|timed?\s*out|aborted/i.test(lower)) return 'connection';
  if (/network|red|fetch|dns|econnrefused|enotfound/i.test(lower)) return 'connection';
  if (/502|503|504|bad gateway|service unavailable|gateway/i.test(lower)) return 'server';
  if (/500|internal server/i.test(lower)) return 'server';
  return 'unknown';
}

type ReportStatus = 'idle' | 'sending' | 'sent' | 'failed';

type Props = {
  error: string;
  onRetry?: () => void;
  /**
   * Stable identifier of the tab/screen reporting the error.
   * Used by the rapid-response team to triage by surface.
   */
  tabKey?: string;
  endpoint?: string | null;
  statusCode?: number | null;
  errorCode?: string | null;
};

/**
 * ServiceErrorCard
 *
 * Flat (non-card) error block intended to sit DIRECTLY UNDER the tab's
 * Welcome content — not wrapped in a sub-card. Provides Retry + Report
 * actions. Report submits a `ClientIncidentReport` to the notifications
 * service so the rapid-response team can triage.
 */
export function ServiceErrorCard({ error, onRetry, tabKey, endpoint, statusCode, errorCode }: Props) {
  const palette = useThemePalette();
  const { t } = useI18n();
  const [reportStatus, setReportStatus] = useState<ReportStatus>('idle');

  const category = classifyError(error);
  const description =
    category === 'connection'
      ? t('common.errorConnection')
      : category === 'server'
        ? t('common.errorServer')
        : t('common.errorUnknown');

  const handleReport = useCallback(async () => {
    if (reportStatus === 'sending' || reportStatus === 'sent') return;
    setReportStatus('sending');
    const result = await reportClientIncident({
      tabKey: tabKey || 'unknown',
      message: String(error || 'Unknown error').slice(0, 2000),
      endpoint: endpoint ?? null,
      statusCode: statusCode ?? null,
      errorCode: errorCode ?? null,
      severity: category === 'server' ? 'HIGH' : 'MEDIUM',
    });
    setReportStatus(result ? 'sent' : 'failed');
  }, [reportStatus, tabKey, error, endpoint, statusCode, errorCode, category]);

  const reportLabel =
    reportStatus === 'sending'
      ? t('common.reportSending')
      : reportStatus === 'sent'
        ? t('common.reportSent')
        : reportStatus === 'failed'
          ? t('common.reportFailed')
          : t('common.report');

  return (
    <View style={[styles.wrap, { borderTopColor: palette.destructive + '33' }]}>
      <ThemedText style={[styles.title, { color: palette.destructive }]}>
        {t('common.errorTitle')}
      </ThemedText>

      <ThemedText style={[styles.description, { color: palette.foreground, opacity: 0.78 }]}>
        {description}
      </ThemedText>

      <View style={styles.actionsRow}>
        {onRetry ? (
          <Pressable
            onPress={onRetry}
            style={({ pressed }) => [
              styles.primaryAction,
              { backgroundColor: palette.accent, opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <ThemedText style={[styles.primaryActionText, { color: palette.accentForeground }]}>
              {t('common.retry')}
            </ThemedText>
          </Pressable>
        ) : null}

        <Pressable
          onPress={handleReport}
          disabled={reportStatus === 'sending' || reportStatus === 'sent'}
          style={({ pressed }) => [
            styles.secondaryAction,
            {
              borderColor: palette.destructive + '66',
              opacity: pressed ? 0.7 : reportStatus === 'sent' ? 0.6 : 1,
            },
          ]}
        >
          {reportStatus === 'sending' ? (
            <ActivityIndicator size="small" color={palette.destructive} />
          ) : null}
          <ThemedText style={[styles.secondaryActionText, { color: palette.destructive }]}>
            {reportLabel}
          </ThemedText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    paddingHorizontal: 4,
    paddingTop: 16,
    marginTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  description: {
    fontSize: 13,
    lineHeight: 18,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 6,
  },
  primaryAction: {
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 8,
  },
  primaryActionText: {
    fontSize: 13,
    fontWeight: '600',
  },
  secondaryAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  secondaryActionText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
