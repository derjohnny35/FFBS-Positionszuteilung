import { describe, expect, it } from 'vitest';
import { allocateVehicles } from '../domain/allocation';
import { addPreAssignment, defaultExerciseConfig } from '../domain/exercise';
import { createMember } from '../domain/members';
import { buildParticipants } from '../domain/participants';
import { createSeededRandom } from '../domain/random';
import { createInitialState, parseState, serializeState, type AppState } from './appState';
import { createMemoryStore, loadState, saveState, STORAGE_KEY } from './storage';

const members = [
  createMember('Anna', ['GF', 'TF', 'AGT'], 'a'),
  createMember('Ben', ['MA'], 'b'),
  createMember('Carl', [], 'c'),
];

function sampleState(): AppState {
  const config = addPreAssignment(defaultExerciseConfig(), {
    memberId: 'b',
    vehicleId: 'HLF20',
    slotId: 'MA',
  });
  const participants = buildParticipants(members, ['a', 'b', 'c'], {});
  return {
    members,
    backup: { lastBackupAt: '2026-12-01T10:00:00.000Z', changesSinceBackup: 2 },
    session: {
      step: 'result',
      presentIds: ['a', 'b', 'c'],
      qualificationsToday: { a: { added: [], removed: ['AGT'] } },
      config,
      result: allocateVehicles({ participants, config, random: createSeededRandom(1) }),
      resultConfirmed: true,
    },
  };
}

