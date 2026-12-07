import { seatRequirements, type VehicleResult } from './allocation';
import type { Participant } from './participants';
import { missingQualifications, type RequirementMatrix } from './positions';
import type { Qualification } from './qualifications';
import { getCrew, getSlot, getVehicle } from './vehicles';

/** Verweis auf einen Platz in der Einteilung oder eine Person ohne Position. */
export type PositionRef =
  | { readonly kind: 'seat'; readonly vehicleId: string; readonly slotId: string }
  | { readonly kind: 'unassigned'; readonly memberId: string };

export function sameRef(a: PositionRef, b: PositionRef): boolean {
  if (a.kind === 'seat' && b.kind === 'seat') {
    return a.vehicleId === b.vehicleId && a.slotId === b.slotId;
  }
  if (a.kind === 'unassigned' && b.kind === 'unassigned') return a.memberId === b.memberId;
  return false;
}

/** Person an dieser Stelle oder `null` bei einem leeren Platz. */
export function occupantOf(result: VehicleResult, ref: PositionRef): string | null {
  if (ref.kind === 'unassigned') {
    if (!result.unassigned.includes(ref.memberId)) {
      throw new Error(`Person ist nicht ohne Position: ${ref.memberId}`);
    }
    return ref.memberId;
  }
  const seat = result.vehicles
    .find((vehicle) => vehicle.vehicleId === ref.vehicleId)
    ?.seats.find((candidate) => candidate.slotId === ref.slotId);
  if (!seat) throw new Error(`Unbekannter Platz: ${ref.vehicleId}/${ref.slotId}`);
  return seat.memberId;
}

/**
 * Tauscht die Personen an zwei Stellen. Plätze, deren Besetzung sich ändert, werden als
 * „händisch“ markiert. Eine Person ohne Position kann so auf einen Platz (auch einen leeren)
 * gesetzt werden.
 */
export function swapPositions(
  result: VehicleResult,
  a: PositionRef,
  b: PositionRef,
): VehicleResult {
  if (sameRef(a, b)) return result;
  const occupantA = occupantOf(result, a);
  const occupantB = occupantOf(result, b);
  if (a.kind === 'unassigned' && b.kind === 'unassigned') return result;

  const newOccupant = (ref: PositionRef): string | null =>
    sameRef(ref, a) ? occupantB : occupantA;

  const vehicles = result.vehicles.map((vehicle) => ({
    ...vehicle,
    seats: vehicle.seats.map((seat) => {
      const ref: PositionRef = { kind: 'seat', vehicleId: vehicle.vehicleId, slotId: seat.slotId };
      if (!sameRef(ref, a) && !sameRef(ref, b)) return seat;
      return { ...seat, memberId: newOccupant(ref), origin: 'manual' as const };
    }),
  }));

  const unassigned = result.unassigned.flatMap((memberId) => {
    const ref: PositionRef = { kind: 'unassigned', memberId };
    if (!sameRef(ref, a) && !sameRef(ref, b)) return [memberId];
    const replacement = newOccupant(ref);
    return replacement === null ? [] : [replacement];
  });

  return { ...result, vehicles, unassigned };
}

/** Nimmt eine Person von ihrem Platz und setzt sie unter „Ohne Position“. */
export function moveToUnassigned(
  result: VehicleResult,
  seat: Extract<PositionRef, { kind: 'seat' }>,
): VehicleResult {
  const memberId = occupantOf(result, seat);
  if (memberId === null) return result;
  return {
    ...result,
    vehicles: result.vehicles.map((vehicle) =>
      vehicle.vehicleId !== seat.vehicleId
        ? vehicle
        : {
            ...vehicle,
            seats: vehicle.seats.map((candidate) =>
              candidate.slotId === seat.slotId
                ? { ...candidate, memberId: null, origin: 'manual' as const }
                : candidate,
            ),
          },
    ),
    unassigned: [...result.unassigned, memberId],
  };
}

/** Eine Person, die durch einen Tausch auf einen Platz ohne passende Qualifikation käme. */
export interface PlacementConflict {
  readonly memberId: string;
  readonly name: string;
  readonly vehicleId: string;
  readonly slotId: string;
  readonly missing: readonly Qualification[];
}

/** Prüft vor einem Tausch, wer danach auf einem Platz ohne passende Qualifikation säße. */
export function swapConflicts(
  result: VehicleResult,
  a: PositionRef,
  b: PositionRef,
  participants: ReadonlyMap<string, Participant>,
  matrix: RequirementMatrix,
): PlacementConflict[] {
  if (sameRef(a, b)) return [];
  const moves: [string | null, PositionRef][] = [
    [occupantOf(result, a), b],
    [occupantOf(result, b), a],
  ];
  return moves.flatMap(([memberId, target]) => {
    if (memberId === null || target.kind !== 'seat') return [];
    const vehicle = result.vehicles.find((candidate) => candidate.vehicleId === target.vehicleId);
    if (!vehicle) return [];
    const slot = getSlot(getCrew(getVehicle(vehicle.vehicleId), vehicle.crewId), target.slotId);
    const participant = participants.get(memberId);
    const missing = missingQualifications(
      participant?.qualifications ?? new Set(),
      seatRequirements(result, matrix, vehicle.vehicleId, slot),
    );
    if (missing.length === 0) return [];
    return [
      {
        memberId,
        name: participant?.name ?? 'Unbekannte Person',
        vehicleId: vehicle.vehicleId,
        slotId: slot.id,
        missing,
      },
    ];
  });
}
