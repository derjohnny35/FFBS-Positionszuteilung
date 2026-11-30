import { createContext, useContext, type Dispatch } from 'react';
import type { AppState } from '../state/appState';
import type { Action } from '../state/reducer';

export interface AppContextValue {
  readonly state: AppState;
  readonly dispatch: Dispatch<Action>;
  /** Meldung, wenn Daten nicht gelesen oder gespeichert werden konnten. */
  readonly storageProblem: string | null;
  readonly dismissStorageProblem: () => void;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp muss innerhalb von AppStateProvider verwendet werden.');
  return value;
}
