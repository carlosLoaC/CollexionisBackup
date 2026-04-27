import { Fonts } from '@/constants/globals';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TabScreen } from './TabScreen';

interface TabPlaceholderProps {
  title: string;
}

export function TabPlaceholder({ title }: TabPlaceholderProps) {
  const palette = useThemePalette();

  return (
    <TabScreen>
      <View style={styles.container}>
        <SafeAreaView style={styles.safeArea} edges={['top']}>
          <View style={styles.header}>
            <Text style={[styles.headerTitle, { color: palette.ivoryWhite }]}>{title}</Text>
          </View>
          <View style={styles.content}>
            <Text style={[styles.subtitle, { color: palette.textSecondary }]}>Esta sección será implementada pronto</Text>
          </View>
        </SafeAreaView>
      </View>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  safeArea: { flex: 1 },
  header: {
    paddingTop: 12,
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '600',
    letterSpacing: 0.5,
    fontFamily: Fonts.serif,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  subtitle: {
    fontSize: 16,
    textAlign: 'center',
  },
});
