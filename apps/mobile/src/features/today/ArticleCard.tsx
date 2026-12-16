import type { TodayArticle } from '@lazynews/shared';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../theme';

const timeFormat = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' });

interface ArticleCardProps {
  readonly article: TodayArticle;
}

export function ArticleCard({ article }: ArticleCardProps) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => void Linking.openURL(article.url)}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.meta}>
        <Text style={styles.source}>{article.source.name}</Text>
        {/* publishedAt est une vraie Date grâce au codec du schéma partagé */}
        <Text style={styles.time}>{timeFormat.format(article.publishedAt)}</Text>
      </View>
      <Text style={styles.title}>{article.title}</Text>
      {article.lead !== null && (
        <Text style={styles.lead} numberOfLines={3}>
          {article.lead}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 16,
    gap: 6,
  },
  pressed: { opacity: 0.7 },
  meta: { flexDirection: 'row', justifyContent: 'space-between' },
  source: { color: colors.accent, fontWeight: '600', fontSize: 13 },
  time: { color: colors.muted, fontSize: 13 },
  title: { color: colors.text, fontSize: 17, fontWeight: '600', lineHeight: 23 },
  lead: { color: colors.muted, fontSize: 15, lineHeight: 21 },
});
