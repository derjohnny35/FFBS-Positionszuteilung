import { describe, expect, it } from 'vitest';
import {
  activeMachinistVehicles,
  activeSelections,
  canActivateVehicle,
  exceedsMachinists,
  addPreAssignment,
  applyTemplate,
  defaultExerciseConfig,
  exerciseCrew,
  keepValidPlatoonSeat,
  keepPreAssignmentsFor,
  matchingTemplateId,
  moveVehicle,
  removePreAssignment,
  requiredPersonnel,
  seatOptions,
  setGroupCount,
  setVehicleActive,
  setPlatoonLeaderEnabled,
  setPlatoonLeaderSeat,
  setVehicleCrew,
} from './exercise';
import { isAgtRequired } from './positions';

const order = (config: ReturnType<typeof defaultExerciseConfig>) =>
  config.vehicles.map((selection) => selection.vehicleId);

describe('Übungskonfiguration', () => {
  it('Standard: HLF 20 und LF 10 aktiv, jeweils als Gruppe', () => {
    const config = defaultExerciseConfig();
    expect(activeSelections(config).map((s) => [s.vehicleId, s.crewId])).toEqual([
      ['HLF20', 'gruppe'],
      ['LF10', 'gruppe'],
    ]);
    expect(requiredPersonnel(config)).toBe(18);
    expect(matchingTemplateId(config)).toBe('brand');
  });

  it('Standard: Angriffs- und Wassertrupp brauchen AGT', () => {
    const { matrix } = defaultExerciseConfig();
    expect(isAgtRequired(matrix, 'attackTeam')).toBe(true);
    expect(isAgtRequired(matrix, 'waterTeam')).toBe(true);
  });

  it('Vorlage „Technische Hilfe“ zieht den GW-T vor das LF 10', () => {
    const config = applyTemplate(defaultExerciseConfig(), 'th');
    expect(order(config)).toEqual(['HLF20', 'GWT', 'LF10', 'MTW']);
    expect(matchingTemplateId(config)).toBe('th');
  });

  it('verschiebt Fahrzeuge in der Priorität und ignoriert ungültige Verschiebungen', () => {
    const config = moveVehicle(defaultExerciseConfig(), 'LF10', -1);
    expect(order(config)).toEqual(['LF10', 'HLF20', 'GWT', 'MTW']);
    expect(matchingTemplateId(config)).toBeNull();
    expect(moveVehicle(config, 'LF10', -1)).toBe(config);
  });

  it('MTW zählt nicht zum Personalbedarf', () => {
    const config = setVehicleActive(defaultExerciseConfig(), 'MTW', true);
    expect(requiredPersonnel(config)).toBe(18);
  });

  it('deaktivieren entfernt Vorab-Zuteilungen auf das Fahrzeug', () => {
    let config = addPreAssignment(defaultExerciseConfig(), {
      memberId: 'a',
      vehicleId: 'LF10',
      slotId: 'MA',
    });
    config = setVehicleActive(config, 'LF10', false);
    expect(config.preAssignments).toEqual([]);
  });

  it('kleinere Besetzung entfernt Vorab-Zuteilungen auf weggefallene Positionen', () => {
    let config = addPreAssignment(defaultExerciseConfig(), {
      memberId: 'a',
      vehicleId: 'HLF20',
      slotId: 'ME',
    });
    config = addPreAssignment(config, { memberId: 'b', vehicleId: 'HLF20', slotId: 'MA' });
    config = setVehicleCrew(config, 'HLF20', 'staffel');
    expect(config.preAssignments.map((pre) => pre.memberId)).toEqual(['b']);
  });

  it('eine neue Vorab-Zuteilung ersetzt frühere derselben Person oder Position', () => {
    let config = addPreAssignment(defaultExerciseConfig(), {
      memberId: 'a',
      vehicleId: 'HLF20',
      slotId: 'MA',
    });
    config = addPreAssignment(config, { memberId: 'a', vehicleId: 'HLF20', slotId: 'GF' });
    config = addPreAssignment(config, { memberId: 'b', vehicleId: 'HLF20', slotId: 'GF' });
    expect(config.preAssignments).toEqual([{ memberId: 'b', vehicleId: 'HLF20', slotId: 'GF' }]);
    expect(removePreAssignment(config, 'b').preAssignments).toEqual([]);
  });

  it('entfernt Vorab-Zuteilungen abwesender Personen', () => {
    const config = addPreAssignment(defaultExerciseConfig(), {
      memberId: 'a',
      vehicleId: 'HLF20',
      slotId: 'MA',
    });
    expect(keepPreAssignmentsFor(config, new Set(['a']))).toBe(config);
    expect(keepPreAssignmentsFor(config, new Set()).preAssignments).toEqual([]);
  });

  it('prüft die Gruppenanzahl', () => {
    expect(setGroupCount(defaultExerciseConfig(), 4).groupCount).toBe(4);
    expect(() => setGroupCount(defaultExerciseConfig(), 1)).toThrow();
    expect(() => setGroupCount(defaultExerciseConfig(), 5)).toThrow();
    expect(() => setGroupCount(defaultExerciseConfig(), 2.5)).toThrow();
  });
});

