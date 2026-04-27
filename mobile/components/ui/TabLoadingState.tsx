import { useLoadingOverlay } from '@/contexts/LoadingOverlayContext';
import { useIsFocused } from '@react-navigation/native';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

export function TabLoadingState() {
  const { show, hide } = useLoadingOverlay();
  const isFocused = useIsFocused();

  useEffect(() => {
    if (!isFocused) return;
    show();
    return () => hide();
  }, [hide, isFocused, show]);

  return <View pointerEvents="none" style={styles.placeholder} />;
}

const styles = StyleSheet.create({
  placeholder: {
    flex: 1,
    backgroundColor: 'transparent',
  },
});
