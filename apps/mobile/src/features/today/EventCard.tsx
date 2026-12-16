import { CATEGORY_LABELS, type TodayEvent } from '@lazynews/shared';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../theme';
import { formatTime } from './format';
import { summaryDisplay, type SummaryDisplay } from './today-state';

interface EventCardProps {
  readonly event: TodayEvent;
  readonly summariesEnabled: boolean;
  readonly onOpen: (event: TodayEvent) => void;
}

/** Carte d'un sujet couvert par plusieurs médias : un clic ouvre le détail. */
export function EventCard({ event, summariesEnabled, onOpen }: EventCardProps) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => { onOpen(event); }}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.meta}>
        <Text style={styles.category}>{CATEGORY_LABELS[event.category]}</Text>
        <Text style={styles.time}>{formatTime(event.lastPublishedAt)}</Text>
      </View>
      <Text style={styles.title}>{event.title}</Text>
      <SummaryBlock display={summaryDisplay(event, summariesEnabled)} numberOfLines={4} />
      <Text style={styles.sources} numberOfLines={1}>
        {event.sources.length} médias · {event.sources.map((source) => source.name).join(', ')}
      </Text>
    </Pressable>
  );
}

/** Ligne compacte d'un sujet couvert par un seul média : un clic ouvre l'article. */
export function BriefRow({ event }: { readonly event: TodayEvent }) {
  const [article] = event.articles;
  if (article === undefined) return null;
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => void Linking.openURL(article.url)}
      style={({ pressed }) => [styles.brief, pressed && styles.pressed]}
    >
      <Text style={styles.briefMeta}>
        {article.source.name} · {CATEGORY_LABELS[event.category]} · {formatTime(article.publishedAt)}
      </Text>
      <Text style={styles.briefTitle} numberOfLines={2}>
        {article.title}
      </Text>
    </Pressable>
  );
}

export function SummaryBlock({ display, numberOfLines }: { display: SummaryDisplay; numberOfLines?: number }) {
  const lines = numberOfLines === undefined ? {} : { numberOfLines };
  switch (display.kind) {
    case 'summary':
      return <Text style={styles.summary} {...lines}>{display.text}</Text>;
    case 'notice':
      return <Text style={styles.notice}>{display.text}</Text>;
    case 'lead':
      return <Text style={styles.lead} {...lines}>{display.text}</Text>;
    case 'none':
      return null;
  }
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: 16, gap: 6 },
  pressed: { opacity: 0.7 },
  meta: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  category: { color: colors.accent, fontWeight: '700', fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5 },
  time: { color: colors.muted, fontSize: 13 },
  title: { color: colors.text, fontSize: 18, fontWeight: '700', lineHeight: 24 },
  summary: { color: colors.text, fontSize: 15, lineHeight: 22 },
  notice: { color: colors.muted, fontSize: 14, fontStyle: 'italic' },
  lead: { color: colors.muted, fontSize: 15, lineHeight: 21 },
  sources: { color: colors.muted, fontSize: 13, fontWeight: '600', marginTop: 4 },
  brief: {
    paddingVertical: 12,
    gap: 3,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  briefMeta: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  briefTitle: { color: colors.text, fontSize: 15, lineHeight: 21 },
});
