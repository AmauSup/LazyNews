import { useCallback, useEffect, useState } from 'react';
import { fetchTodayEvents } from '../../api/client';
import { startReload, toScreenState, type TodayScreenState } from './today-state';

/** Charge les sujets du jour et expose l'état de l'écran + une fonction pour réessayer. */
export function useTodayEvents(): { state: TodayScreenState; reload: () => void } {
  const [state, setState] = useState<TodayScreenState>({ status: 'loading' });
  // Chaque incrément relance le chargement
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void fetchTodayEvents(controller.signal).then((result) => {
      if (!controller.signal.aborted) setState(toScreenState(result));
    });
    // Écran quitté ou nouvel essai : la requête précédente est annulée
    return () => {
      controller.abort();
    };
  }, [attempt]);

  const reload = useCallback(() => {
    setState(startReload);
    setAttempt((n) => n + 1);
  }, []);

  return { state, reload };
}
