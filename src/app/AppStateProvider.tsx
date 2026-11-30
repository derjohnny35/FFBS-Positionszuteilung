import { useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AppStore } from '../state/appStore';
import type { KeyValueStore } from '../state/storage';
import { AppContext, type AppContextValue } from './appContext';

export interface AppStateProviderProps {
  readonly children: ReactNode;
  /** Speicher für den App-Zustand (Standard: `localStorage`). */
  readonly storage?: KeyValueStore;
}

/** Stellt den App-Zustand bereit; jede Änderung wird sofort auf dem Gerät gespeichert. */
export function AppStateProvider({
  children,
  storage = window.localStorage,
}: AppStateProviderProps) {
  const [store] = useState(() => new AppStore(storage));
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot);

  const value = useMemo<AppContextValue>(
    () => ({
      state: snapshot.state,
      dispatch: store.dispatch,
      storageProblem: snapshot.storageProblem,
      dismissStorageProblem: store.dismissStorageProblem,
    }),
    [snapshot, store],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
