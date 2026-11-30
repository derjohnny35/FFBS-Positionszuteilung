import { describe, expect, it, vi } from 'vitest';
import { createMember } from '../domain/members';
import { AppStore } from './appStore';
import { createMemoryStore, loadState } from './storage';

const anna = createMember('Anna', ['GF'], 'a');

describe('AppStore', () => {
  it('speichert jede Änderung sofort und benachrichtigt Abonnenten', () => {
    const storage = createMemoryStore();
    const store = new AppStore(storage);
    const listener = vi.fn();
    store.subscribe(listener);

    store.dispatch({ type: 'members/add', member: anna });

    expect(store.getSnapshot().state.members).toEqual([anna]);
    expect(loadState(storage).state.members).toEqual([anna]);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('ignoriert Aktionen ohne Wirkung', () => {
    const store = new AppStore(createMemoryStore());
    const listener = vi.fn();
    store.subscribe(listener);
    store.dispatch({ type: 'result/confirm' });
    expect(listener).not.toHaveBeenCalled();
  });

  it('meldet fehlgeschlagenes Speichern, behält aber den Zustand', () => {
    const storage = createMemoryStore();
    storage.setItem = () => {
      throw new Error('voll');
    };
    const store = new AppStore(storage);
    store.dispatch({ type: 'members/add', member: anna });
    expect(store.getSnapshot().state.members).toEqual([anna]);
    expect(store.getSnapshot().storageProblem).toMatch(/nicht .* gespeichert/);
    store.dismissStorageProblem();
    expect(store.getSnapshot().storageProblem).toBeNull();
  });

  it('abgemeldete Abonnenten werden nicht mehr benachrichtigt', () => {
    const store = new AppStore(createMemoryStore());
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    unsubscribe();
    store.dispatch({ type: 'members/add', member: anna });
    expect(listener).not.toHaveBeenCalled();
  });
});
