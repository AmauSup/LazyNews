import type { TodayEvent } from '@lazynews/shared';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { EventDetailScreen } from './src/features/today/EventDetailScreen';
import { TodayScreen } from './src/features/today/TodayScreen';
import { useTodayEvents } from './src/features/today/useTodayEvents';
import { colors } from './src/theme';

/** Écran affiché : navigation minimale en union discriminée (pas besoin de routeur pour deux écrans). */
type Route = { readonly name: 'today' } | { readonly name: 'event'; readonly event: TodayEvent };

export default function App() {
  const { state, reload } = useTodayEvents();
  const [route, setRoute] = useState<Route>({ name: 'today' });

  // Bouton « retour » d'Android : revenir à la liste plutôt que quitter l'appli
  useEffect(() => {
    if (route.name === 'today') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setRoute({ name: 'today' });
      return true;
    });
    return () => {
      subscription.remove();
    };
  }, [route.name]);

  const summariesEnabled = state.status === 'success' && state.summariesEnabled;

  return (
    <View style={styles.screen}>
      {route.name === 'today' ? (
        <TodayScreen state={state} onReload={reload} onOpenEvent={(event) => { setRoute({ name: 'event', event }); }} />
      ) : (
        <EventDetailScreen
          event={route.event}
          summariesEnabled={summariesEnabled}
          onBack={() => { setRoute({ name: 'today' }); }}
        />
      )}
      <StatusBar style="dark" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, paddingTop: 56 },
});
