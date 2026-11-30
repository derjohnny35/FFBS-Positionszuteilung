import { describe, expect, it } from 'vitest';
import { allocateVehicles, requiredQualifications, type VehicleResult } from './allocation';
import {
  addPreAssignment,
  defaultExerciseConfig,
  setVehicleActive,
  setVehicleCrew,
  type ExerciseConfig,
} from './exercise';
import { indexParticipants, type Participant } from './participants';
import { missingQualifications, relaxedRequirements, setAgtRequired } from './positions';
import { QUALIFICATIONS } from './qualifications';
import { createSeededRandom } from './random';
import { people, person } from './testing';
import { getCrew, getSlot, getVehicle, MTW_SEATS } from './vehicles';

function allocate(participants: Participant[], config: ExerciseConfig, seed = 1): VehicleResult {
  return allocateVehicles({ participants, config, random: createSeededRandom(seed) });
}

function vehicle(result: VehicleResult, vehicleId: string) {
  const found = result.vehicles.find((candidate) => candidate.vehicleId === vehicleId);
  if (!found) throw new Error(`Fahrzeug fehlt: ${vehicleId}`);
  return found;
}

function occupant(result: VehicleResult, vehicleId: string, slotId: string): string | null {
  const seat = vehicle(result, vehicleId).seats.find((candidate) => candidate.slotId === slotId);
  if (!seat) throw new Error(`Platz fehlt: ${slotId}`);
  return seat.memberId;
}

/** Prüft die Grundregeln, die jede Losung einhalten muss. */
function expectValid(result: VehicleResult, participants: Participant[], config: ExerciseConfig) {
  const byId = indexParticipants(participants);
  const seen: string[] = [...result.unassigned];
  for (const assignment of result.vehicles) {
    const crew = getCrew(getVehicle(assignment.vehicleId), assignment.crewId);
    expect(assignment.seats.map((seat) => seat.slotId)).toEqual(crew.slots.map((s) => s.id));
    for (const seat of assignment.seats) {
      if (seat.memberId === null) continue;
      seen.push(seat.memberId);
      if (seat.origin !== 'drawn') continue;
      const required = requiredQualifications(config.matrix, getSlot(crew, seat.slotId));
      const participant = byId.get(seat.memberId) as Participant;
      const missing = missingQualifications(participant.qualifications, required);
      if (missing.length > 0) {
        // Nur als erlaubte Notbesetzung zulässig.
        const relaxed = relaxedRequirements(required, config.emergency);
        expect(relaxed).not.toBeNull();
        expect(missingQualifications(participant.qualifications, relaxed ?? [])).toEqual([]);
      }
    }
  }
  // Jede anwesende Person genau einmal.
  expect([...seen].sort()).toEqual(participants.map((p) => p.memberId).sort());
}

/** Beispiel aus den UI-Skizzen: 15 Anwesende. */
function sketchTeam(): Participant[] {
  return [
    person('Anna', 'GF TF AGT'),
    person('Jonas', 'MA TF AGT'),
    person('Lukas'),
    person('Mia', 'AGT'),
    person('Felix', 'ZF TF'),
    person('Lea'),
    person('Tim', 'MA AGT'),
    person('Sarah', 'TF AGT'),
    person('Ben', 'GF MA TF'),
    person('Laura', 'AGT'),
    person('Max', 'TF'),
    person('Nina', 'AGT'),
    person('Paula'),
    person('Julian', 'AGT'),
    person('Tom', 'TF'),
  ];
}

