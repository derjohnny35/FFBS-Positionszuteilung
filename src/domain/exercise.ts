import { DEFAULT_MATRIX, type EmergencyRules, type RequirementMatrix } from './positions';
import {
  getCrew,
  getVehicle,
  largestCrew,
  VEHICLES,
  withExtraSlot,
  type Crew,
  type Slot,
  type VehicleDefinition,
} from './vehicles';

export type ExerciseMode = 'vehicles' | 'groups';

/** Auswahl eines Fahrzeugs für die Übung. Die Reihenfolge der Liste ist die Priorität. */
export interface VehicleSelection {
  readonly vehicleId: string;
  readonly active: boolean;
  /** Gewünschte (größte) Besetzung. Bei Personalmangel wird bis zur Mindestbesetzung verkleinert. */
  readonly crewId: string;
}

/** Ein Platz auf einem Fahrzeug. */
export interface SeatRef {
  readonly vehicleId: string;
  readonly slotId: string;
}

/** Vom Übungsleiter vor der Losung fest gesetzte Person. */
export interface PreAssignment {
  readonly memberId: string;
  readonly vehicleId: string;
  readonly slotId: string;
}

export interface ExerciseConfig {
  readonly mode: ExerciseMode;
  readonly vehicles: readonly VehicleSelection[];
  readonly matrix: RequirementMatrix;
  readonly emergency: EmergencyRules;
  readonly preAssignments: readonly PreAssignment[];
  /** Anzahl Gruppen im Gruppen-Modus (2–4). */
  readonly groupCount: number;
  /** Gruppen-Modus: je Gruppe eine Führungskraft (GF/ZF) als Verantwortliche auslosen. */
  readonly groupLeaders: boolean;
  /**
   * Fahrzeug-Modus: Platz, auf den ein anwesender Zugführer gelost wird; `null` = aus.
   * Der Platz heißt in der Einteilung dann „ZF“.
   */
  readonly platoonLeaderSeat: SeatRef | null;
}

export const MIN_GROUPS = 2;
export const MAX_GROUPS = 4;

export interface ExerciseTemplate {
  readonly id: string;
  readonly label: string;
  /** Fahrzeugreihenfolge (Priorität). */
  readonly order: readonly string[];
}

export const TEMPLATES: readonly ExerciseTemplate[] = [
  { id: 'brand', label: 'Brandeinsatz', order: ['HLF20', 'LF10', 'GWT', 'MTW'] },
  { id: 'th', label: 'Technische Hilfe', order: ['HLF20', 'GWT', 'LF10', 'MTW'] },
];

const DEFAULT_ACTIVE = new Set(['HLF20', 'LF10']);

export function defaultExerciseConfig(): ExerciseConfig {
  return {
    mode: 'vehicles',
    vehicles: VEHICLES.map((vehicle) => ({
      vehicleId: vehicle.id,
      active: DEFAULT_ACTIVE.has(vehicle.id),
      crewId: largestCrew(vehicle).id,
    })),
    matrix: DEFAULT_MATRIX,
    emergency: { truppmannOnTf: true, nonAgtOnAgt: false },
    preAssignments: [],
    groupCount: 3,
    groupLeaders: false,
    platoonLeaderSeat: null,
  };
}

/** Ordnet die Fahrzeuge nach der Vorlage. Fahrzeuge, die die Vorlage nicht kennt, kommen ans Ende. */
export function applyTemplate(config: ExerciseConfig, templateId: string): ExerciseConfig {
  const template = TEMPLATES.find((candidate) => candidate.id === templateId);
  if (!template) throw new Error(`Unbekannte Vorlage: ${templateId}`);
  const rank = (vehicleId: string) => {
    const index = template.order.indexOf(vehicleId);
    return index === -1 ? Number.MAX_SAFE_INTEGER : index;
  };
  const vehicles = [...config.vehicles].sort((a, b) => rank(a.vehicleId) - rank(b.vehicleId));
  return { ...config, vehicles };
}

/** Id der Vorlage, deren Reihenfolge der aktuellen entspricht, sonst `null`. */
export function matchingTemplateId(config: ExerciseConfig): string | null {
  const orderOf = (selections: readonly VehicleSelection[]) =>
    selections.map((selection) => selection.vehicleId).join();
  const current = orderOf(config.vehicles);
  const template = TEMPLATES.find(
    (candidate) => orderOf(applyTemplate(config, candidate.id).vehicles) === current,
  );
  return template?.id ?? null;
}

