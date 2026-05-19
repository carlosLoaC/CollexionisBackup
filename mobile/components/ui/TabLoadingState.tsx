import { BrandedLoader } from '@/components/ui/BrandedLoader';
import { StyleSheet, View } from 'react-native';

export function TabLoadingState() {
  return (
    <View pointerEvents="none" style={styles.placeholder}>
      <BrandedLoader size="md" />
    </View>
  );
}

const styles = StyleSheet.create({
  placeholder: {
    flex: 1,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
