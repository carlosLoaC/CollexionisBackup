import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Localization from 'expo-localization';
import Constants from 'expo-constants';
import {
  incidentsApi,
  type ClientIncidentPlatform,
  type ClientIncidentReportInput,
  type ClientIncidentSeverity,
} from '@collexionis/lib';

function detectPlatform(): ClientIncidentPlatform {
  if (Platform.OS === 'android') return 'MOBILE_ANDROID';
  if (Platform.OS === 'ios') return 'MOBILE_IOS';
  if (Platform.OS === 'web') return 'WEB';
  return 'UNKNOWN';
}

function buildContextSnapshot(extra?: Record<string, unknown>) {
  return {
    isDevice: Device.isDevice,
    brand: Device.brand,
    manufacturer: Device.manufacturer,
    deviceYearClass: Device.deviceYearClass,
    osBuildId: Device.osBuildId,
    expoSdk: Constants.expoConfig?.sdkVersion ?? null,
    runtimeVersion: (Constants as any).expoConfig?.runtimeVersion ?? null,
    appOwnership: (Constants as any).appOwnership ?? null,
    ...(extra ?? {}),
  };
}

export interface ReportClientIncidentArgs {
  tabKey: string;
  message: string;
  endpoint?: string | null;
  errorCode?: string | null;
  statusCode?: number | null;
  stack?: string | null;
  severity?: ClientIncidentSeverity;
  context?: Record<string, unknown> | null;
}

/**
 * Reports a client-side error to the rapid-response team. Always
 * non-throwing: on failure it logs and returns null so callers can
 * fall back to a UI message gracefully.
 */
export async function reportClientIncident(
  args: ReportClientIncidentArgs,
): Promise<{ id: string } | null> {
  try {
    const locale =
      (Localization.getLocales?.()[0]?.languageTag as string | undefined) ?? null;
    const countryCode =
      (Localization.getLocales?.()[0]?.regionCode as string | undefined) ?? null;

    const input: ClientIncidentReportInput = {
      tabKey: args.tabKey,
      message: args.message?.slice(0, 2000) || 'Unknown error',
      endpoint: args.endpoint ?? null,
      errorCode: args.errorCode ?? null,
      statusCode: args.statusCode ?? null,
      stack: args.stack ?? null,
      context: buildContextSnapshot(args.context ?? undefined),
      platform: detectPlatform(),
      appVersion: Constants.expoConfig?.version ?? null,
      buildNumber:
        (Platform.OS === 'android'
          ? String(Constants.expoConfig?.android?.versionCode ?? '')
          : Platform.OS === 'ios'
            ? String(Constants.expoConfig?.ios?.buildNumber ?? '')
            : '') || null,
      osVersion: String(Device.osVersion ?? Platform.Version ?? ''),
      deviceModel: String(Device.modelName ?? Device.modelId ?? ''),
      locale,
      countryCode,
      severity: args.severity ?? 'MEDIUM',
    };

    const result = await incidentsApi.report(input);
    return { id: result.id };
  } catch (err) {
    if (__DEV__) {
      // eslint-disable-next-line no-console
      console.warn('[reportClientIncident] failed', err);
    }
    return null;
  }
}
