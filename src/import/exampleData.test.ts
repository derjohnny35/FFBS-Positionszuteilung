import { describe, expect, it } from 'vitest';
import exampleCsv from '../../testdata/mitglieder-beispiel.csv?raw';
import { allocateVehicles, occupiedCrew } from '../domain/allocation';
import { defaultExerciseConfig, setVehicleActive } from '../domain/exercise';
import { createMember } from '../domain/members';
import { buildParticipants } from '../domain/participants';
import { QUALIFICATIONS } from '../domain/qualifications';
import { createSeededRandom } from '../domain/random';
import { parseMemberCsv } from './memberCsv';

describe('Beispiel-Mitgliederliste (testdata/mitglieder-beispiel.csv)', () => {
  const parsed = parseMemberCsv(exampleCsv);

  it('lässt sich ohne Probleme importieren', () => {
    expect(parsed.problems).toEqual([]);
    expect(parsed.members).toHaveLength(36);
  });

  it('hat eine realistische Verteilung der Qualifikationen', () => {
    const counts = QUALIFICATIONS.map(
      (q) => parsed.members.filter((m) => m.qualifications.includes(q)).length,
    );
    expect(counts).toEqual([2, 7, 8, 18, 19]);
  });

  it('reicht an einem typischen Übungsabend für HLF 20 und LF 10 als Gruppe', () => {
    const members = parsed.members.map((m, i) => createMember(m.name, m.qualifications, `m${i}`));
    // Jeder zweite ist anwesend (18 Personen).
    const present = members.filter((_, i) => i % 2 === 0).map((m) => m.id);
    const participants = buildParticipants(members, present, {});
    const config = setVehicleActive(defaultExerciseConfig(), 'MTW', true);
    const result = allocateVehicles({ participants, config, random: createSeededRandom(1) });
    expect(result.vehicles.slice(0, 2).map((v) => occupiedCrew(v)?.id)).toEqual([
      'gruppe',
      'gruppe',
    ]);
  });
});
