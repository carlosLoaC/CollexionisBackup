import { useTabLayer } from '@/contexts/TabLayerContext';
import { TabWelcome } from '@/components/welcome/TabWelcome';
import { TabLoadingState } from '@/components/ui/TabLoadingState';
import { TabScreen } from '@/components/ui/TabScreen';
import { ServiceErrorCard } from '@/components/ui/ServiceErrorCard';
import { useTabWelcomeContent } from '@/hooks/use-tab-welcome-content';
import { Children, Fragment, ReactElement, ReactNode, isValidElement } from 'react';
import { ScrollView, StyleProp, StyleSheet, View, ViewStyle, useWindowDimensions } from 'react-native';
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
  children: ReactNode;
};

export function ApiDataTab({ title, loading, refreshing, error, onRefresh, contentContainerStyle, fixedTopSlot, fixedTopSlotOffset = 0, children }: Props) {
  const { width } = useWindowDimensions();
  const { headerHeight, contentTopInset, menuHeight } = useTabLayer();
  const uiScale = clamp(width / 390, 0.88, 1.24);
  const horizontalPadding = Math.round(clamp(16 * uiScale, 12, 22));
  const contentGap = Math.round(clamp(12 * uiScale, 8, 16));
  const contentBottomPadding = Math.round(clamp(40 * uiScale, 28, 56));
  const welcomeBottom = Math.round(clamp(20 * uiScale, 14, 28));
  const resolvedTitle = title && title.includes('.') ? title : title;
  const welcomeContent = useTabWelcomeContent(title);
  const isEmpty = !hasRenderableContent(children);
  void resolvedTitle;
  void refreshing;

  return (
    <TabScreen respectLayerSpacing={false}>
      <View style={styles.container}>
        <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
          {loading ? (
            <TabLoadingState />
          ) : (
            <View style={styles.scrollHost}>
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
              >
                <View style={{ paddingTop: contentTopInset }}>
                  {error ? (
                    <View style={[styles.errorWrap, { paddingBottom: welcomeBottom }]}>
                      <ServiceErrorCard error={error} onRetry={onRefresh} />
                    </View>
                  ) : isEmpty ? (
                    <View style={{ paddingBottom: welcomeBottom }}>
                      <TabWelcome content={welcomeContent} />
                    </View>
                  ) : children}
                </View>
                <View style={{ height: menuHeight }} />
              </ScrollView>

              {fixedTopSlot ? (
                <View style={[styles.fixedTopSlot, { height: headerHeight, top: fixedTopSlotOffset }]} pointerEvents="box-none">
                  {fixedTopSlot}
                </View>
              ) : null}
            </View>
          )}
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
