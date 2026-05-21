import { useTabLayer } from '@/contexts/TabLayerContext';
import { CollectorLayerHeader } from '@/components/ui/CollectorLayerHeader';
import { ContentTransition } from '@/components/ui/ContentTransition';
import { TabWelcome } from '@/components/welcome/TabWelcome';
import { TabScreen } from '@/components/ui/TabScreen';
import { ServiceErrorCard } from '@/components/ui/ServiceErrorCard';
import { type ContextualHeaderProps } from '@/components/ui/ContextualHeader';
import { useHeaderOverlay } from '@/hooks/use-header-overlay';
import { useTabWelcomeContent } from '@/hooks/use-tab-welcome-content';
import { getGlobalTabPreContentInset } from '@/utils/tab-content-inset';
import { Children, Fragment, ReactElement, ReactNode, isValidElement, useCallback, useMemo, useRef } from 'react';
import { NativeScrollEvent, ScrollView, StyleProp, StyleSheet, View, ViewStyle, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function hasRenderableContent(node: ReactNode): boolean {
  if (node === null || node === undefined || typeof node === 'boolean') return false;

  if (typeof node === 'string') {
    return node.trim().length > 0;
  }

  if (typeof node === 'number') {
    return true;
  }

  if (Array.isArray(node)) {
    return node.some((child) => hasRenderableContent(child));
  }

  if (isValidElement(node)) {
    const element = node as ReactElement<{ children?: ReactNode }>;
    if (element.type === Fragment) {
      return hasRenderableContent(element.props.children ?? null);
    }
    return true;
  }

  return Children.toArray(node).some((child) => hasRenderableContent(child as ReactNode));
}

type Props = {
  title: string;
  loading?: boolean;
  refreshing?: boolean;
  error?: string | null;
  onRefresh?: () => void;
  contentContainerStyle?: StyleProp<ViewStyle>;
  fixedTopSlot?: ReactNode;
  fixedTopSlotOffset?: number;
  header?: ContextualHeaderProps;
  subtitle?: string;
  /**
   * Fires when the user scrolls within `onEndReachedThreshold` pixels of
   * the bottom. Use to trigger automatic pagination instead of "load
   * more" buttons.
   */
  onEndReached?: () => void;
  onEndReachedThreshold?: number;
  children?: ReactNode;
};

export function ApiDataTab({ title, subtitle, loading, refreshing, error, onRefresh, contentContainerStyle, fixedTopSlot, fixedTopSlotOffset = 0, header, onEndReached, onEndReachedThreshold = 240, children }: Props) {
  const { width, height } = useWindowDimensions();
  const { headerHeight, contentTopInset, menuHeight } = useTabLayer();
  const uiScale = clamp(width / 390, 0.88, 1.24);
  const horizontalPadding = Math.round(clamp(16 * uiScale, 12, 22));
  const contentGap = Math.round(clamp(12 * uiScale, 8, 16));
  const contentBottomPadding = Math.round(clamp(40 * uiScale, 28, 56));
  const welcomeBottom = Math.round(clamp(20 * uiScale, 14, 28));
  const injectedTopInset = getGlobalTabPreContentInset(contentTopInset, height);
  const resolvedTitle = title && title.includes('.') ? title : title;
  const welcomeContent = useTabWelcomeContent(title);
  const shouldShowLoadingShell = Boolean(loading);
  const isEmpty = !hasRenderableContent(children);
  const headerOwnerId = useMemo(() => `ApiDataTab:${resolvedTitle || 'untitled'}`, [resolvedTitle]);
  void refreshing;

  // Header chips stay mounted during loading so the user sees the tab's
  // context immediately on tap. Chip values may settle in once data lands;
  // that is acceptable, while toggling chips on/off would read as a flicker.
  const headerForOverlay = header;

  const headerSignature = useMemo(() => {
    if (!headerForOverlay) return '';
    const chips = headerForOverlay.chips ?? [];
    return chips
      .map((c) => `${c.key}|${c.label}|${c.value ?? ''}|${c.tone ?? ''}|${c.icon ?? ''}|${c.onPress ? '1' : '0'}`)
      .join(';');
  }, [headerForOverlay]);

  const topLayerHeader = useMemo(() => {
    if (!resolvedTitle && !headerForOverlay) return null;
    return <CollectorLayerHeader title={resolvedTitle} subtitle={subtitle} header={headerForOverlay} />;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedTitle, subtitle, headerSignature]);

  useHeaderOverlay({ ownerId: headerOwnerId, content: topLayerHeader, priority: 10, enabled: true });

  // Fires `onEndReached` once per "near bottom" event. Reset when the
  // user scrolls back up past the threshold so it can fire again on
  // subsequent approaches.
  const endReachedFiredRef = useRef(false);
  const handleScroll = useCallback(
    ({ nativeEvent }: { nativeEvent: NativeScrollEvent }) => {
      if (!onEndReached) return;
      const distance = nativeEvent.contentSize.height - nativeEvent.layoutMeasurement.height - nativeEvent.contentOffset.y;
      if (distance <= onEndReachedThreshold) {
        if (!endReachedFiredRef.current) {
          endReachedFiredRef.current = true;
          onEndReached();
        }
      } else if (distance > onEndReachedThreshold + 80) {
        endReachedFiredRef.current = false;
      }
    },
    [onEndReached, onEndReachedThreshold],
  );

  return (
    <TabScreen respectLayerSpacing={false}>
      <View style={styles.container}>
        <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
          <ContentTransition loading={shouldShowLoadingShell} style={styles.scrollHost}>
            {error || isEmpty ? (
              <>
                {/* Welcome / Welcome+Error branch -> ALWAYS use canonical horizontal padding,
                    ignoring any consumer-supplied contentContainerStyle so margins stay global. */}
                <ScrollView
                  contentContainerStyle={[
                    styles.content,
                    {
                      paddingHorizontal: horizontalPadding,
                      paddingBottom: contentBottomPadding,
                      gap: contentGap,
                    },
                  ]}
                >
                  <View style={{ paddingTop: injectedTopInset }}>
                    {error ? (
                      <View>
                        <TabWelcome content={welcomeContent} />
                        <View style={[styles.errorWrap, { paddingTop: 4, paddingBottom: welcomeBottom }]}>
                          <ServiceErrorCard error={error} onRetry={onRefresh} tabKey={title} />
                        </View>
                      </View>
                    ) : (
                      <View style={{ paddingBottom: welcomeBottom }}>
                        <TabWelcome content={welcomeContent} />
                      </View>
                    )}
                  </View>
                  <View style={{ height: menuHeight }} />
                </ScrollView>

                {fixedTopSlot ? (
                  <View style={[styles.fixedTopSlot, { height: headerHeight, top: fixedTopSlotOffset }]} pointerEvents="box-none">
                    {fixedTopSlot}
                  </View>
                ) : null}
              </>
            ) : (
              <>
                <ScrollView
                  contentContainerStyle={[
                    styles.content,
                    {
                      paddingHorizontal: horizontalPadding,
                      paddingBottom: contentBottomPadding,
                      gap: contentGap,
                    },
                    contentContainerStyle,
                  ]}
                  onScroll={onEndReached ? handleScroll : undefined}
                  scrollEventThrottle={onEndReached ? 64 : undefined}
                >
                  <View style={{ paddingTop: injectedTopInset }}>
                    {children}
                  </View>
                  <View style={{ height: menuHeight }} />
                </ScrollView>

                {fixedTopSlot ? (
                  <View style={[styles.fixedTopSlot, { height: headerHeight, top: fixedTopSlotOffset }]} pointerEvents="box-none">
                    {fixedTopSlot}
                  </View>
                ) : null}
              </>
            )}
          </ContentTransition>
        </SafeAreaView>
      </View>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  safeArea: { flex: 1 },
  scrollHost: { flex: 1 },
  errorWrap: {
    width: '100%',
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 40,
    gap: 12,
  },
  fixedTopSlot: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    justifyContent: 'center',
  },
});
