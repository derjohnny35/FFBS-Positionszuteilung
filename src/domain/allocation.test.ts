import { describe, expect, it } from 'vitest';
import {
  allocateVehicles,
  assignmentCrew,
  isPlatoonLeaderSeat,
  occupiedCrew,
  requiredQualifications,
  type VehicleResult,
} from './allocation';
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
import { getSlot, MTW_SEATS } from './vehicles';

/**
 * Grundkonfiguration der Tests: Standard, aber Wassertrupp ohne AGT-Pflicht, damit die
 * Szenarien unabhängig vom jeweiligen App-Standard nachvollziehbar bleiben.
 */
function baseConfig(): ExerciseConfig {
  const config = defaultExerciseConfig();
  return { ...config, matrix: setAgtRequired(config.matrix, 'waterTeam', false) };
}

function allocate(participants: Participant[], config: ExerciseConfig, seed = 1): VehicleResult {
  return allocateVehicles({ participants, config, random: createSeededRandom(seed) });
}

function vehicle(result: VehicleResult, vehicleId: string) {
  const found = result.vehicles.find((candidate) => candidate.vehicleId === vehicleId);
  if (!found) throw new Error(`Fahrzeug fehlt: ${vehicleId}`);
  return found;
}

/** Größte vollständig besetzte Besetzung (`null` = nicht einmal die Mindestbesetzung). */
function crewOf(result: VehicleResult, vehicleId: string): string | null {
  return occupiedCrew(vehicle(result, vehicleId))?.id ?? null;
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
    const crew = assignmentCrew(result, assignment);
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

  // Niemand bleibt ohne Position, der direkt auf einen freien Platz passen würde.
  for (const memberId of result.unassigned) {
    const qualifications = (byId.get(memberId) as Participant).qualifications;
    for (const assignment of result.vehicles) {
      const crew = assignmentCrew(result, assignment);
      for (const seat of assignment.seats.filter((s) => s.memberId === null)) {
        const required = requiredQualifications(config.matrix, getSlot(crew, seat.slotId));
        const allowed = relaxedRequirements(required, config.emergency) ?? required;
        expect(
          missingQualifications(qualifications, allowed),
          `${memberId} passt auf ${assignment.vehicleId}/${seat.slotId}`,
        ).not.toEqual([]);
      }
    }
  }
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
    const config = setVehicleActive(baseConfig(), 'LF10', false);
    const result = allocate(team, config);
    expectValid(result, team, config);
    expect(crewOf(result, 'HLF20')).toBe('gruppe');
    expect(occupant(result, 'HLF20', 'GF')).toBe('gf');
    expect(occupant(result, 'HLF20', 'MA')).toBe('ma');
    expect(occupant(result, 'HLF20', 'ATF')).toBe('atf1');
    expect(occupant(result, 'HLF20', 'ATM')).toBe('agt1');
    expect(result.unassigned).toEqual([]);
  });

  it('verkleinert das zweite Fahrzeug zur Staffel (Beispiel aus den Skizzen)', () => {
    const team = sketchTeam();
    const config = baseConfig();
    for (let seed = 0; seed < 20; seed++) {
      const result = allocate(team, config, seed);
      expectValid(result, team, config);
      expect(crewOf(result, 'HLF20')).toBe('gruppe');
      expect(crewOf(result, 'LF10')).toBe('staffel');
      expect(result.unassigned).toEqual([]);
    }
  });

  it('setzt den einzigen Maschinisten auf das Fahrzeug mit höherer Priorität', () => {
    const team = [
      person('ma', 'MA'),
      ...people('gf', 2, 'GF TF AGT'),
      ...people('x', 12, 'TF AGT'),
    ];
    const config = baseConfig();
    for (let seed = 0; seed < 20; seed++) {
      const result = allocate(team, config, seed);
      expectValid(result, team, config);
      expect(occupant(result, 'HLF20', 'MA')).toBe('ma');
      expect(occupant(result, 'LF10', 'MA')).toBeNull();
    }
  });

  it('besetzt bei Mangel zuerst die wichtigsten Positionen', () => {
    const team = [person('gf', 'GF'), person('ma', 'MA'), person('m')];
    const config = setVehicleActive(baseConfig(), 'LF10', false);
    const result = allocate(team, config);
    expectValid(result, team, config);
    expect(crewOf(result, 'HLF20')).toBeNull();
    // Alle Plätze der gewählten Gruppe werden angezeigt, auch die leeren.
    expect(vehicle(result, 'HLF20').seats).toHaveLength(9);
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
    const base = setVehicleCrew(setVehicleActive(baseConfig(), 'LF10', false), 'HLF20', 'staffel');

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
    let config = setVehicleCrew(setVehicleActive(baseConfig(), 'LF10', false), 'HLF20', 'staffel');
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
      ...setVehicleActive(baseConfig(), 'LF10', false),
      emergency: { truppmannOnTf: true, nonAgtOnAgt: true },
    };
    const result = allocate(team, config);
    expectValid(result, team, config);
    expect(occupant(result, 'HLF20', 'GF')).toBeNull();
    expect(occupant(result, 'HLF20', 'MA')).toBeNull();
  });

  it('übernimmt Vorab-Zuteilungen, auch ohne passende Qualifikation', () => {
    const team = sketchTeam();
    let config = addPreAssignment(baseConfig(), {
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
    const config = addPreAssignment(setVehicleActive(baseConfig(), 'LF10', false), {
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
      setVehicleCrew(setVehicleActive(baseConfig(), 'LF10', false), 'HLF20', 'staffel'),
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
    const config = baseConfig();
    const result = allocate(team, config);
    expectValid(result, team, config);
    expect(crewOf(result, 'LF10')).toBe('gruppe');
    expect(result.unassigned).toHaveLength(1);

    // Ohne erlaubte Notbesetzung bleibt es bei der Staffel, und ein TF-Platz bleibt leer.
    const strict = { ...config, emergency: { truppmannOnTf: false, nonAgtOnAgt: false } };
    const strictResult = allocate(team, strict);
    expectValid(strictResult, team, strict);
    // Für die Staffel fehlt ein TF; Melder und Schlauchtrupp-Mann der gewählten Gruppe
    // bekommen trotzdem Übrige, nur die beiden TF-Plätze bleiben leer.
    expect(crewOf(strictResult, 'LF10')).toBeNull();
    expect(occupant(strictResult, 'LF10', 'ME')).not.toBeNull();
    expect(occupant(strictResult, 'LF10', 'STM')).not.toBeNull();
    expect(vehicle(strictResult, 'LF10').seats.filter((s) => s.memberId === null)).toHaveLength(2);
    expect(strictResult.unassigned).toHaveLength(3);
  });

  it('verteilt Übrige auf freie Plätze der gewählten Besetzung, auch wenn sie unvollständig bleibt', () => {
    // 8 Personen für eine Gruppe 1/8 (9 Plätze): Staffel vollständig, dazu 2 weitere Plätze.
    const team = [
      person('gf', 'GF'),
      person('ma', 'MA'),
      person('atf', 'TF AGT'),
      person('agt', 'AGT'),
      person('tf', 'TF'),
      ...people('m', 3),
    ];
    const config = setVehicleActive(baseConfig(), 'LF10', false);
    for (let seed = 0; seed < 20; seed++) {
      const result = allocate(team, config, seed);
      expectValid(result, team, config);
      expect(crewOf(result, 'HLF20')).toBe('staffel');
      expect(vehicle(result, 'HLF20').seats).toHaveLength(9);
      expect(vehicle(result, 'HLF20').seats.filter((s) => s.memberId === null)).toHaveLength(1);
      expect(result.unassigned).toEqual([]);
    }
  });

  it('füllt die Fahrzeuge vor dem MTW auf', () => {
    const team = [
      person('gf', 'GF'),
      person('ma', 'MA'),
      person('atf', 'TF AGT'),
      person('agt', 'AGT'),
      person('tf', 'TF'),
      ...people('m', 4),
    ];
    const config = {
      ...setVehicleActive(setVehicleActive(baseConfig(), 'LF10', false), 'MTW', true),
      emergency: { truppmannOnTf: false, nonAgtOnAgt: false },
    };
    const result = allocate(team, config);
    expectValid(result, team, config);
    // Gruppe: ST-F braucht TF und bleibt leer, die anderen 8 Plätze sind besetzt;
    // erst die 9. Person kommt in den MTW.
    expect(vehicle(result, 'HLF20').seats.filter((s) => s.memberId === null)).toEqual([
      { slotId: 'STF', memberId: null, origin: 'drawn' },
    ]);
    expect(vehicle(result, 'MTW').seats.filter((s) => s.memberId !== null)).toHaveLength(1);
    expect(result.unassigned).toEqual([]);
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
    let config = setVehicleCrew(setVehicleActive(baseConfig(), 'LF10', false), 'HLF20', 'staffel');
    config = setVehicleCrew(setVehicleActive(config, 'GWT', true), 'GWT', 'minimal');
    for (let seed = 0; seed < 30; seed++) {
      const result = allocate(team, config, seed);
      expectValid(result, team, config);
      expect(crewOf(result, 'GWT')).toBe('minimal');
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
    let config = setVehicleCrew(setVehicleActive(baseConfig(), 'GWT', true), 'GWT', 'trupp');
    config = { ...config, emergency: { truppmannOnTf: true, nonAgtOnAgt: true } };
    for (let seed = 0; seed < 20; seed++) {
      const result = allocate(team, config, seed);
      expectValid(result, team, config);
      expect(result.vehicles.map((v) => occupiedCrew(v)?.id)).toEqual([
        'gruppe',
        'gruppe',
        'trupp',
      ]);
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
      setVehicleActive(baseConfig(), 'LF10', false),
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
    let config = setVehicleCrew(baseConfig(), 'HLF20', 'staffel');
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
    let config = setVehicleActive(setVehicleActive(baseConfig(), 'HLF20', false), 'LF10', false);
    config = setVehicleActive(config, 'GWT', true);
    expect(crewOf(allocate([person('tf', 'TF'), person('ma', 'MA')], config), 'GWT')).toBe(
      'minimal',
    );
    expect(
      crewOf(allocate([person('tf', 'TF'), person('ma', 'MA'), person('m')], config), 'GWT'),
    ).toBe('trupp');
    const full = [
      person('gf', 'GF'),
      person('ma', 'MA'),
      ...people('tf', 2, 'TF'),
      ...people('m', 2),
    ];
    expect(crewOf(allocate(full, config), 'GWT')).toBe('staffel');
  });

  it('ohne Atemschutz braucht der Angriffstrupp kein AGT', () => {
    const team = [
      person('gf', 'GF'),
      person('ma', 'MA'),
      ...people('tf', 1, 'TF'),
      ...people('m', 3),
    ];
    let config = setVehicleCrew(setVehicleActive(baseConfig(), 'LF10', false), 'HLF20', 'staffel');
    config = { ...config, matrix: setAgtRequired(config.matrix, 'attackTeam', false) };
    config = { ...config, emergency: { truppmannOnTf: false, nonAgtOnAgt: false } };
    const result = allocate(team, config);
    expectValid(result, team, config);
    expect(occupant(result, 'HLF20', 'ATM')).not.toBeNull();
  });

  it('lost zufällig unter gleich qualifizierten Personen', () => {
    const team = [...people('gf', 3, 'GF'), person('ma', 'MA'), ...people('m', 8, 'TF AGT')];
    const config = setVehicleActive(baseConfig(), 'LF10', false);
    const leaders = new Set<string | null>();
    for (let seed = 0; seed < 60; seed++)
      leaders.add(occupant(allocate(team, config, seed), 'HLF20', 'GF'));
    expect(leaders).toEqual(new Set(['gf1', 'gf2', 'gf3']));
  });

  it('ist mit gleichem Startwert reproduzierbar', () => {
    const config = baseConfig();
    expect(allocate(sketchTeam(), config, 42)).toEqual(allocate(sketchTeam(), config, 42));
  });

  it('hält die Grundregeln bei zufälligen Mannschaften ein', () => {
    const random = createSeededRandom(2026);
    const randomQualifications = (): string =>
      QUALIFICATIONS.filter(() => random() < 0.35).join(' ');
    for (let round = 0; round < 150; round++) {
      const size = 1 + Math.floor(random() * 25);
      const team = Array.from({ length: size }, (_, i) => person(`p${i}`, randomQualifications()));
      let config = baseConfig();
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
    const config = baseConfig();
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

  describe('Zugführer auslosen', () => {
    const hlfOnly = (seat: { vehicleId: string; slotId: string }) => ({
      ...setVehicleActive(baseConfig(), 'LF10', false),
      platoonLeaderSeat: seat,
    });
    const team = (...extra: Participant[]) => [
      person('gf', 'GF'),
      person('ma', 'MA'),
      person('atf', 'TF AGT'),
      person('agt', 'AGT'),
      ...people('tf', 2, 'TF'),
      ...people('m', 2),
      ...extra,
    ];

    it('setzt einen anwesenden ZF auf den gewählten Platz', () => {
      const participants = team(person('zf', 'ZF'));
      const config = hlfOnly({ vehicleId: 'HLF20', slotId: 'ME' });
      for (let seed = 0; seed < 10; seed++) {
        const result = allocate(participants, config, seed);
        expectValid(result, participants, config);
        expect(occupant(result, 'HLF20', 'ME')).toBe('zf');
        expect(result.platoonLeader).toEqual({
          vehicleId: 'HLF20',
          slotId: 'ME',
          status: 'assigned',
        });
        expect(vehicle(result, 'HLF20').seats.find((s) => s.slotId === 'ME')?.origin).toBe('drawn');
      }
    });

    it('lost unter mehreren ZF', () => {
      const participants = team(person('zf1', 'ZF'), person('zf2', 'ZF'));
      const config = {
        ...hlfOnly({ vehicleId: 'HLF20', slotId: 'ME' }),
        mode: 'vehicles' as const,
      };
      const chosen = new Set<string | null>();
      for (let seed = 0; seed < 40; seed++)
        chosen.add(occupant(allocate(participants, config, seed), 'HLF20', 'ME'));
      expect(chosen).toEqual(new Set(['zf1', 'zf2']));
    });

    it('besetzt den Platz normal, wenn kein ZF anwesend ist', () => {
      const participants = team(person('x'));
      const config = hlfOnly({ vehicleId: 'HLF20', slotId: 'ME' });
      const result = allocate(participants, config);
      expectValid(result, participants, config);
      expect(result.platoonLeader?.status).toBe('absent');
      expect(occupant(result, 'HLF20', 'ME')).not.toBeNull();
    });

    it('entfällt, wenn der Platz vorab vergeben ist; vorab gesetzte ZF werden nicht gelost', () => {
      const participants = team(person('zf', 'ZF'));
      const preSeat = addPreAssignment(hlfOnly({ vehicleId: 'HLF20', slotId: 'ME' }), {
        memberId: 'm1',
        vehicleId: 'HLF20',
        slotId: 'ME',
      });
      const preResult = allocate(participants, preSeat);
      expect(preResult.platoonLeader?.status).toBe('preassigned');
      // Der vorab vergebene Platz bleibt der ZF-Platz (und verlangt ZF).
      expect(isPlatoonLeaderSeat(preResult, 'HLF20', 'ME')).toBe(true);
      expect(occupant(preResult, 'HLF20', 'ME')).toBe('m1');

      const preZf = addPreAssignment(hlfOnly({ vehicleId: 'HLF20', slotId: 'ME' }), {
        memberId: 'zf',
        vehicleId: 'HLF20',
        slotId: 'STM',
      });
      const result = allocate(participants, preZf);
      expect(result.platoonLeader?.status).toBe('absent');
      expect(occupant(result, 'HLF20', 'STM')).toBe('zf');
    });

    it('funktioniert auch im MTW', () => {
      const participants = team(person('zf', 'ZF'));
      const config = {
        ...setVehicleActive(hlfOnly({ vehicleId: 'HLF20', slotId: 'ME' }), 'MTW', true),
        platoonLeaderSeat: { vehicleId: 'MTW', slotId: 'MF1' },
      };
      const result = allocate(participants, config);
      expectValid(result, participants, config);
      expect(occupant(result, 'MTW', 'MF1')).toBe('zf');
    });

    it('behält den ZF-Platz auch bei Personalmangel', () => {
      const participants = [
        person('gf', 'GF'),
        person('ma', 'MA'),
        person('m'),
        person('zf', 'ZF'),
      ];
      const config = hlfOnly({ vehicleId: 'HLF20', slotId: 'ME' });
      const result = allocate(participants, config);
      expectValid(result, participants, config);
      expect(occupant(result, 'HLF20', 'ME')).toBe('zf');
    });

    it('setzt den ZF in einer Staffel auf den zusätzlichen Melder-Platz', () => {
      const participants = team(person('zf', 'ZF'));
      const config = setVehicleCrew(
        hlfOnly({ vehicleId: 'HLF20', slotId: 'ME' }),
        'HLF20',
        'staffel',
      );
      for (let seed = 0; seed < 10; seed++) {
        const result = allocate(participants, config, seed);
        expectValid(result, participants, config);
        expect(vehicle(result, 'HLF20').crewId).toBe('staffel');
        expect(vehicle(result, 'HLF20').seats.map((seat) => seat.slotId)).toEqual([
          'GF',
          'MA',
          'ME',
          'ATF',
          'ATM',
          'WTF',
          'WTM',
        ]);
        expect(occupant(result, 'HLF20', 'ME')).toBe('zf');
        expect(crewOf(result, 'HLF20')).toBe('staffel');
        expect(result.unassigned).toHaveLength(2);
      }
    });

    it('besetzt den Melder-Platz einer Staffel ohne ZF mit übrigen Personen', () => {
      const participants = team(person('x'));
      const config = setVehicleCrew(
        hlfOnly({ vehicleId: 'HLF20', slotId: 'ME' }),
        'HLF20',
        'staffel',
      );
      const result = allocate(participants, config);
      expectValid(result, participants, config);
      expect(result.platoonLeader?.status).toBe('absent');
      expect(occupant(result, 'HLF20', 'ME')).not.toBeNull();
      expect(result.unassigned).toHaveLength(2);
    });

    it('verkleinert eine Gruppe auf Staffel plus ZF, wenn es nicht für die Gruppe reicht', () => {
      const participants = [
        person('gf', 'GF'),
        person('ma', 'MA'),
        person('atf', 'TF AGT'),
        person('agt', 'AGT'),
        person('tf', 'TF'),
        person('m'),
        person('zf', 'ZF'),
      ];
      const config = hlfOnly({ vehicleId: 'HLF20', slotId: 'ME' });
      const result = allocate(participants, config);
      expectValid(result, participants, config);
      expect(occupant(result, 'HLF20', 'ME')).toBe('zf');
      expect(crewOf(result, 'HLF20')).toBe('staffel');
      expect(result.unassigned).toEqual([]);
    });

    it('lehnt einen ungültigen Platz ab', () => {
      expect(() => allocate(team(), hlfOnly({ vehicleId: 'LF10', slotId: 'ME' }))).toThrow(
        /Zugführer/,
      );
    });
  });
});
