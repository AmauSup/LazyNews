import type { TodayArticle, TodayEvent } from '@lazynews/shared';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../theme';
import { summaryDisplay } from './today-state';

const timeFormat = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' });

interface EventCardProps {
  readonly event: TodayEvent;
  readonly summariesEnabled: boolean;
}

/** Une carte par sujet. Un seul article : un clic l'ouvre. Plusieurs : un clic déplie la liste. */
export function EventCard({ event, summariesEnabled }: EventCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [single] = event.articles;
  const isSingle = event.articles.length === 1 && single !== undefined;
  const display = summaryDisplay(event, summariesEnabled);

  const onPress = () => {
    if (isSingle) void Linking.openURL(single.url);
    else setExpanded((value) => !value);
  };

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole={isSingle ? 'link' : 'button'}
        onPress={onPress}
        style={({ pressed }) => [styles.body, pressed && styles.pressed]}
      >
        <View style={styles.meta}>
          <Text style={styles.sources} numberOfLines={1}>
            {event.sources.map((source) => source.name).join(' · ')}
          </Text>
          {/* lastPublishedAt est une vraie Date grâce au codec du schéma partagé */}
          <Text style={styles.time}>{timeFormat.format(event.lastPublishedAt)}</Text>
        </View>
        <Text style={styles.title}>{event.title}</Text>
        <SummaryBlock display={display} />
        {!isSingle && (
          <Text style={styles.toggle}>
            {expanded ? 'Masquer les articles' : `${event.articles.length} articles · voir les sources`}
          </Text>
        )}
      </Pressable>
      {expanded && (
        <View style={styles.articles}>
          {event.articles.map((article) => (
            <ArticleLink key={article.id} article={article} />
          ))}
        </View>
      )}
    </View>
  );
}

function SummaryBlock({ display }: { display: ReturnType<typeof summaryDisplay> }) {
  switch (display.kind) {
    case 'summary':
      return <Text style={styles.summary}>{display.text}</Text>;
    case 'notice':
      return <Text style={styles.notice}>{display.text}</Text>;
    case 'lead':
      return (
        <Text style={styles.lead} numberOfLines={3}>
          {display.text}
        </Text>
      );
    case 'none':
      return null;
  }
}

function ArticleLink({ article }: { article: TodayArticle }) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => void Linking.openURL(article.url)}
      style={({ pressed }) => [styles.article, pressed && styles.pressed]}
    >
      <Text style={styles.articleSource}>
        {article.source.name} · {timeFormat.format(article.publishedAt)}
      </Text>
      <Text style={styles.articleTitle}>{article.title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 12, overflow: 'hidden' },
  body: { padding: 16, gap: 6 },
  pressed: { opacity: 0.7 },
  meta: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  sources: { color: colors.accent, fontWeight: '600', fontSize: 13, flexShrink: 1 },
  time: { color: colors.muted, fontSize: 13 },
  title: { color: colors.text, fontSize: 17, fontWeight: '600', lineHeight: 23 },
  summary: { color: colors.text, fontSize: 15, lineHeight: 22 },
  notice: { color: colors.muted, fontSize: 14, fontStyle: 'italic' },
  lead: { color: colors.muted, fontSize: 15, lineHeight: 21 },
  toggle: { color: colors.accent, fontSize: 14, fontWeight: '600', marginTop: 4 },
  articles: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  article: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  articleSource: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  articleTitle: { color: colors.text, fontSize: 15, lineHeight: 21 },
});
