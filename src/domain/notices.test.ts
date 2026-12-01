import { describe, expect, it } from 'vitest';
import { occupiedCrew, type VehicleResult } from './allocation';
import { vehicleNotices } from './notices';
import { indexParticipants } from './participants';
import { DEFAULT_MATRIX, setAgtRequired } from './positions';

/** Matrix der Tests: Standard, aber Wassertrupp ohne AGT-Pflicht. */
const MATRIX = setAgtRequired(DEFAULT_MATRIX, 'waterTeam', false);
import { person } from './testing';

const participants = indexParticipants([
  person('Anna', 'GF'),
  person('Ben', 'MA'),
  person('Carla', 'TF AGT'),
  person('Dirk', 'AGT'),
  person('Eva', 'TF'),
  person('Lea'),
  person('Mia', 'AGT'),
  person('Tom'),
]);

function messages(result: VehicleResult): string[] {
  return vehicleNotices(result, participants, MATRIX).map((notice) => notice.message);
}

const gruppeSlots = ['GF', 'MA', 'ME', 'ATF', 'ATM', 'WTF', 'WTM', 'STF', 'STM'];
const staffelSlots = ['GF', 'MA', 'ATF', 'ATM', 'WTF', 'WTM'];

function seats(
  slots: readonly string[],
  occupants: Record<string, string>,
  origin: 'drawn' | 'manual' = 'drawn',
) {
  return slots.map((slotId) => ({ slotId, memberId: occupants[slotId] ?? null, origin }));
}

function lf(
  crewId: string,
  slots: readonly string[],
  occupants: Record<string, string>,
): VehicleResult {
  return {
    mode: 'vehicles',
    vehicles: [{ vehicleId: 'LF10', crewId, seats: seats(slots, occupants) }],
    unassigned: [],
  };
}

describe('occupiedCrew', () => {
  it('liefert die größte vollständig besetzte Besetzung', () => {
    const crewOf = (occupants: Record<string, string>) => {
      const [assignment] = lf('gruppe', gruppeSlots, occupants).vehicles;
      if (!assignment) throw new Error('Fahrzeug fehlt');
      return occupiedCrew(assignment)?.id ?? null;
    };
    const staffel = { GF: 'Anna', MA: 'Ben', ATF: 'Carla', ATM: 'Dirk', WTF: 'Eva', WTM: 'Lea' };
    expect(crewOf(staffel)).toBe('staffel');
    expect(crewOf({ ...staffel, ME: 'Tom', STF: 'Mia', STM: 'x' })).toBe('gruppe');
    expect(crewOf({ GF: 'Anna' })).toBeNull();
  });
});

describe('vehicleNotices', () => {
  it('meldet ein unterbesetztes Fahrzeug und Notbesetzungen', () => {
    const result = {
      ...lf('gruppe', gruppeSlots, { GF: 'Anna', ATF: 'Mia', ATM: 'Lea' }),
      unassigned: ['Tom'],
    };
    expect(messages(result)).toEqual([
      'LF 10 fährt unterbesetzt: Maschinist, Melder, Wassertrupp-Führer, Wassertrupp-Mann, Schlauchtrupp-Führer, Schlauchtrupp-Mann nicht besetzt.',
      'Notbesetzung auf LF 10: Mia als Angriffstrupp-Führer ohne TF.',
      'Notbesetzung auf LF 10: Lea als Angriffstrupp-Mann ohne AGT.',
      '1 Person ohne Position.',
    ]);
  });

  it('meldet eine nicht vollständige Gruppe mit den freien Plätzen', () => {
    const result = lf('gruppe', gruppeSlots, {
      GF: 'Anna',
      MA: 'Ben',
      ME: 'Tom',
      ATF: 'Carla',
      ATM: 'Dirk',
      WTF: 'Eva',
      WTM: 'Lea',
    });
    expect(messages(result)).toEqual([
      'LF 10 als Staffel 1/5 besetzt statt Gruppe 1/8: Schlauchtrupp-Führer, Schlauchtrupp-Mann nicht besetzt.',
    ]);
  });

  it('meldet nichts bei vollständiger Besetzung', () => {
    const result = lf('staffel', staffelSlots, {
      GF: 'Anna',
      MA: 'Ben',
      ATF: 'Carla',
      ATM: 'Dirk',
      WTF: 'Eva',
      WTM: 'Lea',
    });
    expect(messages(result)).toEqual([]);
  });

  it('formuliert händische Einteilungen ohne Qualifikation anders', () => {
    const result: VehicleResult = {
      mode: 'vehicles',
      vehicles: [
        {
          vehicleId: 'HLF20',
          crewId: 'staffel',
          seats: seats(
            staffelSlots,
            { GF: 'Lea', MA: 'Tom', ATF: 'Anna', ATM: 'Mia', WTF: 'x', WTM: 'y' },
            'manual',
          ),
        },
      ],
      unassigned: [],
    };
    expect(messages(result)).toContain(
      'Lea ist als Staffelführer auf HLF 20 eingeteilt, hat aber kein GF.',
    );
  });

  it('meldet einen leeren MTW nur als Hinweis', () => {
    const mtwSeats = Array.from({ length: 9 }, (_, i) => ({
      slotId: i === 0 ? 'FA' : `MF${i}`,
      memberId: null,
      origin: 'drawn' as const,
    }));
    const notices = vehicleNotices(
      {
        mode: 'vehicles',
        vehicles: [{ vehicleId: 'MTW', crewId: 'frei', seats: mtwSeats }],
        unassigned: [],
      },
      participants,
      MATRIX,
    );
    expect(notices).toEqual([{ level: 'info', message: 'MTW: keine Personen übrig.' }]);
  });
});
