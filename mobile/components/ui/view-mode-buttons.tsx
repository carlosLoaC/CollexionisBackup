import { useThemePalette } from '@/hooks/use-theme-palette';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, TouchableOpacity, View } from 'react-native';

type ViewMode = 'card' | 'list' | 'checklist';

interface ViewModeButtonsProps {
  viewMode: ViewMode;
  onChange: (mode: ViewMode) => void;
  showChecklist?: boolean;
  density?: 'compact' | 'regular';
  modes?: ViewMode[];
  selectedStyle?: 'filled' | 'circle';
}

export function ViewModeButtons({
  viewMode,
  onChange,
  showChecklist = false,
  density = 'regular',
  modes,
  selectedStyle = 'filled',
}: ViewModeButtonsProps) {
  const palette = useThemePalette();
  const styles = makeStyles(palette, density, selectedStyle);
  const iconSize = density === 'compact' ? 18 : 20;
  const visibleModes = modes && modes.length > 0
    ? modes
    : showChecklist
      ? ['checklist', 'list', 'card']
      : ['list', 'card'];

  const iconColor = (active: boolean) => (active ? palette.pastelGold : palette.textSecondary);

  return (
    <View style={styles.container}>
      {visibleModes.includes('checklist') && (
        <TouchableOpacity
          style={[styles.button, viewMode === 'checklist' && styles.buttonActive]}
          onPress={() => onChange('checklist')}
          activeOpacity={0.7}
        >
          <Ionicons name="checkbox-outline" size={iconSize} color={iconColor(viewMode === 'checklist')} />
        </TouchableOpacity>
      )}
      {visibleModes.includes('list') && (
        <TouchableOpacity
          style={[styles.button, viewMode === 'list' && styles.buttonActive]}
          onPress={() => onChange('list')}
          activeOpacity={0.7}
        >
          <Ionicons name="list" size={iconSize} color={iconColor(viewMode === 'list')} />
        </TouchableOpacity>
      )}
      {visibleModes.includes('card') && (
        <TouchableOpacity
          style={[styles.button, viewMode === 'card' && styles.buttonActive]}
          onPress={() => onChange('card')}
          activeOpacity={0.7}
        >
          <Ionicons name="grid" size={iconSize} color={iconColor(viewMode === 'card')} />
        </TouchableOpacity>
      )}
    </View>
  );
}

const makeStyles = (
  palette: ReturnType<typeof useThemePalette>,
  density: 'compact' | 'regular',
  selectedStyle: 'filled' | 'circle'
) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      gap: density === 'compact' ? 6 : 8,
      alignItems: 'center',
    },
    button: {
      width: density === 'compact' ? 36 : 40,
      height: density === 'compact' ? 36 : 40,
      borderRadius: density === 'compact' ? 18 : 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'transparent',
      borderWidth: selectedStyle === 'circle' ? 1.5 : 1,
      borderColor: 'transparent',
    },
    buttonActive: {
      backgroundColor: selectedStyle === 'circle' ? 'transparent' : palette.background,
      borderColor: palette.pastelGold,
    },
  });
