import {
  activeSelections,
  exerciseCrew,
  sameSeat,
  seatOptions,
  type ExerciseConfig,
  type PreAssignment,
  type SeatRef,
  type VehicleSelection,
} from './exercise';
import { randomAssignment, SlotMatcher } from './matching';
import type { Participant } from './participants';
import {
  missingQualifications,
  POSITION_TYPE_INFO,
  relaxedRequirements,
  type RequirementMatrix,
} from './positions';
import type { Qualification } from './qualifications';
import { shuffle, type Random } from './random';
import {
  crewsFrom,
  getCrew,
  getVehicle,
  withExtraSlot,
  type Crew,
  type Slot,
  type VehicleDefinition,
} from './vehicles';

/** Wie eine Person auf ihre Position gekommen ist. */
export type SeatOrigin = 'drawn' | 'fixed' | 'manual';

export interface Seat {
  readonly slotId: string;
  readonly memberId: string | null;
  readonly origin: SeatOrigin;
}

export interface VehicleAssignment {
  readonly vehicleId: string;
  /** Vom Übungsleiter gewählte Besetzung. */
  readonly crewId: string;
  /**
   * Alle Plätze der gewählten Besetzung in ihrer Reihenfolge. Bei Personalmangel bleiben
   * einzelne Plätze leer (`memberId: null`) und können händisch besetzt werden.
   */
  readonly seats: readonly Seat[];
}

/**
 * Größte Besetzung des Fahrzeugs (bis zur gewählten), deren Plätze alle besetzt sind –
 * `null`, wenn nicht einmal die Mindestbesetzung vollständig ist.
 */
export function occupiedCrew(assignment: VehicleAssignment): Crew | null {
  const vehicle = getVehicle(assignment.vehicleId);
  const occupied = new Set(
    assignment.seats.filter((seat) => seat.memberId !== null).map((seat) => seat.slotId),
  );
  return (
    crewsFrom(vehicle, assignment.crewId).find((crew) =>
      crew.slots.every((slot) => occupied.has(slot.id)),
    ) ?? null
  );
}

/**
 * Ergebnis der Zugführer-Losung: `assigned` = ein ZF wurde auf den Platz gelost;
 * `preassigned` = der Übungsleiter hat den Platz vorab vergeben (er bleibt der ZF-Platz);
 * `absent` = kein ZF anwesend, der Platz wird normal besetzt.
 */
export interface PlatoonLeaderResult extends SeatRef {
  readonly status: 'assigned' | 'absent' | 'preassigned';
}

export interface VehicleResult {
  readonly mode: 'vehicles';
  /** In der Reihenfolge der Priorität. */
  readonly vehicles: readonly VehicleAssignment[];
  /** Anwesende ohne Position. */
  readonly unassigned: readonly string[];
  /** Zugführer-Losung, `null` wenn sie für diese Übung nicht aktiviert war. */
  readonly platoonLeader: PlatoonLeaderResult | null;
}

/** Ist dieser Platz der (besetzte) Platz des Zugführers? */
export function isPlatoonLeaderSeat(
  result: VehicleResult,
  vehicleId: string,
  slotId: string,
): boolean {
  const seat = result.platoonLeader;
  return (
    seat !== null &&
    seat.status !== 'absent' &&
    seat.vehicleId === vehicleId &&
    seat.slotId === slotId
  );
}

/**
 * Plätze eines Fahrzeugs in der Einteilung: die gewählte Besetzung, ggf. ergänzt um den Platz
 * des Zugführers (z. B. Melder in einer Staffel).
 */
export function assignmentCrew(result: VehicleResult, assignment: VehicleAssignment): Crew {
  const vehicle = getVehicle(assignment.vehicleId);
  const seat = result.platoonLeader;
  return withExtraSlot(
    vehicle,
    getCrew(vehicle, assignment.crewId),
    seat?.vehicleId === assignment.vehicleId ? seat.slotId : null,
  );
}

/** Benötigte Qualifikationen eines Platzes; der Platz des Zugführers verlangt ZF. */
export function seatRequirements(
  result: VehicleResult,
  matrix: RequirementMatrix,
  vehicleId: string,
  slot: Slot,
): readonly Qualification[] {
  return isPlatoonLeaderSeat(result, vehicleId, slot.id) ? ['ZF'] : matrix[slot.type];
}

export interface VehicleAllocationInput {
  readonly participants: readonly Participant[];
  readonly config: ExerciseConfig;
  readonly random: Random;
}

export function requiredQualifications(
  matrix: RequirementMatrix,
  slot: Slot,
): readonly Qualification[] {
  return matrix[slot.type];
}

/** Größter Wert von `importance` (= unwichtigste Positionsart). */
const MAX_IMPORTANCE = Math.max(
  ...Object.values(POSITION_TYPE_INFO).map((info) => info.importance),
);

