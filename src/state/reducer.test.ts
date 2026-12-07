import { describe, expect, it } from 'vitest';
import { addPreAssignment, defaultExerciseConfig } from '../domain/exercise';
import { createMember } from '../domain/members';
import type { VehicleResult } from '../domain/allocation';
import { createInitialState, type AppState } from './appState';
import { reducer, type Action } from './reducer';

const anna = createMember('Anna', ['GF', 'AGT'], 'a');
const ben = createMember('Ben', ['MA'], 'b');

function apply(state: AppState, ...actions: Action[]): AppState {
  return actions.reduce(reducer, state);
}

const withMembers = apply(
  createInitialState(),
  { type: 'members/add', member: anna },
  { type: 'members/add', member: ben },
);

const result: VehicleResult = {
  mode: 'vehicles',
  vehicles: [],
  unassigned: ['a'],
  platoonLeader: null,
};

describe('reducer', () => {
  it('zählt Änderungen an den Stammdaten bis zum nächsten Backup', () => {
    expect(withMembers.backup.changesSinceBackup).toBe(2);
    const updated = apply(withMembers, {
      type: 'members/update',
      member: { ...anna, name: 'Anna B.' },
    });
    expect(updated.members[0]?.name).toBe('Anna B.');
    expect(updated.backup.changesSinceBackup).toBe(3);
    const exported = apply(updated, { type: 'backup/exported', at: '2026-12-01T10:00:00.000Z' });
    expect(exported.backup).toEqual({
      lastBackupAt: '2026-12-01T10:00:00.000Z',
      changesSinceBackup: 0,
    });
  });

  it('schaltet Anwesenheit um und verwirft dabei eine bestehende Losung', () => {
    let state = apply(withMembers, { type: 'attendance/toggle', memberId: 'a' });
    expect(state.session.presentIds).toEqual(['a']);
    state = apply(state, { type: 'result/set', result });
    expect(state.session.step).toBe('result');
    state = apply(state, { type: 'attendance/toggle', memberId: 'b' });
    expect(state.session.presentIds).toEqual(['a', 'b']);
    expect(state.session.result).toBeNull();
  });

  it('ignoriert unbekannte Mitglieder bei der Anwesenheit', () => {
    expect(apply(withMembers, { type: 'attendance/toggle', memberId: 'x' })).toBe(withMembers);
  });

  it('abmelden entfernt Tauglichkeits-Ausnahmen und Vorab-Zuteilungen', () => {
    let state = apply(
      withMembers,
      { type: 'attendance/toggle', memberId: 'a' },
      {
        type: 'attendance/setQualificationsToday',
        memberId: 'a',
        change: { added: [], removed: ['AGT'] },
      },
    );
    state = apply(state, {
      type: 'config/set',
      config: addPreAssignment(state.session.config, {
        memberId: 'a',
        vehicleId: 'HLF20',
        slotId: 'GF',
      }),
    });
    expect(state.session.qualificationsToday).toEqual({ a: { added: [], removed: ['AGT'] } });
    expect(state.session.config.preAssignments).toHaveLength(1);

    state = apply(state, { type: 'attendance/toggle', memberId: 'a' });
    expect(state.session.qualificationsToday).toEqual({});
    expect(state.session.config.preAssignments).toEqual([]);
  });

  it('ändert Qualifikationen nur für heute und nur bei Anwesenden', () => {
    const change = { added: ['MA' as const], removed: ['GF' as const] };
    const set: Action = { type: 'attendance/setQualificationsToday', memberId: 'a', change };
    expect(apply(withMembers, set)).toBe(withMembers);

    const present = apply(withMembers, { type: 'attendance/toggle', memberId: 'a' }, set);
    expect(present.session.qualificationsToday).toEqual({ a: change });
    expect(present.members[0]?.qualifications).toEqual(['GF', 'AGT']);

    const reset = apply(present, {
      type: 'attendance/setQualificationsToday',
      memberId: 'a',
      change: { added: [], removed: [] },
    });
    expect(reset.session.qualificationsToday).toEqual({});
  });

  it('Vorab-Zuteilungen nur für Anwesende', () => {
    const state = apply(withMembers, {
      type: 'config/set',
      config: addPreAssignment(defaultExerciseConfig(), {
        memberId: 'b',
        vehicleId: 'HLF20',
        slotId: 'MA',
      }),
    });
    expect(state.session.config.preAssignments).toEqual([]);
  });

  it('löschen entfernt das Mitglied überall und verwirft betroffene Ergebnisse', () => {
    let state = apply(
      withMembers,
      { type: 'attendance/toggle', memberId: 'a' },
      { type: 'result/set', result },
    );
    expect(state.session.step).toBe('result');
    state = apply(state, { type: 'members/delete', memberId: 'a' });
    expect(state.members.map((m) => m.id)).toEqual(['b']);
    expect(state.session.presentIds).toEqual([]);
    expect(state.session.result).toBeNull();
    // Ohne Ergebnis darf der Ergebnis-Schritt nicht leer angezeigt werden.
    expect(state.session.step).toBe('exercise');
  });

  it('verlässt den Ergebnis-Schritt, wenn eine Änderung das Ergebnis verwirft', () => {
    let state = apply(
      withMembers,
      { type: 'attendance/toggle', memberId: 'a' },
      { type: 'result/set', result },
    );
    state = apply(state, { type: 'config/set', config: defaultExerciseConfig() });
    expect(state.session.result).toBeNull();
    expect(state.session.step).toBe('exercise');
  });

  it('übernimmt importierte Mitglieder (neu und geändert)', () => {
    const changedBen = { ...ben, qualifications: ['MA', 'TF'] as const };
    const carl = createMember('Carl', [], 'c');
    const state = apply(withMembers, { type: 'members/import', members: [changedBen, carl] });
    expect(state.members.map((m) => m.id)).toEqual(['a', 'b', 'c']);
    expect(state.members[1]?.qualifications).toEqual(['MA', 'TF']);
    expect(state.backup.changesSinceBackup).toBe(4);
  });

  it('Wiederherstellung ersetzt die Stammdaten und beginnt eine neue Übung', () => {
    const state = apply(
      withMembers,
      { type: 'attendance/toggle', memberId: 'a' },
      { type: 'members/restore', members: [ben] },
    );
    expect(state.members).toEqual([ben]);
    expect(state.session.presentIds).toEqual([]);
    expect(state.backup.changesSinceBackup).toBe(0);
  });

  it('Ergebnis übernehmen und händisch ändern', () => {
    let state = apply(withMembers, { type: 'result/confirm' });
    expect(state).toBe(withMembers);
    state = apply(state, { type: 'result/set', result }, { type: 'result/confirm' });
    expect(state.session.resultConfirmed).toBe(true);
    const changed: VehicleResult = { ...result, unassigned: [] };
    state = apply(state, { type: 'result/update', result: changed });
    expect(state.session.result).toEqual(changed);
    expect(state.session.resultConfirmed).toBe(true);
  });

  it('zum Ergebnis nur, wenn eines existiert', () => {
    expect(apply(withMembers, { type: 'session/goto', step: 'result' })).toBe(withMembers);
    expect(apply(withMembers, { type: 'session/goto', step: 'exercise' }).session.step).toBe(
      'exercise',
    );
  });

  it('neue Übung setzt die Sitzung zurück, Stammdaten bleiben', () => {
    const state = apply(
      withMembers,
      { type: 'attendance/toggle', memberId: 'a' },
      { type: 'session/new' },
    );
    expect(state.session.presentIds).toEqual([]);
    expect(state.members).toHaveLength(2);
  });
});
