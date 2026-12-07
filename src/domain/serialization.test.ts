import { describe, expect, it } from 'vitest';
import { allocateVehicles } from './allocation';
import {
  addPreAssignment,
  defaultExerciseConfig,
  setPlatoonLeaderEnabled,
  setVehicleActive,
  setVehicleCrew,
} from './exercise';
import { createSeededRandom } from './random';
import { parseAllocationResult, parseMember, repairExerciseConfig } from './serialization';
import { people, person } from './testing';

describe('Zugführer auf dem Melder-Platz einer Staffel', () => {
  const staffelWithZf = () =>
    setPlatoonLeaderEnabled(
      setVehicleCrew(setVehicleActive(defaultExerciseConfig(), 'LF10', false), 'HLF20', 'staffel'),
      true,
    );

  it('liest Konfiguration und Vorab-Zuteilung unverändert zurück', () => {
    const config = addPreAssignment(staffelWithZf(), {
      memberId: 'zf',
      vehicleId: 'HLF20',
      slotId: 'ME',
    });
    expect(repairExerciseConfig(JSON.parse(JSON.stringify(config)))).toEqual(config);
    // Ohne ZF-Platz gibt es den Melder in der Staffel nicht: die Zuteilung entfällt.
    const withoutSeat = { ...config, platoonLeaderSeat: null };
    expect(repairExerciseConfig(JSON.parse(JSON.stringify(withoutSeat))).preAssignments).toEqual(
      [],
    );
  });

  it('liest die Einteilung samt zusätzlichem Melder-Platz zurück', () => {
    const result = allocateVehicles({
      participants: [person('zf', 'ZF'), person('gf', 'GF'), person('ma', 'MA'), ...people('m', 4)],
      config: staffelWithZf(),
      random: createSeededRandom(1),
    });
    expect(result.vehicles[0]?.seats.map((seat) => seat.slotId)).toContain('ME');
    expect(parseAllocationResult(JSON.parse(JSON.stringify(result)))).toEqual(result);
  });
});

describe('parseMember', () => {
  it('übernimmt das Inaktiv-Merkmal', () => {
    expect(parseMember({ id: 'a', name: 'Anna', qualifications: ['GF'], inactive: true })).toEqual({
      id: 'a',
      name: 'Anna',
      qualifications: ['GF'],
      inactive: true,
    });
  });

  it('behandelt ältere Daten ohne Merkmal als aktiv', () => {
    expect(parseMember({ id: 'a', name: 'Anna', qualifications: [] }).inactive).toBe(false);
  });

  it('lehnt ungültige Werte ab', () => {
    expect(() =>
      parseMember({ id: 'a', name: 'Anna', qualifications: [], inactive: 'ja' }),
    ).toThrow();
  });
});
