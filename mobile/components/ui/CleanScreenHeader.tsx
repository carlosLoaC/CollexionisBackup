import { Fonts } from '@/constants/globals';
import React from 'react';
import {
    LayoutChangeEvent,
    StyleProp,
    StyleSheet,
    Text,
    TextStyle,
    View,
    ViewStyle,
} from 'react-native';

interface CleanScreenHeaderProps {
  title: string;
  subtitle?: string;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  centerContent?: React.ReactNode;
  centerContentFullWidth?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
  titleStyle?: StyleProp<TextStyle>;
  subtitleStyle?: StyleProp<TextStyle>;
  maxTitleLines?: 1 | 2;
}

/**
 * Neutral header for layer-three rendering. Only responsible for
 * positioning text and optional slots; no backgrounds or effects.
 */
export function CleanScreenHeader({
  title,
  subtitle,
  leading,
  trailing,
  centerContent,
  centerContentFullWidth = false,
  containerStyle,
  titleStyle,
  subtitleStyle,
  maxTitleLines = 2,
}: CleanScreenHeaderProps) {
  const [titleHeight, setTitleHeight] = React.useState<number>(0);
  const onTitleLayout = React.useCallback((event: LayoutChangeEvent) => {
    setTitleHeight(event.nativeEvent.layout.height || 0);
  }, []);

  const minTitleBlockHeight = maxTitleLines === 2 ? Math.max(44, titleHeight || 0) : 0;

  return (
    <View style={[styles.container, containerStyle]}>
      {centerContent && centerContentFullWidth ? null : <View style={styles.sideSlot}>{leading}</View>}

      <View
        style={[
          styles.centerBlock,
          centerContent && centerContentFullWidth ? styles.centerBlockFullWidth : null,
          maxTitleLines === 2 ? { minHeight: minTitleBlockHeight } : null,
        ]}
      >
        {centerContent ? (
          centerContent
        ) : (
          <>
            <Text onLayout={onTitleLayout} numberOfLines={maxTitleLines} style={[styles.title, titleStyle]}>
              {title}
            </Text>
            {subtitle ? (
              <Text numberOfLines={1} style={[styles.subtitle, subtitleStyle]}>
                {subtitle}
              </Text>
            ) : null}
          </>
        )}
      </View>

      {centerContent && centerContentFullWidth ? null : <View style={[styles.sideSlot, styles.rightSlot]}>{trailing}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: 'transparent',
  },
  sideSlot: {
    minWidth: 0,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  rightSlot: {
    minWidth: 42,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  centerBlock: {
    flex: 1,
    alignItems: 'flex-start',
    justifyContent: 'center',
    paddingRight: 8,
  },
  centerBlockFullWidth: {
    paddingRight: 0,
  },
  title: {
    fontSize: 24,
    fontWeight: '600',
    fontFamily: Fonts.serif,
  },
  subtitle: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: '500',
  },
});
