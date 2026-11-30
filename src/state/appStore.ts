import type { AppState } from './appState';
import { reducer, type Action } from './reducer';
import { loadState, saveState, type KeyValueStore } from './storage';

export interface AppSnapshot {
  readonly state: AppState;
  /** Meldung, wenn Daten nicht gelesen oder gespeichert werden konnten. */
  readonly storageProblem: string | null;
}

const SAVE_FAILED =
  'Die Daten konnten nicht auf dem Gerät gespeichert werden. Bitte ein Backup exportieren.';

/**
 * Hält den App-Zustand außerhalb von React, speichert jede Änderung sofort und benachrichtigt
 * Abonnenten (für `useSyncExternalStore`).
 */
export class AppStore {
  private snapshot: AppSnapshot;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly storage: KeyValueStore) {
    const loaded = loadState(storage);
    this.snapshot = { state: loaded.state, storageProblem: loaded.problem };
  }

  readonly getSnapshot = (): AppSnapshot => this.snapshot;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly dispatch = (action: Action): void => {
    const state = reducer(this.snapshot.state, action);
    if (state === this.snapshot.state) return;
    let storageProblem = this.snapshot.storageProblem;
    try {
      saveState(this.storage, state);
    } catch {
      storageProblem = SAVE_FAILED;
    }
    this.update({ state, storageProblem });
  };

  readonly dismissStorageProblem = (): void => {
    if (this.snapshot.storageProblem !== null)
      this.update({ ...this.snapshot, storageProblem: null });
  };

  private update(snapshot: AppSnapshot): void {
    this.snapshot = snapshot;
    for (const listener of this.listeners) listener();
  }
}