/** Sortiert Positionen nach Wichtigkeit, bei Gleichstand in der Reihenfolge der Besetzung. */
function byImportance(slots: readonly Slot[]): Slot[] {
  return [...slots].sort(
    (a, b) => POSITION_TYPE_INFO[a.type].importance - POSITION_TYPE_INFO[b.type].importance,
  );
}

function seatKey(vehicleId: string, slotId: string): string {
  return `${vehicleId}/${slotId}`;
}

function validateInput({ participants, config }: VehicleAllocationInput): void {
  const ids = new Set<string>();
  for (const participant of participants) {
    if (ids.has(participant.memberId)) {
      throw new Error(`Person doppelt in der Teilnehmerliste: ${participant.memberId}`);
    }
    ids.add(participant.memberId);
  }

  const seat = config.platoonLeaderSeat;
  if (seat !== null && !seatOptions(config).some((option) => sameSeat(option, seat))) {
    throw new Error(`Ungültiger Platz für den Zugführer: ${seat.vehicleId}/${seat.slotId}`);
  }

  const seenMembers = new Set<string>();
  const seenSeats = new Set<string>();
  for (const pre of config.preAssignments) {
    if (!ids.has(pre.memberId)) {
      throw new Error(`Vorab-Zuteilung für nicht anwesende Person: ${pre.memberId}`);
    }
    const selection = config.vehicles.find((candidate) => candidate.vehicleId === pre.vehicleId);
    if (!selection?.active) {
      throw new Error(`Vorab-Zuteilung auf nicht ausgewähltes Fahrzeug: ${pre.vehicleId}`);
    }
    const crew = exerciseCrew(config, selection.vehicleId);
    if (!crew.slots.some((slot) => slot.id === pre.slotId)) {
      throw new Error(`Vorab-Zuteilung auf unbekannte Position: ${pre.slotId}`);
    }
    const key = seatKey(pre.vehicleId, pre.slotId);
    if (seenMembers.has(pre.memberId) || seenSeats.has(key)) {
      throw new Error('Doppelte Vorab-Zuteilung');
    }
    seenMembers.add(pre.memberId);
    seenSeats.add(key);
  }
}

interface PlannedVehicle {
  readonly selection: VehicleSelection;
  readonly vehicleIndex: number;
  readonly vehicle: VehicleDefinition;
  /** Besetzung, die vollständig (bzw. bestmöglich) gefüllt wird. */
  readonly crew: Crew;
  /** Positions-Id → Index im Matcher (nur für Positionen, die gelost werden). */
  readonly matcherIndex: Map<string, number>;
}

/**
 * Lost die Positionen auf den Fahrzeugen aus (Ablauf laut Funktionsumfang, Abschnitt 3):
 *
 * 1. Vorab-Zuteilungen werden fest gesetzt.
 * 2. Fahrzeuge werden nach Priorität durchgegangen; jedes bekommt die größte Besetzung,
 *    die mit dem verbleibenden Personal vollständig besetzbar ist – falls erlaubt mit
 *    Notbesetzung (TM auf TF-, Nicht-AGT auf AGT-Positionen), statt Personen ohne Position zu
 *    lassen. Positionen, die bereits besetzbar waren, bleiben es; Personen werden dafür
 *    umverteilt (z. B. ein TF-Maschinist auf den Maschinistenplatz, sein TF-Platz notbesetzt).
 * 3. Reicht es nicht für die Mindestbesetzung, werden die wichtigsten Positionen besetzt.
 *    Bleiben danach Personen übrig, kommen sie auf die freien Plätze der gewählten
 *    Besetzung (z. B. Melder einer nicht vollständigen Gruppe), soweit sie dafür in Frage kommen.
 * 4. Die Losung minimiert die Zahl fehlender Qualifikationen (Notbesetzungen nur, wo nötig);
 *    unter allen gleichwertigen Besetzungen entscheidet der Zufall.
 * 5. Fahrzeuge ohne Mindestbesetzung (MTW) bekommen die übrigen Personen.
 */
