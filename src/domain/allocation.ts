import { activeSelections, type ExerciseConfig, type VehicleSelection } from './exercise';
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
  readonly selectedCrewId: string;
  /** Tatsächlich verwendete Besetzung (bei Personalmangel kleiner). */
  readonly crewId: string;
  /** Plätze in der Reihenfolge der Besetzung. */
  readonly seats: readonly Seat[];
}

export interface VehicleResult {
  readonly mode: 'vehicles';
  /** In der Reihenfolge der Priorität. */
  readonly vehicles: readonly VehicleAssignment[];
  /** Anwesende ohne Position. */
  readonly unassigned: readonly string[];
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
    const crew = getCrew(getVehicle(selection.vehicleId), selection.crewId);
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
  readonly vehicle: VehicleDefinition;
  readonly crew: Crew;
  /** Positions-Id → Index im Matcher (nur für Positionen, die gelost werden). */
  readonly matcherIndex: Map<string, number>;
}

/**
 * Lost die Positionen auf den Fahrzeugen aus (Ablauf laut Funktionsumfang, Abschnitt 3):
 *
 * 1. Vorab-Zuteilungen werden fest gesetzt.
 * 2. Fahrzeuge werden nach Priorität durchgegangen; jedes bekommt die größte Besetzung,
 *    die mit dem verbleibenden Personal regelkonform besetzbar ist. Positionen, die bereits
 *    besetzbar waren, bleiben es (knappe Qualifikationen gehen an wichtigere Fahrzeuge).
 * 3. Reicht es nicht für die Mindestbesetzung, werden die wichtigsten Positionen besetzt –
 *    falls erlaubt auch als Notbesetzung, wenn eine Position sonst leer bliebe.
 * 4. Unter allen gültigen Besetzungen entscheidet der Zufall.
 * 5. Fahrzeuge ohne Mindestbesetzung (MTW) bekommen die übrigen Personen.
 */
export function allocateVehicles(input: VehicleAllocationInput): VehicleResult {
  validateInput(input);
  const { participants, config, random } = input;

  const fixedSeats = new Map(
    config.preAssignments.map((pre) => [seatKey(pre.vehicleId, pre.slotId), pre.memberId]),
  );
  const fixedMembers = new Set(config.preAssignments.map((pre) => pre.memberId));
  const pool = participants.filter((participant) => !fixedMembers.has(participant.memberId));

  const candidatesFor = (required: readonly Qualification[]): number[] =>
    pool.flatMap((participant, index) =>
      missingQualifications(participant.qualifications, required).length === 0 ? [index] : [],
    );

  let matcher = new SlotMatcher(pool.length);
  /** Kandidaten und volle Anforderungen je Matcher-Index. */
  const matcherSlots: { candidates: number[]; required: readonly Qualification[] }[] = [];

  const openSlots = (vehicleId: string, crew: Crew) =>
    byImportance(crew.slots.filter((slot) => !fixedSeats.has(seatKey(vehicleId, slot.id))));

  const selections = activeSelections(config);
  const planned: PlannedVehicle[] = [];

  // Schritt 2: Besetzung je Fahrzeug nach Priorität wählen.
  for (const selection of selections) {
    const vehicle = getVehicle(selection.vehicleId);
    if (vehicle.fillWithRemaining) continue;

    const fixedSlotIds = config.preAssignments
      .filter((pre) => pre.vehicleId === vehicle.id)
      .map((pre) => pre.slotId);
    const crews = crewsFrom(vehicle, selection.crewId).filter((crew) =>
      fixedSlotIds.every((slotId) => crew.slots.some((slot) => slot.id === slotId)),
    );

    let chosen: PlannedVehicle | null = null;
    for (const crew of crews) {
      const trial = matcher.clone();
      const pending: {
        slotId: string;
        candidates: number[];
        required: readonly Qualification[];
      }[] = [];
      const complete = openSlots(vehicle.id, crew).every((slot) => {
        const required = requiredQualifications(config.matrix, slot);
        const candidates = candidatesFor(required);
        if (trial.tryAdd(candidates) === -1) return false;
        pending.push({ slotId: slot.id, candidates, required });
        return true;
      });
      if (!complete) continue;

      const matcherIndex = new Map<string, number>();
      for (const entry of pending) {
        matcherIndex.set(entry.slotId, matcherSlots.length);
        matcherSlots.push({ candidates: entry.candidates, required: entry.required });
      }
      matcher = trial;
      chosen = { selection, vehicle, crew, matcherIndex };
      break;
    }

    if (!chosen) {
      // Nicht einmal die Mindestbesetzung ist regelkonform möglich: wichtigste Positionen zuerst,
      // jeweils regelkonform oder – falls erlaubt – als Notbesetzung (Schritt 3).
      const crew = crews[crews.length - 1] as Crew;
      const matcherIndex = new Map<string, number>();
      for (const slot of openSlots(vehicle.id, crew)) {
        const required = requiredQualifications(config.matrix, slot);
        const relaxed = relaxedRequirements(required, config.emergency);
        for (const requirement of relaxed ? [required, relaxed] : [required]) {
          const candidates = candidatesFor(requirement);
          const index = matcher.tryAdd(candidates);
          if (index === -1) continue;
          matcherIndex.set(slot.id, index);
          matcherSlots[index] = { candidates, required };
          break;
        }
      }
      chosen = { selection, vehicle, crew, matcherIndex };
    }
    planned.push(chosen);
  }

  // Schritt 4: zufällige Besetzung. Notbesetzungen werden so verteilt, dass insgesamt möglichst
  // wenige Qualifikationen fehlen.
  const personOfSlot = randomAssignment(
    matcherSlots.map((entry) => entry.candidates),
    pool.length,
    {
      random,
      penalty: (slotIndex, person) =>
        missingQualifications(
          (pool[person] as Participant).qualifications,
          (matcherSlots[slotIndex] as { required: readonly Qualification[] }).required,
        ).length,
    },
  );
  const used = new Set(personOfSlot);

  const seatsFor = (vehicleId: string, crew: Crew, occupant: (slot: Slot) => string | null) =>
    crew.slots.map((slot): Seat => {
      const fixed = fixedSeats.get(seatKey(vehicleId, slot.id));
      if (fixed !== undefined) return { slotId: slot.id, memberId: fixed, origin: 'fixed' };
      return { slotId: slot.id, memberId: occupant(slot), origin: 'drawn' };
    });

  const assignments = new Map<string, VehicleAssignment>();
  for (const plan of planned) {
    assignments.set(plan.vehicle.id, {
      vehicleId: plan.vehicle.id,
      selectedCrewId: plan.selection.crewId,
      crewId: plan.crew.id,
      seats: seatsFor(plan.vehicle.id, plan.crew, (slot) => {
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
      selectedCrewId: selection.crewId,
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
  };
}
