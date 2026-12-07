import {
  isPlatoonLeaderSeat,
  occupiedCrew,
  seatRequirements,
  type Seat,
  type VehicleResult,
} from './allocation';
import type { Participant } from './participants';
import { missingQualifications, type RequirementMatrix } from './positions';
import { formatQualificationList, type Qualification } from './qualifications';
import { getCrew, getSlot, getVehicle, type Slot } from './vehicles';

export type NoticeLevel = 'warning' | 'info';

/** Hinweis im Klartext zur aktuellen Einteilung. */
export interface Notice {
  readonly level: NoticeLevel;
  readonly message: string;
}

const UNKNOWN_PERSON = 'Unbekannte Person';

/** Bezeichnung eines Platzes in der Einteilung; der Platz des Zugführers heißt „ZF“. */
export function seatLabel(
  result: VehicleResult,
  vehicleId: string,
  slot: Slot,
): { readonly label: string; readonly short: string } {
  return isPlatoonLeaderSeat(result, vehicleId, slot.id)
    ? { label: 'Zugführer', short: 'ZF' }
    : { label: slot.label, short: slot.short };
}

function slotOf(result: VehicleResult, vehicleId: string, slotId: string): Slot {
  const assignment = result.vehicles.find((candidate) => candidate.vehicleId === vehicleId);
  if (!assignment) throw new Error(`Fahrzeug nicht in der Einteilung: ${vehicleId}`);
  return getSlot(getCrew(getVehicle(vehicleId), assignment.crewId), slotId);
}

/** Fehlende Qualifikationen der Person auf diesem Platz (leer = regelkonform oder unbesetzt). */
export function seatGaps(
  result: VehicleResult,
  vehicleId: string,
  seat: Seat,
  participants: ReadonlyMap<string, Participant>,
  matrix: RequirementMatrix,
): Qualification[] {
  if (seat.memberId === null) return [];
  const participant = participants.get(seat.memberId);
  const slot = slotOf(result, vehicleId, seat.slotId);
  return missingQualifications(
    participant?.qualifications ?? new Set(),
    seatRequirements(result, matrix, vehicleId, slot),
  );
}

/** Hinweise zur Zugführer-Losung (wenn kein ZF auf den Platz gelost werden konnte). */
function platoonLeaderNotices(result: VehicleResult): Notice[] {
  const seat = result.platoonLeader;
  if (seat === null || seat.status === 'assigned') return [];
  if (!result.vehicles.some((vehicle) => vehicle.vehicleId === seat.vehicleId)) return [];
  const where = `${getVehicle(seat.vehicleId).name} · ${slotOf(result, seat.vehicleId, seat.slotId).label}`;
  return [
    {
      level: 'warning',
      message:
        seat.status === 'absent'
          ? `Kein Zugführer anwesend – der ZF-Platz (${where}) wurde normal besetzt.`
          : `Der ZF-Platz (${where}) ist vorab vergeben – es wurde kein Zugführer gelost.`,
    },
  ];
}

function countPeople(count: number): string {
  return count === 1 ? '1 Person' : `${count} Personen`;
}

/** Erzeugt alle Hinweise zu einer Fahrzeug-Einteilung (auch nach händischen Tauschen aktuell). */
export function vehicleNotices(
  result: VehicleResult,
  participants: ReadonlyMap<string, Participant>,
  matrix: RequirementMatrix,
): Notice[] {
  const notices: Notice[] = platoonLeaderNotices(result);
  const nameOf = (memberId: string) => participants.get(memberId)?.name ?? UNKNOWN_PERSON;

  for (const assignment of result.vehicles) {
    const vehicle = getVehicle(assignment.vehicleId);
    const crew = getCrew(vehicle, assignment.crewId);

    const occupied = assignment.seats.filter((seat) => seat.memberId !== null);
    if (vehicle.fillWithRemaining) {
      if (occupied.length === 0) {
        notices.push({ level: 'info', message: `${vehicle.name}: keine Personen übrig.` });
      }
    } else {
      const empty = assignment.seats
        .filter((seat) => seat.memberId === null)
        .map((seat) => getSlot(crew, seat.slotId).label)
        .join(', ');
      const full = occupiedCrew(assignment);
      if (full === null) {
        notices.push({
          level: 'warning',
          message: `${vehicle.name} fährt unterbesetzt: ${empty} nicht besetzt.`,
        });
      } else if (full.id !== crew.id) {
        notices.push({
          level: 'warning',
          message: `${vehicle.name} als ${full.label} besetzt statt ${crew.label}: ${empty} nicht besetzt.`,
        });
      }
    }

    for (const seat of occupied) {
      const gaps = seatGaps(result, vehicle.id, seat, participants, matrix);
      if (gaps.length === 0) continue;
      const person = nameOf(seat.memberId as string);
      const slotLabel = seatLabel(result, vehicle.id, getSlot(crew, seat.slotId)).label;
      const missing = formatQualificationList(gaps);
      notices.push({
        level: 'warning',
        message:
          seat.origin === 'drawn'
            ? `Notbesetzung auf ${vehicle.name}: ${person} als ${slotLabel} ohne ${missing}.`
            : `${person} ist als ${slotLabel} auf ${vehicle.name} eingeteilt, hat aber kein ${missing}.`,
      });
    }
  }

  if (result.unassigned.length > 0) {
    notices.push({
      level: 'info',
      message: `${countPeople(result.unassigned.length)} ohne Position.`,
    });
  }
  return notices;
}