describe('allocateVehicles', () => {
  it('besetzt eine vollständige Gruppe regelkonform', () => {
    const team = [
      person('gf', 'GF'),
      person('ma', 'MA'),
      ...people('atf', 1, 'TF AGT'),
      ...people('agt', 1, 'AGT'),
      ...people('tf', 2, 'TF'),
      ...people('m', 3),
    ];
    const config = setVehicleActive(defaultExerciseConfig(), 'LF10', false);
    const result = allocate(team, config);
    expectValid(result, team, config);
    expect(vehicle(result, 'HLF20').crewId).toBe('gruppe');
    expect(occupant(result, 'HLF20', 'GF')).toBe('gf');
    expect(occupant(result, 'HLF20', 'MA')).toBe('ma');
    expect(occupant(result, 'HLF20', 'ATF')).toBe('atf1');
    expect(occupant(result, 'HLF20', 'ATM')).toBe('agt1');
    expect(result.unassigned).toEqual([]);
  });

  it('verkleinert das zweite Fahrzeug zur Staffel (Beispiel aus den Skizzen)', () => {
    const team = sketchTeam();
    const config = defaultExerciseConfig();
    for (let seed = 0; seed < 20; seed++) {
      const result = allocate(team, config, seed);
      expectValid(result, team, config);
      expect(vehicle(result, 'HLF20').crewId).toBe('gruppe');
      expect(vehicle(result, 'LF10').crewId).toBe('staffel');
      expect(result.unassigned).toEqual([]);
    }
  });

  it('setzt den einzigen Maschinisten auf das Fahrzeug mit höherer Priorität', () => {
    const team = [
      person('ma', 'MA'),
      ...people('gf', 2, 'GF TF AGT'),
      ...people('x', 12, 'TF AGT'),
    ];
    const config = defaultExerciseConfig();
    for (let seed = 0; seed < 20; seed++) {
      const result = allocate(team, config, seed);
      expectValid(result, team, config);
      expect(occupant(result, 'HLF20', 'MA')).toBe('ma');
      expect(occupant(result, 'LF10', 'MA')).toBeNull();
    }
  });

  it('besetzt bei Mangel zuerst die wichtigsten Positionen', () => {
    const team = [person('gf', 'GF'), person('ma', 'MA'), person('m')];
    const config = setVehicleActive(defaultExerciseConfig(), 'LF10', false);
    const result = allocate(team, config);
    expectValid(result, team, config);
    expect(vehicle(result, 'HLF20').crewId).toBe('staffel');
    expect(occupant(result, 'HLF20', 'GF')).toBe('gf');
    expect(occupant(result, 'HLF20', 'MA')).toBe('ma');
    // Der Wassertrupp-Führer ist wichtiger als der Wassertrupp-Mann: Notbesetzung mit „m“.
    expect(occupant(result, 'HLF20', 'WTF')).toBe('m');

    const strict = { ...config, emergency: { truppmannOnTf: false, nonAgtOnAgt: false } };
    expect(occupant(allocate(team, strict), 'HLF20', 'WTM')).toBe('m');
  });

  it('nutzt Notbesetzung für TF nur, wenn sie erlaubt ist', () => {
    const team = [
      person('gf', 'GF'),
      person('ma', 'MA'),
      ...people('agt', 2, 'AGT'),
      ...people('m', 2),
    ];
    const base = setVehicleCrew(
      setVehicleActive(defaultExerciseConfig(), 'LF10', false),
      'HLF20',
      'staffel',
    );

    const allowed = { ...base, emergency: { truppmannOnTf: true, nonAgtOnAgt: false } };
    const withEmergency = allocate(team, allowed);
    expectValid(withEmergency, team, allowed);
    expect(vehicle(withEmergency, 'HLF20').seats.every((seat) => seat.memberId !== null)).toBe(
      true,
    );
    // AT-F braucht TF + AGT: notbesetzt mit einem AGT ohne TF.
    expect(occupant(withEmergency, 'HLF20', 'ATF')).toMatch(/^agt/);

    const forbidden = { ...base, emergency: { truppmannOnTf: false, nonAgtOnAgt: false } };
    const without = allocate(team, forbidden);
    expectValid(without, team, forbidden);
    expect(occupant(without, 'HLF20', 'ATF')).toBeNull();
    expect(occupant(without, 'HLF20', 'WTF')).toBeNull();
  });

  it('bevorzugt bei Notbesetzung Personen, denen weniger fehlt', () => {
    // AT-F (TF + AGT): einem AGT fehlt nur TF, „nix“ fehlt beides. WT-F (TF): beiden fehlt TF.
    const team = [
      person('gf', 'GF'),
      person('ma', 'MA'),
      ...people('agt', 2, 'AGT'),
      person('nix'),
    ];
    let config = setVehicleCrew(
      setVehicleActive(defaultExerciseConfig(), 'LF10', false),
      'HLF20',
      'staffel',
    );
    config = { ...config, emergency: { truppmannOnTf: true, nonAgtOnAgt: true } };
    for (let seed = 0; seed < 30; seed++) {
      const result = allocate(team, config, seed);
      expectValid(result, team, config);
      expect(occupant(result, 'HLF20', 'ATF')).toMatch(/^agt/);
      expect(occupant(result, 'HLF20', 'ATM')).toMatch(/^agt/);
      expect(occupant(result, 'HLF20', 'WTF')).toBe('nix');
    }
  });

  it('besetzt GF und MA nie notweise', () => {
    const team = people('m', 10, 'TF AGT');
    const config = {
      ...setVehicleActive(defaultExerciseConfig(), 'LF10', false),
      emergency: { truppmannOnTf: true, nonAgtOnAgt: true },
    };
    const result = allocate(team, config);
    expectValid(result, team, config);
    expect(occupant(result, 'HLF20', 'GF')).toBeNull();
    expect(occupant(result, 'HLF20', 'MA')).toBeNull();
  });

  it('übernimmt Vorab-Zuteilungen, auch ohne passende Qualifikation', () => {
    const team = sketchTeam();
    let config = addPreAssignment(defaultExerciseConfig(), {
      memberId: 'Lea',
      vehicleId: 'HLF20',
      slotId: 'ATM',
    });
    config = addPreAssignment(config, { memberId: 'Tim', vehicleId: 'HLF20', slotId: 'MA' });
    for (let seed = 0; seed < 10; seed++) {
      const result = allocate(team, config, seed);
      expectValid(result, team, config);
      const seat = vehicle(result, 'HLF20').seats.find((s) => s.slotId === 'ATM');
      expect(seat).toEqual({ slotId: 'ATM', memberId: 'Lea', origin: 'fixed' });
      expect(occupant(result, 'HLF20', 'MA')).toBe('Tim');
    }
  });

  it('behält die gewählte Besetzung, wenn eine Vorab-Zuteilung nur darin existiert', () => {
    const team = [person('gf', 'GF'), person('ma', 'MA'), person('me')];
    const config = addPreAssignment(setVehicleActive(defaultExerciseConfig(), 'LF10', false), {
      memberId: 'me',
      vehicleId: 'HLF20',
      slotId: 'ME',
    });
    const result = allocate(team, config);
    expect(vehicle(result, 'HLF20').crewId).toBe('gruppe');
    expect(occupant(result, 'HLF20', 'ME')).toBe('me');
  });

  it('setzt übrige Personen in den MTW und den Rest unter „Ohne Position“', () => {
    const team = [
      person('gf', 'GF'),
      person('ma', 'MA'),
      ...people('t', 4, 'TF AGT'),
      ...people('m', 13),
    ];
    const config = setVehicleActive(
      setVehicleCrew(setVehicleActive(defaultExerciseConfig(), 'LF10', false), 'HLF20', 'staffel'),
      'MTW',
      true,
    );
    const result = allocate(team, config);
    expectValid(result, team, config);
    const mtw = vehicle(result, 'MTW');
    expect(mtw.seats.filter((seat) => seat.memberId !== null)).toHaveLength(MTW_SEATS);
    expect(result.unassigned).toHaveLength(19 - 6 - MTW_SEATS);
  });

  it('besetzt lieber mit Notbesetzung, als Personen ohne Position zu lassen', () => {
    // Für eine zweite Gruppe fehlen Truppführer. Statt Staffel + 3 Personen ohne Position
    // wird das LF 10 Gruppe mit Truppleuten auf TF-Positionen.
    const team = [...sketchTeam(), ...people('extra', 4)];
    const config = defaultExerciseConfig();
    const result = allocate(team, config);
    expectValid(result, team, config);
    expect(vehicle(result, 'LF10').crewId).toBe('gruppe');
    expect(result.unassigned).toHaveLength(1);

    // Ohne erlaubte Notbesetzung bleibt es bei der Staffel, und ein TF-Platz bleibt leer.
    const strict = { ...config, emergency: { truppmannOnTf: false, nonAgtOnAgt: false } };
    const strictResult = allocate(team, strict);
    expectValid(strictResult, team, strict);
    expect(vehicle(strictResult, 'LF10').crewId).toBe('staffel');
    expect(vehicle(strictResult, 'LF10').seats.filter((s) => s.memberId === null)).toHaveLength(1);
    expect(strictResult.unassigned).toHaveLength(5);
  });

  it('setzt einen TF-Maschinisten als Maschinist ein, statt ihn als TF zu verbrauchen', () => {
    // Fehlerbericht: Der GW-T blieb ohne Maschinist, weil der dritte Maschinist (auch TF)
    // auf einer TF-Position saß, die ein Truppmann notbesetzen konnte.
    const team = [
      person('gf', 'GF'),
      person('ma', 'MA'),
      person('ma-tf', 'MA TF'),
      person('tf', 'TF AGT'),
      person('agt', 'AGT'),
      ...people('m', 3),
    ];
    let config = setVehicleCrew(
      setVehicleActive(defaultExerciseConfig(), 'LF10', false),
      'HLF20',
      'staffel',
    );
    config = setVehicleCrew(setVehicleActive(config, 'GWT', true), 'GWT', 'minimal');
    for (let seed = 0; seed < 30; seed++) {
      const result = allocate(team, config, seed);
      expectValid(result, team, config);
      expect(vehicle(result, 'GWT').crewId).toBe('minimal');
      expect([occupant(result, 'HLF20', 'MA'), occupant(result, 'GWT', 'MA')].sort()).toEqual([
        'ma',
        'ma-tf',
      ]);
      expect(result.unassigned).toEqual([]);
    }
  });

  it('besetzt bei voller Besetzung alle Anwesenden (Fehlerbericht 21 Personen)', () => {
    // HLF 20 und LF 10 als Gruppe, GW-T 1/2: 21 Plätze für 21 Personen.
    const team = [
      person('zf', 'ZF TF AGT'),
      person('gf1', 'GF TF AGT'),
      person('gf2', 'GF TF'),
      person('ma1', 'MA AGT'),
      person('ma2', 'MA TF AGT'),
      person('ma3', 'MA TF AGT'),
      ...people('tf', 3, 'TF AGT'),
      person('tf4', 'TF'),
      ...people('agt', 6, 'AGT'),
      ...people('m', 5),
    ];
    let config = setVehicleCrew(
      setVehicleActive(defaultExerciseConfig(), 'GWT', true),
      'GWT',
      'trupp',
    );
    config = { ...config, emergency: { truppmannOnTf: true, nonAgtOnAgt: true } };
    for (let seed = 0; seed < 20; seed++) {
      const result = allocate(team, config, seed);
      expectValid(result, team, config);
      expect(result.vehicles.map((v) => v.crewId)).toEqual(['gruppe', 'gruppe', 'trupp']);
      expect(result.vehicles.every((v) => v.seats.every((s) => s.memberId !== null))).toBe(true);
      expect(occupant(result, 'GWT', 'MA')).toMatch(/^ma/);
      expect(result.unassigned).toEqual([]);
    }
  });

  it('legt nötige Notbesetzungen auf weniger wichtige Positionen', () => {
    // Nur ein TF für AT-F und WT-F: Der Angriffstrupp-Führer bekommt den echten TF.
    const team = [
      person('gf', 'GF'),
      person('ma', 'MA'),
      person('tf', 'TF AGT'),
      person('agt', 'AGT'),
      ...people('m', 2),
    ];
    const config = setVehicleCrew(
      setVehicleActive(defaultExerciseConfig(), 'LF10', false),
      'HLF20',
      'staffel',
    );
    for (let seed = 0; seed < 30; seed++) {
      const result = allocate(team, config, seed);
      expectValid(result, team, config);
      expect(occupant(result, 'HLF20', 'ATF')).toBe('tf');
      expect(occupant(result, 'HLF20', 'WTF')).toMatch(/^(m|agt)/);
    }
  });

  it('legt Notbesetzungen bevorzugt auf Fahrzeuge mit niedrigerer Priorität', () => {
    // Zwei Staffeln, aber nur 3 TF für 4 TF-Positionen (je AT-F und WT-F).
    const team = [
      ...people('gf', 2, 'GF'),
      ...people('ma', 2, 'MA'),
      ...people('tf', 3, 'TF AGT'),
      ...people('agt', 2, 'AGT'),
      ...people('m', 3),
    ];
    let config = setVehicleCrew(defaultExerciseConfig(), 'HLF20', 'staffel');
    config = setVehicleCrew(config, 'LF10', 'staffel');
    for (let seed = 0; seed < 30; seed++) {
      const result = allocate(team, config, seed);
      expectValid(result, team, config);
      for (const slotId of ['ATF', 'WTF']) expect(occupant(result, 'HLF20', slotId)).toMatch(/^tf/);
      expect(occupant(result, 'LF10', 'ATF')).toMatch(/^tf/);
      expect(occupant(result, 'LF10', 'WTF')).not.toMatch(/^tf/);
    }
  });

  it('wählt beim GW-T die größte machbare Besetzung', () => {
    let config = setVehicleActive(
      setVehicleActive(defaultExerciseConfig(), 'HLF20', false),
      'LF10',
      false,
    );
    config = setVehicleActive(config, 'GWT', true);
    expect(vehicle(allocate([person('tf', 'TF'), person('ma', 'MA')], config), 'GWT').crewId).toBe(
      'minimal',
    );
    expect(
      vehicle(allocate([person('tf', 'TF'), person('ma', 'MA'), person('m')], config), 'GWT')
        .crewId,
    ).toBe('trupp');
    const full = [
      person('gf', 'GF'),
      person('ma', 'MA'),
      ...people('tf', 2, 'TF'),
      ...people('m', 2),
    ];
    expect(vehicle(allocate(full, config), 'GWT').crewId).toBe('staffel');
  });

  it('ohne Atemschutz braucht der Angriffstrupp kein AGT', () => {
    const team = [
      person('gf', 'GF'),
      person('ma', 'MA'),
      ...people('tf', 1, 'TF'),
      ...people('m', 3),
    ];
    let config = setVehicleCrew(
      setVehicleActive(defaultExerciseConfig(), 'LF10', false),
      'HLF20',
      'staffel',
    );
    config = { ...config, matrix: setAgtRequired(config.matrix, 'attackTeam', false) };
    config = { ...config, emergency: { truppmannOnTf: false, nonAgtOnAgt: false } };
    const result = allocate(team, config);
    expectValid(result, team, config);
    expect(occupant(result, 'HLF20', 'ATM')).not.toBeNull();
  });

  it('lost zufällig unter gleich qualifizierten Personen', () => {
    const team = [...people('gf', 3, 'GF'), person('ma', 'MA'), ...people('m', 8, 'TF AGT')];
    const config = setVehicleActive(defaultExerciseConfig(), 'LF10', false);
    const leaders = new Set<string | null>();
    for (let seed = 0; seed < 60; seed++)
      leaders.add(occupant(allocate(team, config, seed), 'HLF20', 'GF'));
    expect(leaders).toEqual(new Set(['gf1', 'gf2', 'gf3']));
  });

  it('ist mit gleichem Startwert reproduzierbar', () => {
    const config = defaultExerciseConfig();
    expect(allocate(sketchTeam(), config, 42)).toEqual(allocate(sketchTeam(), config, 42));
  });

  it('hält die Grundregeln bei zufälligen Mannschaften ein', () => {
    const random = createSeededRandom(2026);
    const randomQualifications = (): string =>
      QUALIFICATIONS.filter(() => random() < 0.35).join(' ');
    for (let round = 0; round < 150; round++) {
      const size = 1 + Math.floor(random() * 25);
      const team = Array.from({ length: size }, (_, i) => person(`p${i}`, randomQualifications()));
      let config = defaultExerciseConfig();
      for (const id of ['GWT', 'MTW']) config = setVehicleActive(config, id, random() < 0.5);
      config = {
        ...config,
        emergency: { truppmannOnTf: random() < 0.5, nonAgtOnAgt: random() < 0.5 },
      };
      const result = allocate(team, config, round);
      expectValid(result, team, config);
    }
  });

  it('lehnt ungültige Eingaben ab', () => {
    const config = defaultExerciseConfig();
    expect(() => allocate([person('a'), person('a')], config)).toThrow(/doppelt/);
    expect(() =>
      allocate([], addPreAssignment(config, { memberId: 'x', vehicleId: 'HLF20', slotId: 'GF' })),
    ).toThrow(/nicht anwesende/);
    expect(() =>
      allocate(
        [person('a')],
        addPreAssignment(config, { memberId: 'a', vehicleId: 'GWT', slotId: 'GF' }),
      ),
    ).toThrow(/nicht ausgewähltes/);
  });
});
