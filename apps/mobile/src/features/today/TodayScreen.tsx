import type { TodayEvent } from '@lazynews/shared';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, SectionList, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../theme';
import { BriefRow, EventCard } from './EventCard';
import { FilterBar } from './FilterBar';
import { applyFilters, availableSources, categoryCounts, DEFAULT_FILTERS, type Filters } from './filters';
import { errorMessage, type TodayScreenState } from './today-state';

interface TodayScreenProps {
  readonly state: TodayScreenState;
  readonly onReload: () => void;
  readonly onOpenEvent: (event: TodayEvent) => void;
}

export function TodayScreen({ state, onReload, onOpenEvent }: TodayScreenProps) {
  return (
    <View style={styles.column}>
      <Text style={styles.heading}>Sujets du jour</Text>
      <Content state={state} onRetry={onReload} onOpenEvent={onOpenEvent} />
    </View>
  );
}

/** Un rendu par état ; le switch est exhaustif (vérifié par ESLint et TypeScript). */
function Content({
  state,
  onRetry,
  onOpenEvent,
}: {
  state: TodayScreenState;
  onRetry: () => void;
  onOpenEvent: (event: TodayEvent) => void;
}) {
  switch (state.status) {
    case 'loading':
      return (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      );
    case 'empty':
      return (
        <View style={styles.center}>
          <Text style={styles.message}>Pas encore de sujets aujourd&apos;hui.</Text>
        </View>
      );
    case 'error':
      return (
        <View style={styles.center}>
          <Text style={[styles.message, styles.error]}>{errorMessage(state.error)}</Text>
          <Pressable accessibilityRole="button" onPress={onRetry} style={styles.button}>
            <Text style={styles.buttonText}>Réessayer</Text>
          </Pressable>
        </View>
      );
    case 'success':
      return (
        <EventList
          events={state.events}
          summariesEnabled={state.summariesEnabled}
          refreshing={state.refreshing}
          onRefresh={onRetry}
          onOpenEvent={onOpenEvent}
        />
      );
  }
}

/** Les deux sections de la liste, en union discriminée : le rendu dépend du type de section. */
type Section =
  | { readonly kind: 'headlines'; readonly title: string; readonly data: readonly TodayEvent[] }
  | { readonly kind: 'briefs'; readonly title: string; readonly data: readonly TodayEvent[] };

interface EventListProps {
  readonly events: readonly TodayEvent[];
  readonly summariesEnabled: boolean;
  readonly refreshing: boolean;
  readonly onRefresh: () => void;
  readonly onOpenEvent: (event: TodayEvent) => void;
}

function EventList({ events, summariesEnabled, refreshing, onRefresh, onOpenEvent }: EventListProps) {
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const categories = useMemo(() => categoryCounts(events), [events]);
  const sources = useMemo(() => availableSources(events), [events]);
  const { headlines, briefs } = useMemo(() => applyFilters(events, filters), [events, filters]);

  const sections: Section[] = [
    { kind: 'headlines' as const, title: 'À la une', data: headlines },
    { kind: 'briefs' as const, title: 'En bref', data: briefs },
  ].filter((section) => section.data.length > 0);

  return (
    <SectionList<TodayEvent, Section>
      sections={sections}
      keyExtractor={(event) => event.id}
      ListHeaderComponent={
        <FilterBar filters={filters} categories={categories} sources={sources} onChange={setFilters} />
      }
      renderSectionHeader={({ section }) => (
        <Text style={styles.sectionTitle}>
          {section.title} · {section.data.length}
        </Text>
      )}
      renderItem={({ item, section }) => {
        switch (section.kind) {
          case 'headlines':
            return (
              <View style={styles.cardWrap}>
                <EventCard event={item} summariesEnabled={summariesEnabled} onOpen={onOpenEvent} />
              </View>
            );
          case 'briefs':
            return (
              <View style={styles.briefWrap}>
                <BriefRow event={item} />
              </View>
            );
        }
      }}
      ListEmptyComponent={<Text style={[styles.message, styles.emptyFilter]}>Aucun sujet pour ces filtres.</Text>}
      stickySectionHeadersEnabled={false}
      contentContainerStyle={styles.list}
      // Tirer vers le bas pour recharger : la liste reste affichée pendant le chargement
      refreshing={refreshing}
      onRefresh={onRefresh}
    />
  );
}

const styles = StyleSheet.create({
  column: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center' },
  heading: { fontSize: 28, fontWeight: '700', color: colors.text, paddingHorizontal: 16, marginBottom: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 },
  message: { fontSize: 16, color: colors.muted, textAlign: 'center' },
  emptyFilter: { marginTop: 32 },
  error: { color: colors.danger },
  button: { backgroundColor: colors.accent, borderRadius: 8, paddingHorizontal: 20, paddingVertical: 10 },
  buttonText: { color: '#ffffff', fontWeight: '600', fontSize: 16 },
  list: { paddingBottom: 32 },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
  },
  cardWrap: { paddingHorizontal: 16, paddingBottom: 12 },
  briefWrap: { paddingHorizontal: 16 },
});