export function moveVehicle(
  config: ExerciseConfig,
  vehicleId: string,
  offset: number,
): ExerciseConfig {
  const from = config.vehicles.findIndex((selection) => selection.vehicleId === vehicleId);
  const to = from + offset;
  if (from === -1 || to < 0 || to >= config.vehicles.length) return config;
  const vehicles = [...config.vehicles];
  const [moved] = vehicles.splice(from, 1);
  vehicles.splice(to, 0, moved as VehicleSelection);
  return { ...config, vehicles };
}

function updateVehicle(
  config: ExerciseConfig,
  vehicleId: string,
  change: Partial<Omit<VehicleSelection, 'vehicleId'>>,
): ExerciseConfig {
  return {
    ...config,
    vehicles: config.vehicles.map((selection) =>
      selection.vehicleId === vehicleId ? { ...selection, ...change } : selection,
    ),
  };
}

/** Aktiviert oder deaktiviert ein Fahrzeug. Vorab-Zuteilungen auf deaktivierte Fahrzeuge entfallen. */
export function setVehicleActive(
  config: ExerciseConfig,
  vehicleId: string,
  active: boolean,
): ExerciseConfig {
  return keepValidSeats(updateVehicle(config, vehicleId, { active }));
}

/** Setzt die gewünschte Besetzung. Vorab-Zuteilungen auf Positionen, die es darin nicht gibt, entfallen. */
export function setVehicleCrew(
  config: ExerciseConfig,
  vehicleId: string,
  crewId: string,
): ExerciseConfig {
  getCrew(getVehicle(vehicleId), crewId); // wirft bei unbekannter Besetzung
  return keepValidSeats(updateVehicle(config, vehicleId, { crewId }));
}

/** Setzt eine Person fest auf eine Position. Ersetzt frühere Zuteilungen dieser Person oder Position. */
export function addPreAssignment(config: ExerciseConfig, pre: PreAssignment): ExerciseConfig {
  const others = config.preAssignments.filter(
    (existing) =>
      existing.memberId !== pre.memberId &&
      !(existing.vehicleId === pre.vehicleId && existing.slotId === pre.slotId),
  );
  return { ...config, preAssignments: [...others, pre] };
}

export function removePreAssignment(config: ExerciseConfig, memberId: string): ExerciseConfig {
  return {
    ...config,
    preAssignments: config.preAssignments.filter((pre) => pre.memberId !== memberId),
  };
}

/** Entfernt Vorab-Zuteilungen von Personen, die nicht (mehr) anwesend sind. */
export function keepPreAssignmentsFor(
  config: ExerciseConfig,
  presentIds: ReadonlySet<string>,
): ExerciseConfig {
  const preAssignments = config.preAssignments.filter((pre) => presentIds.has(pre.memberId));
  return preAssignments.length === config.preAssignments.length
    ? config
    : { ...config, preAssignments };
}

export function setGroupCount(config: ExerciseConfig, groupCount: number): ExerciseConfig {
  if (!Number.isInteger(groupCount) || groupCount < MIN_GROUPS || groupCount > MAX_GROUPS) {
    throw new Error(`Gruppenanzahl muss zwischen ${MIN_GROUPS} und ${MAX_GROUPS} liegen.`);
  }
  return { ...config, groupCount };
}

export function activeSelections(config: ExerciseConfig): VehicleSelection[] {
  return config.vehicles.filter((selection) => selection.active);
}

/** Personalbedarf der gewählten Besetzungen (Fahrzeuge ohne Mindestbesetzung zählen nicht). */
export function requiredPersonnel(config: ExerciseConfig): number {
  return activeSelections(config).reduce((sum, selection) => {
    const vehicle = getVehicle(selection.vehicleId);
    if (vehicle.fillWithRemaining) return sum;
    return sum + exerciseCrew(config, selection.vehicleId).slots.length;
  }, 0);
}

/**
 * Fahrzeuge, die einen Maschinisten brauchen (LKW). Fahrzeuge ohne Mindestbesetzung (MTW)
 * brauchen keinen Führerschein Klasse C und zählen nicht.
 */
