import { createInitialState, parseState, serializeState, type AppState } from './appState';

/** Minimale Schnittstelle eines Schlüssel-Wert-Speichers (z. B. `localStorage`). */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const STORAGE_KEY = 'ffbs-positionen/state';
const CORRUPT_KEY_PREFIX = 'ffbs-positionen/unlesbar-';

export interface LoadResult {
  readonly state: AppState;
  /** Gesetzt, wenn gespeicherte Daten nicht gelesen werden konnten. */
  readonly problem: string | null;
}

/**
 * Lädt den gespeicherten Zustand. Unlesbare Daten werden nicht überschrieben, sondern unter
 * einem eigenen Schlüssel aufbewahrt, damit sie nicht verloren gehen.
 */
export function loadState(store: KeyValueStore, now: () => Date = () => new Date()): LoadResult {
  const raw = store.getItem(STORAGE_KEY);
  if (raw === null) return { state: createInitialState(), problem: null };
  try {
    return { state: parseState(raw), problem: null };
  } catch (error) {
    store.setItem(`${CORRUPT_KEY_PREFIX}${now().toISOString()}`, raw);
    const reason = error instanceof Error ? error.message : String(error);
    return {
      state: createInitialState(),
      problem: `Die gespeicherten Daten konnten nicht gelesen werden (${reason}). Bitte ein Backup laden.`,
    };
  }
}

export function saveState(store: KeyValueStore, state: AppState): void {
  store.setItem(STORAGE_KEY, serializeState(state));
}

/** Speicher im Arbeitsspeicher, z. B. für Tests. */
export function createMemoryStore(initial: Record<string, string> = {}): KeyValueStore & {
  readonly data: Map<string, string>;
} {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
  };
}

/** Bittet den Browser, die Daten nicht automatisch zu löschen (falls unterstützt). */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
