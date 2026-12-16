import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../theme';
import { EventCard } from './EventCard';
import { errorMessage, type TodayScreenState } from './today-state';
import { useTodayEvents } from './useTodayEvents';

export function TodayScreen() {
  const { state, reload } = useTodayEvents();

  return (
    <View style={styles.screen}>
      <View style={styles.column}>
        <Text style={styles.heading}>Sujets du jour</Text>
        <Content state={state} onRetry={reload} />
      </View>
    </View>
  );
}

/** Un rendu par état ; le switch est exhaustif (vérifié par ESLint et TypeScript). */
function Content({ state, onRetry }: { state: TodayScreenState; onRetry: () => void }) {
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
        <FlatList
          data={state.events}
          keyExtractor={(event) => event.id}
          renderItem={({ item }) => <EventCard event={item} summariesEnabled={state.summariesEnabled} />}
          contentContainerStyle={styles.list}
          // Tirer vers le bas pour recharger (les résumés arrivent après la lecture des flux)
          refreshing={false}
          onRefresh={onRetry}
        />
      );
  }
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, paddingTop: 56 },
  heading: { fontSize: 28, fontWeight: '700', color: colors.text, paddingHorizontal: 16, marginBottom: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 },
  message: { fontSize: 16, color: colors.muted, textAlign: 'center' },
  error: { color: colors.danger },
  button: { backgroundColor: colors.accent, borderRadius: 8, paddingHorizontal: 20, paddingVertical: 10 },
  buttonText: { color: '#ffffff', fontWeight: '600', fontSize: 16 },
  column: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center' },
  list: { paddingHorizontal: 16, paddingBottom: 32, gap: 12 },
});
