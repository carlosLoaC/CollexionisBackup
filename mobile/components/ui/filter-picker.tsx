import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

type FilterPickerProps = {
  filters: Array<string | { value: string; label: string }>;
  selected: string[];
  onToggle: (value: string) => void;
  accentColor: string;
  borderColor: string;
  textColor: string;
  accentTextColor: string;
  layout?: 'row' | 'column';
};

export default function FilterPicker({
  filters,
  selected,
  onToggle,
  accentColor,
  borderColor,
  textColor,
  accentTextColor,
  layout = 'row',
}: FilterPickerProps) {
  return (
    <View style={[styles.grid, layout === 'column' ? styles.gridColumn : styles.gridRow]}>
      {filters.map((item) => {
        const value = typeof item === 'string' ? item : item.value;
        const label = typeof item === 'string' ? item : item.label;
        const isActive = selected.includes(value);
        return (
          <TouchableOpacity
            key={value}
            onPress={() => onToggle(value)}
            style={[
              styles.pill,
              layout === 'column' && styles.pillColumn,
              {
                borderColor,
                backgroundColor: isActive ? accentColor : 'transparent',
              },
            ]}
          >
            <Text
              style={{
                color: isActive ? accentTextColor : textColor,
                fontSize: 12,
                fontWeight: '600',
              }}
            >
              {label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    gap: 8,
  },
  gridRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  gridColumn: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  pill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  pillColumn: {
    alignSelf: 'stretch',
  },
});
