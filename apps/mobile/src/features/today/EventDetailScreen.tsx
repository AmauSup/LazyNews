import { CATEGORY_LABELS, type TodayEvent } from '@lazynews/shared';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../theme';
import { SummaryBlock } from './EventCard';
import { formatTime } from './format';
import { summaryDisplay } from './today-state';

interface EventDetailScreenProps {
  readonly event: TodayEvent;
  readonly summariesEnabled: boolean;
  readonly onBack: () => void;
}

/** Détail d'un sujet : résumé complet et tous les articles, chacun ouvrant le site du média. */
export function EventDetailScreen({ event, summariesEnabled, onBack }: EventDetailScreenProps) {
  const display = summaryDisplay(event, summariesEnabled);
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Pressable accessibilityRole="button" onPress={onBack} style={styles.back} hitSlop={12}>
        <Text style={styles.backText}>‹ Sujets du jour</Text>
      </Pressable>
      <Text style={styles.category}>{CATEGORY_LABELS[event.category]}</Text>
      <Text style={styles.title}>{event.title}</Text>
      <Text style={styles.sources}>{event.sources.map((source) => source.name).join(' · ')}</Text>

      <View style={styles.summaryBox}>
        {display.kind === 'summary' && <Text style={styles.summaryLabel}>Résumé (Mistral)</Text>}
        <SummaryBlock display={display} />
      </View>

      <Text style={styles.section}>{event.articles.length} articles</Text>
      {event.articles.map((article) => (
        <Pressable
          key={article.id}
          accessibilityRole="link"
          onPress={() => void Linking.openURL(article.url)}
          style={({ pressed }) => [styles.article, pressed && styles.pressed]}
        >
          <Text style={styles.articleMeta}>
            {article.source.name} · {formatTime(article.publishedAt)}
          </Text>
          <Text style={styles.articleTitle}>{article.title}</Text>
          {article.lead !== null && (
            <Text style={styles.articleLead} numberOfLines={3}>
              {article.lead}
            </Text>
          )}
          <Text style={styles.open}>Lire sur {article.source.name} ›</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 48, gap: 8, width: '100%', maxWidth: 720, alignSelf: 'center' },
  back: { alignSelf: 'flex-start', paddingVertical: 6, marginBottom: 8 },
  backText: { color: colors.accent, fontSize: 16, fontWeight: '600' },
  category: { color: colors.accent, fontWeight: '700', fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5 },
  title: { color: colors.text, fontSize: 24, fontWeight: '700', lineHeight: 31 },
  sources: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  summaryBox: { backgroundColor: colors.surface, borderRadius: 12, padding: 16, gap: 6, marginVertical: 8 },
  summaryLabel: { color: colors.muted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  section: { color: colors.text, fontSize: 16, fontWeight: '700', marginTop: 8 },
  article: { backgroundColor: colors.surface, borderRadius: 12, padding: 14, gap: 4 },
  pressed: { opacity: 0.7 },
  articleMeta: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  articleTitle: { color: colors.text, fontSize: 16, fontWeight: '600', lineHeight: 22 },
  articleLead: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  open: { color: colors.accent, fontSize: 14, fontWeight: '600', marginTop: 4 },
});