describe('Begrenzung auf die Zahl der Maschinisten', () => {
  it('erlaubt höchstens so viele LKW wie Maschinisten', () => {
    const config = defaultExerciseConfig(); // HLF 20 und LF 10 aktiv
    expect(activeMachinistVehicles(config)).toBe(2);
    expect(canActivateVehicle(config, 'GWT', 2)).toBe(false);
    expect(canActivateVehicle(config, 'GWT', 3)).toBe(true);
    // Bereits aktive Fahrzeuge bleiben bedienbar (zum Abwählen).
    expect(canActivateVehicle(config, 'LF10', 0)).toBe(true);
  });

  it('der MTW zählt nicht und ist immer wählbar', () => {
    const config = setVehicleActive(defaultExerciseConfig(), 'MTW', true);
    expect(activeMachinistVehicles(config)).toBe(2);
    expect(canActivateVehicle(defaultExerciseConfig(), 'MTW', 0)).toBe(true);
  });

  it('erkennt zu viele ausgewählte LKW, nur im Fahrzeug-Modus', () => {
    const config = defaultExerciseConfig();
    expect(exceedsMachinists(config, 1)).toBe(true);
    expect(exceedsMachinists(config, 2)).toBe(false);
    expect(exceedsMachinists({ ...config, mode: 'groups' }, 0)).toBe(false);
  });
});

