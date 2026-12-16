import { CATEGORY_LABELS, type SourceSummary } from '@lazynews/shared';
import type { CategoryFilter, Filters, SourceFilter, categoryCounts } from './filters';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { colors } from '../../theme';


interface FilterBarProps {
  readonly filters: Filters;
  readonly categories: ReturnType<typeof categoryCounts>;
  readonly sources: readonly SourceSummary[];
  readonly onChange: (filters: Filters) => void;
}

export function FilterBar({ filters, categories, sources, onChange }: FilterBarProps) {
  const setCategory = (category: CategoryFilter) => {
    onChange({ ...filters, category });
  };
  const setSource = (source: SourceFilter) => {
    onChange({ ...filters, source });
  };
  const isCategory = (key: string) =>
    filters.category.kind === 'category' && filters.category.category === key;
  const isSource = (id: string) => filters.source.kind === 'source' && filters.source.sourceId === id;

  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        <Chip label="À la une" active={filters.category.kind === 'headlines'} onPress={() => { setCategory({ kind: 'headlines' }); }} />
        {categories.map(({ category, count }) => (
          <Chip
            key={category}
            label={`${CATEGORY_LABELS[category]} · ${count}`}
            active={isCategory(category)}
            onPress={() => { setCategory({ kind: 'category', category }); }}
          />
        ))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        <Chip label="Tous les médias" small active={filters.source.kind === 'all'} onPress={() => { setSource({ kind: 'all' }); }} />
        {sources.map((source) => (
          <Chip
            key={source.id}
            label={source.name}
            small
            active={isSource(source.id)}
            onPress={() => { setSource({ kind: 'source', sourceId: source.id }); }}
          />
        ))}
      </ScrollView>
    </>
  );
}

interface ChipProps {
  readonly label: string;
  readonly active: boolean;
  readonly small?: boolean;
  readonly onPress: () => void;
}

function Chip({ label, active, small = false, onPress }: ChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.chip, small && styles.chipSmall, active && styles.chipActive]}
    >
      <Text style={[styles.chipText, small && styles.chipTextSmall, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: 16, gap: 8, paddingBottom: 10 },
  chip: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  chipSmall: { paddingHorizontal: 11, paddingVertical: 5 },
  chipActive: { backgroundColor: colors.text, borderColor: colors.text },
  chipText: { color: colors.text, fontSize: 14, fontWeight: '600' },
  chipTextSmall: { fontSize: 13, fontWeight: '500' },
  chipTextActive: { color: colors.surface },
});