describe('Speicherung', () => {
  it('liest gespeicherte Daten unverändert zurück', () => {
    const store = createMemoryStore();
    const state = sampleState();
    saveState(store, state);
    expect(loadState(store)).toEqual({ state, problem: null });
  });

  it('startet ohne gespeicherte Daten leer', () => {
    expect(loadState(createMemoryStore())).toEqual({ state: createInitialState(), problem: null });
  });

  it('bewahrt unlesbare Daten auf, statt sie zu überschreiben', () => {
    const store = createMemoryStore({ [STORAGE_KEY]: '{kaputt' });
    const { state, problem } = loadState(store, () => new Date('2026-12-01T10:00:00Z'));
    expect(state).toEqual(createInitialState());
    expect(problem).toMatch(/Backup laden/);
    expect(store.data.get('ffbs-positionen/unlesbar-2026-12-01T10:00:00.000Z')).toBe('{kaputt');
  });

  it('lehnt beschädigte Stammdaten ab', () => {
    const broken = JSON.stringify({
      schemaVersion: 1,
      members: [{ id: 'a', name: '', qualifications: [] }],
    });
    expect(() => parseState(broken)).toThrow();
    const unknownQualification = JSON.stringify({
      schemaVersion: 1,
      members: [{ id: 'a', name: 'A', qualifications: ['XYZ'] }],
    });
    expect(() => parseState(unknownQualification)).toThrow();
  });

  it('lehnt Daten einer neueren Version ab', () => {
    expect(() => parseState(JSON.stringify({ schemaVersion: 99, members: [] }))).toThrow(/neueren/);
  });

  it('repariert unpassende Übungsdaten, ohne Stammdaten zu verlieren', () => {
    const raw = JSON.parse(serializeState(sampleState())) as {
      session: Record<string, unknown> & { config: Record<string, unknown> };
    };
    raw.session.presentIds = ['a', 'unbekannt'];
    raw.session.config.vehicles = [
      { vehicleId: 'LF10', active: true, crewId: 'riesig' },
      { vehicleId: 'XXL' },
    ];
    raw.session.config.preAssignments = [{ memberId: 'b', vehicleId: 'HLF20', slotId: 'MA' }];
    raw.session.result = { mode: 'vehicles', vehicles: 'kaputt' };
    raw.session.step = 'result';

    const state = parseState(JSON.stringify(raw));
    expect(state.members).toEqual(members);
    expect(state.session.presentIds).toEqual(['a']);
    expect(state.session.config.vehicles.map((v) => [v.vehicleId, v.active, v.crewId])).toEqual([
      ['LF10', true, 'gruppe'],
      ['HLF20', false, 'gruppe'],
      ['GWT', false, 'staffel'],
      ['MTW', false, 'frei'],
    ]);
    expect(state.session.config.preAssignments).toEqual([]);
    expect(state.session.result).toBeNull();
    expect(state.session.step).toBe('exercise');
    expect(state.session.resultConfirmed).toBe(false);
  });

  it('übernimmt abgeschaltete Qualifikationen aus dem alten Format', () => {
    const raw = JSON.parse(serializeState(sampleState())) as { session: Record<string, unknown> };
    delete raw.session.qualificationsToday;
    raw.session.disabledToday = { a: ['AGT', 'MA'], unbekannt: ['GF'] };
    // MA ist bei Anna nicht erfasst und wird daher ignoriert.
    expect(parseState(JSON.stringify(raw)).session.qualificationsToday).toEqual({
      a: { added: [], removed: ['AGT'] },
    });
  });

  it('bereinigt heutige Abweichungen gegen die Stammdaten', () => {
    const raw = JSON.parse(serializeState(sampleState())) as { session: Record<string, unknown> };
    raw.session.qualificationsToday = {
      a: { added: ['GF', 'MA', 'XYZ'], removed: [] },
      c: { added: [], removed: ['TF'] },
    };
    expect(parseState(JSON.stringify(raw)).session.qualificationsToday).toEqual({
      a: { added: ['MA'], removed: [] },
    });
  });

  it('übernimmt Ergebnisse im alten Format und ergänzt fehlende Plätze', () => {
    const raw = JSON.parse(serializeState(sampleState())) as {
      session: Record<string, unknown>;
    };
    // Altes Format: gewählte Gruppe, gespeichert nur die Plätze der Staffel.
    raw.session.result = {
      mode: 'vehicles',
      vehicles: [
        {
          vehicleId: 'HLF20',
          selectedCrewId: 'gruppe',
          crewId: 'staffel',
          seats: ['GF', 'MA', 'ATF', 'ATM', 'WTF', 'WTM'].map((slotId) => ({
            slotId,
            memberId: slotId === 'GF' ? 'a' : null,
            origin: 'drawn',
          })),
        },
      ],
      unassigned: ['b', 'c'],
    };
    const result = parseState(JSON.stringify(raw)).session.result;
    expect(result?.mode).toBe('vehicles');
    if (result?.mode !== 'vehicles') return;
    const hlf = result.vehicles[0];
    expect(hlf?.crewId).toBe('gruppe');
    expect(hlf?.seats.map((seat) => seat.slotId)).toEqual([
      'GF',
      'MA',
      'ME',
      'ATF',
      'ATM',
      'WTF',
      'WTM',
      'STF',
      'STM',
    ]);
    expect(hlf?.seats[0]?.memberId).toBe('a');
  });

  it('übernimmt ältere Daten ohne Verantwortliche und ohne Zugführer-Losung', () => {
    const raw = JSON.parse(serializeState(sampleState())) as {
      session: Record<string, unknown> & { config: Record<string, unknown> };
    };
    delete raw.session.config.groupLeaders;
    delete raw.session.config.platoonLeaderSeat;
    raw.session.result = {
      mode: 'groups',
      groups: [{ members: [{ memberId: 'a', origin: 'drawn' }] }],
    };
    raw.session.step = 'result';
    const { session } = parseState(JSON.stringify(raw));
    expect(session.config.groupLeaders).toBe(false);
    expect(session.config.platoonLeaderSeat).toBeNull();
    expect(session.result).toEqual({
      mode: 'groups',
      withLeaders: false,
      groups: [{ members: [{ memberId: 'a', origin: 'drawn' }], leaderId: null }],
    });
  });

  it('ersetzt einen ungültigen ZF-Platz durch einen gültigen', () => {
    const raw = JSON.parse(serializeState(sampleState())) as {
      session: Record<string, unknown> & { config: Record<string, unknown> };
    };
    raw.session.config.platoonLeaderSeat = { vehicleId: 'GWT', slotId: 'GF' };
    expect(parseState(JSON.stringify(raw)).session.config.platoonLeaderSeat).toEqual({
      vehicleId: 'HLF20',
      slotId: 'ME',
    });
  });
});