describe('Zugführer-Platz', () => {
  it('ist standardmäßig aus', () => {
    expect(defaultExerciseConfig().platoonLeaderSeat).toBeNull();
    expect(defaultExerciseConfig().groupLeaders).toBe(false);
  });

  it('bietet alle Plätze der ausgewählten Fahrzeuge an, im MTW nur Maschinist und Truppmann', () => {
    let config = setVehicleActive(defaultExerciseConfig(), 'MTW', true);
    config = setVehicleActive(config, 'GWT', true);
    const options = seatOptions(config);
    const labels = options.map((option) => option.label);
    expect(labels).toContain('HLF 20 · Gruppenführer');
    expect(labels).toContain('GW-T · Truppführer 2');
    expect(labels.filter((label) => label.startsWith('MTW'))).toEqual([
      'MTW · Truppmann',
      'MTW · Maschinist',
    ]);
    // Typische Plätze des Zugführers stehen oben und sind markiert.
    expect(options.filter((option) => option.preferred).map((option) => option.label)).toEqual([
      'HLF 20 · Melder',
      'LF 10 · Melder',
      'MTW · Truppmann',
    ]);
    expect(labels.slice(0, 4)).toEqual([
      'HLF 20 · Melder',
      'LF 10 · Melder',
      'MTW · Truppmann',
      'HLF 20 · Gruppenführer',
    ]);
  });

  it('macht aus einem früher gespeicherten MTW-Platz den Truppmann bzw. Maschinisten', () => {
    const config = setVehicleActive(defaultExerciseConfig(), 'MTW', true);
    expect(
      keepValidPlatoonSeat({ ...config, platoonLeaderSeat: { vehicleId: 'MTW', slotId: 'MF3' } })
        .platoonLeaderSeat,
    ).toEqual({ vehicleId: 'MTW', slotId: 'MF1' });
    expect(
      keepValidPlatoonSeat({ ...config, platoonLeaderSeat: { vehicleId: 'MTW', slotId: 'FA' } })
        .platoonLeaderSeat,
    ).toEqual({ vehicleId: 'MTW', slotId: 'FA' });
  });

  it('schlägt ohne Melder den Truppmann im MTW vor', () => {
    let config = setVehicleActive(defaultExerciseConfig(), 'LF10', false);
    config = setVehicleActive(setVehicleActive(config, 'HLF20', false), 'GWT', true);
    config = setVehicleActive(config, 'MTW', true);
    expect(setPlatoonLeaderEnabled(config, true).platoonLeaderSeat).toEqual({
      vehicleId: 'MTW',
      slotId: 'MF1',
    });
  });

  it('schlägt beim Einschalten den Melder des ersten Fahrzeugs vor', () => {
    const config = setPlatoonLeaderEnabled(defaultExerciseConfig(), true);
    expect(config.platoonLeaderSeat).toEqual({ vehicleId: 'HLF20', slotId: 'ME' });
    expect(setPlatoonLeaderEnabled(config, false).platoonLeaderSeat).toBeNull();
  });

  it('lässt einen beliebigen gültigen Platz wählen', () => {
    const config = setPlatoonLeaderSeat(setPlatoonLeaderEnabled(defaultExerciseConfig(), true), {
      vehicleId: 'LF10',
      slotId: 'ME',
    });
    expect(config.platoonLeaderSeat).toEqual({ vehicleId: 'LF10', slotId: 'ME' });
    expect(() => setPlatoonLeaderSeat(config, { vehicleId: 'GWT', slotId: 'GF' })).toThrow();
  });

  it('wählt einen neuen Platz, wenn der bisherige wegfällt', () => {
    let config = setPlatoonLeaderEnabled(defaultExerciseConfig(), true); // HLF 20 · Melder
    config = setPlatoonLeaderSeat(config, { vehicleId: 'HLF20', slotId: 'STM' });
    config = setVehicleCrew(config, 'HLF20', 'staffel'); // Staffel hat keinen Schlauchtrupp
    expect(config.platoonLeaderSeat).toEqual({ vehicleId: 'HLF20', slotId: 'ME' });
    config = setVehicleActive(config, 'HLF20', false);
    expect(config.platoonLeaderSeat).toEqual({ vehicleId: 'LF10', slotId: 'ME' });
    config = setVehicleActive(config, 'LF10', false);
    expect(config.platoonLeaderSeat).toBeNull();
  });

  it('bietet den Melder-Platz auch bei einer Staffel an', () => {
    let config = setVehicleCrew(defaultExerciseConfig(), 'HLF20', 'staffel');
    const melder = seatOptions(config).find((option) => option.label === 'HLF 20 · Melder');
    expect(melder).toMatchObject({ vehicleId: 'HLF20', slotId: 'ME', preferred: true });
    expect(exerciseCrew(config, 'HLF20').slots.map((slot) => slot.id)).not.toContain('ME');
    expect(requiredPersonnel(config)).toBe(6 + 9);

    // Als ZF-Platz gehört der Melder zur Staffel dazu (an seiner üblichen Stelle).
    config = setPlatoonLeaderEnabled(config, true);
    expect(config.platoonLeaderSeat).toEqual({ vehicleId: 'HLF20', slotId: 'ME' });
    expect(exerciseCrew(config, 'HLF20').slots.map((slot) => slot.id)).toEqual([
      'GF',
      'MA',
      'ME',
      'ATF',
      'ATM',
      'WTF',
      'WTM',
    ]);
    expect(requiredPersonnel(config)).toBe(7 + 9);
  });

  it('behält den ZF-Platz Melder beim Wechsel auf die Staffel, samt Vorab-Zuteilung', () => {
    let config = setPlatoonLeaderEnabled(defaultExerciseConfig(), true); // HLF 20 · Melder
    config = addPreAssignment(config, { memberId: 'zf', vehicleId: 'HLF20', slotId: 'ME' });
    config = setVehicleCrew(config, 'HLF20', 'staffel');
    expect(config.platoonLeaderSeat).toEqual({ vehicleId: 'HLF20', slotId: 'ME' });
    expect(config.preAssignments).toHaveLength(1);
    // Ohne ZF-Losung gibt es in der Staffel keinen Melder mehr.
    config = setPlatoonLeaderEnabled(config, false);
    expect(config.preAssignments).toEqual([]);
  });
});
