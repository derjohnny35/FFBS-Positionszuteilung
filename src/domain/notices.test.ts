import { describe, expect, it } from 'vitest';
import type { VehicleResult } from './allocation';
import { vehicleNotices } from './notices';
import { indexParticipants } from './participants';
import { DEFAULT_MATRIX } from './positions';
import { person } from './testing';

const participants = indexParticipants([
  person('Anna', 'GF'),
  person('Lea'),
  person('Mia', 'AGT'),
  person('Tom'),
]);

function messages(result: VehicleResult): string[] {
  return vehicleNotices(result, participants, DEFAULT_MATRIX).map((notice) => notice.message);
}

const staffelSlots = ['GF', 'MA', 'ATF', 'ATM', 'WTF', 'WTM'];

function staffel(occupants: Record<string, string>, origin: 'drawn' | 'manual' = 'drawn') {
  return staffelSlots.map((slotId) => ({ slotId, memberId: occupants[slotId] ?? null, origin }));
}

describe('vehicleNotices', () => {
  it('meldet verkleinerte Besetzung, leere Plätze und Notbesetzung', () => {
    const result: VehicleResult = {
      mode: 'vehicles',
      vehicles: [
        {
          vehicleId: 'LF10',
          selectedCrewId: 'gruppe',
          crewId: 'staffel',
          seats: staffel({ GF: 'Anna', ATF: 'Mia', ATM: 'Lea' }),
        },
      ],
      unassigned: ['Tom'],
    };
    expect(messages(result)).toEqual([
      'LF 10 als Staffel 1/5 besetzt statt Gruppe 1/8.',
      'LF 10 fährt unterbesetzt: Maschinist, Wassertrupp-Führer, Wassertrupp-Mann nicht besetzt.',
      'Notbesetzung auf LF 10: Mia als Angriffstrupp-Führer ohne TF.',
      'Notbesetzung auf LF 10: Lea als Angriffstrupp-Mann ohne AGT.',
      '1 Person ohne Position.',
    ]);
  });

  it('formuliert händische Einteilungen ohne Qualifikation anders', () => {
    const result: VehicleResult = {
      mode: 'vehicles',
      vehicles: [
        {
          vehicleId: 'HLF20',
          selectedCrewId: 'staffel',
          crewId: 'staffel',
          seats: staffel(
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
    const seats = Array.from({ length: 9 }, (_, i) => ({
      slotId: i === 0 ? 'FA' : `MF${i}`,
      memberId: null,
      origin: 'drawn' as const,
    }));
    const notices = vehicleNotices(
      {
        mode: 'vehicles',
        vehicles: [{ vehicleId: 'MTW', selectedCrewId: 'frei', crewId: 'frei', seats }],
        unassigned: [],
      },
      participants,
      DEFAULT_MATRIX,
    );
    expect(notices).toEqual([{ level: 'info', message: 'MTW: keine Personen übrig.' }]);
  });
});