export function needsMachinist(vehicleId: string): boolean {
  return !getVehicle(vehicleId).fillWithRemaining;
}

export function activeMachinistVehicles(config: ExerciseConfig): number {
  return activeSelections(config).filter((selection) => needsMachinist(selection.vehicleId)).length;
}

/**
 * Darf das Fahrzeug zusätzlich ausgewählt werden? Es dürfen höchstens so viele LKW aktiv
 * sein, wie Maschinisten anwesend sind – sonst stünden Fahrzeuge ohne Fahrer da.
 */
export function canActivateVehicle(
  config: ExerciseConfig,
  vehicleId: string,
  machinists: number,
): boolean {
  const selection = config.vehicles.find((candidate) => candidate.vehicleId === vehicleId);
  if (selection?.active || !needsMachinist(vehicleId)) return true;
  return activeMachinistVehicles(config) < machinists;
}

/** Mehr LKW ausgewählt als Maschinisten anwesend (z. B. nach geänderter Anwesenheit)? */
export function exceedsMachinists(config: ExerciseConfig, machinists: number): boolean {
  return config.mode === 'vehicles' && activeMachinistVehicles(config) > machinists;
}

export function setGroupLeaders(config: ExerciseConfig, groupLeaders: boolean): ExerciseConfig {
  return { ...config, groupLeaders };
}

/** Ein wählbarer Platz für den Zugführer mit lesbarer Bezeichnung. */
export interface SeatOption extends SeatRef {
  readonly label: string;
  /** Typischer Platz des Zugführers (Melder, Truppmann im MTW): steht in der Auswahl oben. */
  readonly preferred: boolean;
}

export function sameSeat(a: SeatRef | null, b: SeatRef | null): boolean {
  return a !== null && b !== null && a.vehicleId === b.vehicleId && a.slotId === b.slotId;
}

/** Typische Plätze des Zugführers: Melder der Fahrzeuge und Truppmann im MTW. */
function isPreferredPlatoonSeat(vehicle: VehicleDefinition, slot: Slot): boolean {
  return slot.type === 'ME' || (vehicle.fillWithRemaining && slot.type === 'MF');
}

/**
 * Alle Plätze der ausgewählten Fahrzeuge (gewählte Besetzung), z. B. „HLF 20 · Melder“.
 * Gleichnamige Plätze werden durchnummeriert („GW-T · Truppführer 2“). Im MTW gibt es keine
 * Trupps: Dort stehen nur „Maschinist“ (der ZF fährt selbst) und „Truppmann“ zur Wahl.
 * Die typischen Plätze des Zugführers stehen oben, sonst gilt die Priorität der Fahrzeuge.
 */
export function seatOptions(config: ExerciseConfig): SeatOption[] {
  const options = activeSelections(config).flatMap((selection) => {
    const vehicle = getVehicle(selection.vehicleId);
    // Der Melder-Platz steht dem Zugführer auch in einer Staffel zur Verfügung.
    const crewSlots = withExtraSlot(
      vehicle,
      getCrew(vehicle, selection.crewId),
      melderSlotId(vehicle),
    ).slots;
    // Fahrzeuge ohne Mindestbesetzung: je Positionsart nur ein Platz.
    const slots = vehicle.fillWithRemaining
      ? crewSlots.filter(
          (slot, index) => crewSlots.findIndex((s) => s.type === slot.type) === index,
        )
      : crewSlots;
    return slots.map((slot): SeatOption => {
      const same = slots.filter((other) => other.label === slot.label);
      const number = same.length > 1 ? ` ${same.indexOf(slot) + 1}` : '';
      return {
        vehicleId: vehicle.id,
        slotId: slot.id,
        label: `${vehicle.name} · ${slot.label}${number}`,
        preferred: isPreferredPlatoonSeat(vehicle, slot),
      };
    });
  });
  return options.sort((a, b) => Number(b.preferred) - Number(a.preferred));
}

/** Melder-Platz des Fahrzeugs (in irgendeiner Besetzung), sonst `null`. */
function melderSlotId(vehicle: VehicleDefinition): string | null {
  return vehicle.crews.flatMap((crew) => crew.slots).find((slot) => slot.type === 'ME')?.id ?? null;
}

/**
 * Plätze eines ausgewählten Fahrzeugs in dieser Übung: die gewählte Besetzung, ggf. ergänzt um
 * den Platz des Zugführers (z. B. Melder in einer Staffel).
 */
