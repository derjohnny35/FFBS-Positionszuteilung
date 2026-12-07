import { describe, expect, it } from 'vitest';
import {
  activeMachinistVehicles,
  activeSelections,
  canActivateVehicle,
  exceedsMachinists,
  addPreAssignment,
  applyTemplate,
  defaultExerciseConfig,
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

  it('bietet alle Plätze der ausgewählten Fahrzeuge an, gleichnamige nummeriert', () => {
    const config = setVehicleActive(defaultExerciseConfig(), 'MTW', true);
    const labels = seatOptions(config).map((option) => option.label);
    expect(labels).toContain('HLF 20 · Melder');
    expect(labels).toContain('LF 10 · Melder');
    expect(labels).toContain('MTW · Maschinist');
    expect(labels).toContain('MTW · Truppmann 1');
    expect(labels).toContain('MTW · Truppmann 8');
    expect(labels.some((label) => label.startsWith('GW-T'))).toBe(false);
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
    config = setVehicleCrew(config, 'HLF20', 'staffel'); // Staffel hat keinen Melder
    expect(config.platoonLeaderSeat).toEqual({ vehicleId: 'LF10', slotId: 'ME' });
    config = setVehicleActive(config, 'LF10', false);
    expect(config.platoonLeaderSeat).toEqual({ vehicleId: 'HLF20', slotId: 'GF' });
    config = setVehicleActive(config, 'HLF20', false);
    expect(config.platoonLeaderSeat).toBeNull();
  });
});