export function allocateVehicles(input: VehicleAllocationInput): VehicleResult {
  validateInput(input);
  const { participants, config, random } = input;

  // Schritt 1: Vorab-Zuteilungen und ggf. der gelöste Zugführer stehen fest.
  const platoon = drawPlatoonLeader(input);
  const fixed: (PreAssignment & { origin: SeatOrigin })[] = [
    ...config.preAssignments.map((pre) => ({ ...pre, origin: 'fixed' as const })),
    ...(platoon.memberId === null
      ? []
      : [{ ...(platoon.result as SeatRef), memberId: platoon.memberId, origin: 'drawn' as const }]),
  ];
  const fixedSeats = new Map(fixed.map((pre) => [seatKey(pre.vehicleId, pre.slotId), pre]));
  /** Fest besetzter Platz des Zugführers je Fahrzeug – er bleibt auch in kleineren Besetzungen. */
  const platoonSlotOf = (vehicleId: string): string | null => {
    const seat = platoon.result;
    return seat && seat.vehicleId === vehicleId && fixedSeats.has(seatKey(vehicleId, seat.slotId))
      ? seat.slotId
      : null;
  };
  const fixedMembers = new Set(fixed.map((pre) => pre.memberId));
  const pool = participants.filter((participant) => !fixedMembers.has(participant.memberId));

  const candidatesFor = (required: readonly Qualification[]): number[] =>
    pool.flatMap((participant, index) =>
      missingQualifications(participant.qualifications, required).length === 0 ? [index] : [],
    );

  const selections = activeSelections(config);

  interface SlotEntry {
    /** Personen, die die Position besetzen dürfen (inklusive erlaubter Notbesetzung). */
    readonly candidates: number[];
    /** Volle Anforderungen; fehlende Qualifikationen werden bei der Losung minimiert. */
    readonly required: readonly Qualification[];
    /**
     * Rang der Position (größer = wichtiger). Wenn Notbesetzungen nötig sind, treffen sie
     * bevorzugt weniger wichtige Positionen und Fahrzeuge mit niedrigerer Priorität.
     */
    readonly rank: number;
  }
  const entryFor = (slot: Slot, vehicleIndex: number): SlotEntry => {
    const required = requiredQualifications(config.matrix, slot);
    const relaxed = relaxedRequirements(required, config.emergency);
    const rank =
      (selections.length - vehicleIndex) * (MAX_IMPORTANCE + 1) +
      (MAX_IMPORTANCE - POSITION_TYPE_INFO[slot.type].importance);
    return { candidates: candidatesFor(relaxed ?? required), required, rank };
  };

  let matcher = new SlotMatcher(pool.length);
  /** Einträge je Matcher-Index. */
  const matcherSlots: SlotEntry[] = [];

  const openSlots = (vehicleId: string, crew: Crew) =>
    byImportance(crew.slots.filter((slot) => !fixedSeats.has(seatKey(vehicleId, slot.id))));

  const planned: PlannedVehicle[] = [];

  // Schritt 2: Besetzung je Fahrzeug nach Priorität wählen.
  for (const [vehicleIndex, selection] of selections.entries()) {
    const vehicle = getVehicle(selection.vehicleId);
    if (vehicle.fillWithRemaining) continue;

    const fixedSlotIds = fixed
      .filter((pre) => pre.vehicleId === vehicle.id)
      .map((pre) => pre.slotId);
    const crews = crewsFrom(vehicle, selection.crewId)
      .map((crew) => withExtraSlot(vehicle, crew, platoonSlotOf(vehicle.id)))
      .filter((crew) =>
        fixedSlotIds.every((slotId) => crew.slots.some((slot) => slot.id === slotId)),
      );

    let chosen: PlannedVehicle | null = null;
    for (const crew of crews) {
      const trial = matcher.clone();
      const pending: { slotId: string; entry: SlotEntry }[] = [];
      const complete = openSlots(vehicle.id, crew).every((slot) => {
        const entry = entryFor(slot, vehicleIndex);
        if (trial.tryAdd(entry.candidates) === -1) return false;
        pending.push({ slotId: slot.id, entry });
        return true;
      });
      if (!complete) continue;

      const matcherIndex = new Map<string, number>();
      for (const { slotId, entry } of pending) {
        matcherIndex.set(slotId, matcherSlots.length);
        matcherSlots.push(entry);
      }
      matcher = trial;
      chosen = { selection, vehicleIndex, vehicle, crew, matcherIndex };
      break;
    }

    if (!chosen) {
      // Nicht einmal die Mindestbesetzung ist vollständig möglich: wichtigste Positionen zuerst.
      const crew = crews[crews.length - 1] as Crew;
      const matcherIndex = new Map<string, number>();
      for (const slot of openSlots(vehicle.id, crew)) {
        const entry = entryFor(slot, vehicleIndex);
        const index = matcher.tryAdd(entry.candidates);
        if (index === -1) continue;
        matcherIndex.set(slot.id, index);
        matcherSlots[index] = entry;
      }
      chosen = { selection, vehicleIndex, vehicle, crew, matcherIndex };
    }
    planned.push(chosen);
  }

  // Schritt 3 (Rest): Übrige Personen auf freie Plätze der gewählten Besetzung, nach
  // Priorität und Wichtigkeit – auch wenn die nächstgrößere Besetzung nicht vollständig wird.
  for (const plan of planned) {
    const selectedCrew = exerciseCrew(config, plan.vehicle.id);
    const extraSlots = openSlots(plan.vehicle.id, selectedCrew).filter(
      (slot) => !plan.crew.slots.some((plannedSlot) => plannedSlot.id === slot.id),
    );
    for (const slot of extraSlots) {
      const entry = entryFor(slot, plan.vehicleIndex);
      const index = matcher.tryAdd(entry.candidates);
      if (index === -1) continue;
      plan.matcherIndex.set(slot.id, index);
      matcherSlots[index] = entry;
    }
  }

  // Schritt 4: zufällige Besetzung. Vorrangig fehlen insgesamt möglichst wenige
  // Qualifikationen; nötige Notbesetzungen treffen dann die Positionen mit kleinem Rang.
  // Eine Notbesetzung lockert höchstens TF und AGT, also fehlen je Position höchstens 2.
  const maxRank = selections.length * (MAX_IMPORTANCE + 1) + MAX_IMPORTANCE;
  const missingWeight = 2 * matcherSlots.length * maxRank + 1;
  const personOfSlot = randomAssignment(
    matcherSlots.map((entry) => entry.candidates),
    pool.length,
    {
      random,
      penalty: (slotIndex, person) => {
        const entry = matcherSlots[slotIndex] as SlotEntry;
        const missing = missingQualifications(
          (pool[person] as Participant).qualifications,
          entry.required,
        ).length;
        return missing * (missingWeight + entry.rank);
      },
    },
  );
  const used = new Set(personOfSlot);

  const seatsFor = (vehicleId: string, crew: Crew, occupant: (slot: Slot) => string | null) =>
    crew.slots.map((slot): Seat => {
      const preset = fixedSeats.get(seatKey(vehicleId, slot.id));
      if (preset !== undefined) {
        return { slotId: slot.id, memberId: preset.memberId, origin: preset.origin };
      }
      return { slotId: slot.id, memberId: occupant(slot), origin: 'drawn' };
    });

  const assignments = new Map<string, VehicleAssignment>();
  for (const plan of planned) {
    const selectedCrew = exerciseCrew(config, plan.vehicle.id);
    assignments.set(plan.vehicle.id, {
      vehicleId: plan.vehicle.id,
      crewId: selectedCrew.id,
      seats: seatsFor(plan.vehicle.id, selectedCrew, (slot) => {
        const index = plan.matcherIndex.get(slot.id);
        if (index === undefined) return null;
        return (pool[personOfSlot[index] as number] as Participant).memberId;
      }),
    });
  }

  // Schritt 5: Fahrzeuge ohne Mindestbesetzung mit den übrigen Personen auffüllen.
  const leftovers = shuffle(
    pool.map((_, index) => index).filter((index) => !used.has(index)),
    random,
  );
  for (const selection of selections) {
    const vehicle = getVehicle(selection.vehicleId);
    if (!vehicle.fillWithRemaining) continue;
    const crew = getCrew(vehicle, selection.crewId);
    assignments.set(vehicle.id, {
      vehicleId: vehicle.id,
      crewId: crew.id,
      seats: seatsFor(vehicle.id, crew, (slot) => {
        const required = requiredQualifications(config.matrix, slot);
        const position = leftovers.findIndex(
          (index) =>
            missingQualifications((pool[index] as Participant).qualifications, required).length ===
            0,
        );
        if (position === -1) return null;
        const [index] = leftovers.splice(position, 1);
        return (pool[index as number] as Participant).memberId;
      }),
    });
  }

  const remaining = new Set(leftovers.map((index) => (pool[index] as Participant).memberId));
  return {
    mode: 'vehicles',
    vehicles: selections.map(
      (selection) => assignments.get(selection.vehicleId) as VehicleAssignment,
    ),
    unassigned: participants
      .map((participant) => participant.memberId)
      .filter((memberId) => remaining.has(memberId)),
    platoonLeader: platoon.result,
  };
}

/**
 * Lost einen anwesenden Zugführer für den gewählten Platz aus. Personen mit Vorab-Zuteilung
 * kommen nicht in Frage; ist der Platz selbst vorab vergeben, entfällt die Losung.
 */
function drawPlatoonLeader({ participants, config, random }: VehicleAllocationInput): {
  readonly result: PlatoonLeaderResult | null;
  readonly memberId: string | null;
} {
  const seat = config.platoonLeaderSeat;
  if (seat === null) return { result: null, memberId: null };
  if (config.preAssignments.some((pre) => sameSeat(pre, seat))) {
    return { result: { ...seat, status: 'preassigned' }, memberId: null };
  }
  const preAssigned = new Set(config.preAssignments.map((pre) => pre.memberId));
  const candidates = participants.filter(
    (participant) => participant.qualifications.has('ZF') && !preAssigned.has(participant.memberId),
  );
  const chosen = shuffle(candidates, random)[0];
  if (!chosen) return { result: { ...seat, status: 'absent' }, memberId: null };
  return { result: { ...seat, status: 'assigned' }, memberId: chosen.memberId };
}