export function exerciseCrew(config: ExerciseConfig, vehicleId: string): Crew {
  const vehicle = getVehicle(vehicleId);
  const selection = config.vehicles.find((candidate) => candidate.vehicleId === vehicleId);
  const crew = selection ? getCrew(vehicle, selection.crewId) : largestCrew(vehicle);
  const seat = config.platoonLeaderSeat;
  return withExtraSlot(vehicle, crew, seat?.vehicleId === vehicleId ? seat.slotId : null);
}

/** Ist dieser Platz als Platz des Zugführers gewählt? */
export function isPlatoonSeat(config: ExerciseConfig, vehicleId: string, slotId: string): boolean {
  return sameSeat(config.platoonLeaderSeat, { vehicleId, slotId });
}

/** Vorschlag für den ZF-Platz: Melder des ersten Fahrzeugs mit Melder, sonst der MTW. */
export function defaultPlatoonSeat(config: ExerciseConfig): SeatRef | null {
  const options = seatOptions(config);
  const melder = options.find((option) => option.slotId === 'ME');
  const choice = melder ?? options.find((option) => option.preferred) ?? options[0];
  return choice ? { vehicleId: choice.vehicleId, slotId: choice.slotId } : null;
}

export function setPlatoonLeaderEnabled(config: ExerciseConfig, enabled: boolean): ExerciseConfig {
  if (!enabled) return keepValidSeats({ ...config, platoonLeaderSeat: null });
  if (config.platoonLeaderSeat) return keepValidSeats(config);
  return { ...config, platoonLeaderSeat: defaultPlatoonSeat(config) };
}

export function setPlatoonLeaderSeat(config: ExerciseConfig, seat: SeatRef): ExerciseConfig {
  if (!seatOptions(config).some((option) => sameSeat(option, seat))) {
    throw new Error(`Unbekannter Platz: ${seat.vehicleId}/${seat.slotId}`);
  }
  return keepValidSeats({
    ...config,
    platoonLeaderSeat: { vehicleId: seat.vehicleId, slotId: seat.slotId },
  });
}

/**
 * Passt ZF-Platz und Vorab-Zuteilungen an die ausgewählten Fahrzeuge und Besetzungen an:
 * Ein weggefallener ZF-Platz wird ersetzt; Vorab-Zuteilungen auf Plätze, die es nicht (mehr)
 * gibt, entfallen – z. B. auf den Melder einer Staffel, wenn er nicht mehr ZF-Platz ist.
 */
export function keepValidSeats(config: ExerciseConfig): ExerciseConfig {
  const updated = keepValidPlatoonSeat(config);
  const fits = (pre: PreAssignment) =>
    activeSelections(updated).some((selection) => selection.vehicleId === pre.vehicleId) &&
    exerciseCrew(updated, pre.vehicleId).slots.some((slot) => slot.id === pre.slotId);
  return updated.preAssignments.every(fits)
    ? updated
    : { ...updated, preAssignments: updated.preAssignments.filter(fits) };
}

/** Fällt der ZF-Platz weg (Fahrzeug abgewählt, kleinere Besetzung), wird ein anderer vorgeschlagen. */
export function keepValidPlatoonSeat(config: ExerciseConfig): ExerciseConfig {
  const seat = config.platoonLeaderSeat;
  const options = seatOptions(config);
  if (seat === null || options.some((option) => sameSeat(option, seat))) return config;
  // Gleiche Positionsart im selben Fahrzeug bevorzugen (z. B. MTW Truppmann 3 → Truppmann).
  const typeOf = (ref: SeatRef) => {
    const selection = config.vehicles.find((candidate) => candidate.vehicleId === ref.vehicleId);
    if (!selection) return null;
    const vehicle = getVehicle(ref.vehicleId);
    return (
      vehicle.crews.flatMap((crew) => crew.slots).find((slot) => slot.id === ref.slotId)?.type ??
      null
    );
  };
  const sameType = options.find(
    (option) => option.vehicleId === seat.vehicleId && typeOf(option) === typeOf(seat),
  );
  return {
    ...config,
    platoonLeaderSeat: sameType
      ? { vehicleId: sameType.vehicleId, slotId: sameType.slotId }
      : defaultPlatoonSeat(config),
  };
}
