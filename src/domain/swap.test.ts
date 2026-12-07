import { describe, expect, it } from 'vitest';
import type { VehicleResult } from './allocation';
import { indexParticipants } from './participants';
import { DEFAULT_MATRIX, setAgtRequired } from './positions';

/** Matrix der Tests: Standard, aber Wassertrupp ohne AGT-Pflicht. */
const MATRIX = setAgtRequired(DEFAULT_MATRIX, 'waterTeam', false);
import { moveToUnassigned, occupantOf, swapConflicts, swapPositions } from './swap';
import { person } from './testing';

const result: VehicleResult = {
  mode: 'vehicles',
  vehicles: [
    {
      vehicleId: 'HLF20',
      crewId: 'staffel',
      seats: [
        { slotId: 'GF', memberId: 'Anna', origin: 'drawn' },
        { slotId: 'MA', memberId: 'Tim', origin: 'fixed' },
        { slotId: 'ATF', memberId: 'Sarah', origin: 'drawn' },
        { slotId: 'ATM', memberId: 'Mia', origin: 'drawn' },
        { slotId: 'WTF', memberId: null, origin: 'drawn' },
        { slotId: 'WTM', memberId: 'Lea', origin: 'drawn' },
      ],
    },
  ],
  unassigned: ['Tom'],
  platoonLeader: null,
};

const participants = indexParticipants([
  person('Anna', 'GF TF AGT'),
  person('Tim', 'MA'),
  person('Sarah', 'TF AGT'),
  person('Mia', 'AGT'),
  person('Lea'),
  person('Tom', 'TF'),
]);

const seat = (slotId: string) => ({ kind: 'seat' as const, vehicleId: 'HLF20', slotId });
const free = (memberId: string) => ({ kind: 'unassigned' as const, memberId });

describe('swapPositions', () => {
  it('tauscht zwei Plätze und markiert beide als händisch', () => {
    const swapped = swapPositions(result, seat('ATM'), seat('WTM'));
    expect(occupantOf(swapped, seat('ATM'))).toBe('Lea');
    expect(occupantOf(swapped, seat('WTM'))).toBe('Mia');
    const seats = swapped.vehicles[0]?.seats ?? [];
    expect(seats.find((s) => s.slotId === 'ATM')?.origin).toBe('manual');
    expect(seats.find((s) => s.slotId === 'GF')?.origin).toBe('drawn');
  });

  it('setzt eine Person ohne Position auf einen leeren Platz', () => {
    const swapped = swapPositions(result, free('Tom'), seat('WTF'));
    expect(occupantOf(swapped, seat('WTF'))).toBe('Tom');
    expect(swapped.unassigned).toEqual([]);
  });

  it('tauscht eine Person ohne Position mit einer eingeteilten', () => {
    const swapped = swapPositions(result, seat('GF'), free('Tom'));
    expect(occupantOf(swapped, seat('GF'))).toBe('Tom');
    expect(swapped.unassigned).toEqual(['Anna']);
  });

  it('verschiebt auf einen leeren Platz', () => {
    const swapped = swapPositions(result, seat('WTM'), seat('WTF'));
    expect(occupantOf(swapped, seat('WTF'))).toBe('Lea');
    expect(occupantOf(swapped, seat('WTM'))).toBeNull();
  });

  it('lässt das Ergebnis bei gleichem Ziel unverändert', () => {
    expect(swapPositions(result, seat('GF'), seat('GF'))).toBe(result);
  });

  it('wirft bei unbekannten Plätzen', () => {
    expect(() => swapPositions(result, seat('XX'), seat('GF'))).toThrow();
    expect(() => swapPositions(result, free('Nobody'), seat('GF'))).toThrow();
  });
});

describe('moveToUnassigned', () => {
  it('nimmt eine Person vom Platz', () => {
    const moved = moveToUnassigned(result, seat('ATM'));
    expect(occupantOf(moved, seat('ATM'))).toBeNull();
    expect(moved.unassigned).toEqual(['Tom', 'Mia']);
  });

  it('ignoriert leere Plätze', () => {
    expect(moveToUnassigned(result, seat('WTF'))).toBe(result);
  });
});

describe('swapConflicts', () => {
  it('meldet fehlende Qualifikationen nach dem Tausch', () => {
    expect(swapConflicts(result, seat('ATM'), seat('WTM'), participants, MATRIX)).toEqual([
      { memberId: 'Lea', name: 'Lea', vehicleId: 'HLF20', slotId: 'ATM', missing: ['AGT'] },
    ]);
  });

  it('meldet nichts bei passendem Tausch', () => {
    expect(swapConflicts(result, seat('ATF'), seat('WTF'), participants, MATRIX)).toEqual([]);
    expect(swapConflicts(result, free('Tom'), seat('WTF'), participants, MATRIX)).toEqual([]);
  });

  it('prüft beide Richtungen', () => {
    const conflicts = swapConflicts(result, seat('GF'), seat('MA'), participants, MATRIX);
    expect(conflicts.map((c) => [c.memberId, c.slotId])).toEqual([
      ['Anna', 'MA'],
      ['Tim', 'GF'],
    ]);
  });
});
