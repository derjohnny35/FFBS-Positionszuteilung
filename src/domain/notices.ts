import { requiredQualifications, type Seat, type VehicleResult } from './allocation';
import type { Participant } from './participants';
import { missingQualifications, type RequirementMatrix } from './positions';
import { formatQualificationList, type Qualification } from './qualifications';
import { getCrew, getSlot, getVehicle } from './vehicles';

export type NoticeLevel = 'warning' | 'info';

/** Hinweis im Klartext zur aktuellen Einteilung. */
export interface Notice {
  readonly level: NoticeLevel;
  readonly message: string;
}

const UNKNOWN_PERSON = 'Unbekannte Person';

/** Fehlende Qualifikationen der Person auf diesem Platz (leer = regelkonform oder unbesetzt). */
export function seatGaps(
  vehicleId: string,
  crewId: string,
  seat: Seat,
  participants: ReadonlyMap<string, Participant>,
  matrix: RequirementMatrix,
): Qualification[] {
  if (seat.memberId === null) return [];
  const participant = participants.get(seat.memberId);
  const slot = getSlot(getCrew(getVehicle(vehicleId), crewId), seat.slotId);
  return missingQualifications(
    participant?.qualifications ?? new Set(),
    requiredQualifications(matrix, slot),
  );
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
  const notices: Notice[] = [];
  const nameOf = (memberId: string) => participants.get(memberId)?.name ?? UNKNOWN_PERSON;

  for (const assignment of result.vehicles) {
    const vehicle = getVehicle(assignment.vehicleId);
    const crew = getCrew(vehicle, assignment.crewId);

    if (assignment.crewId !== assignment.selectedCrewId) {
      const selected = getCrew(vehicle, assignment.selectedCrewId);
      notices.push({
        level: 'warning',
        message: `${vehicle.name} als ${crew.label} besetzt statt ${selected.label}.`,
      });
    }

    const occupied = assignment.seats.filter((seat) => seat.memberId !== null);
    if (vehicle.fillWithRemaining) {
      if (occupied.length === 0) {
        notices.push({ level: 'info', message: `${vehicle.name}: keine Personen übrig.` });
      }
    } else {
      const empty = assignment.seats
        .filter((seat) => seat.memberId === null)
        .map((seat) => getSlot(crew, seat.slotId).label);
      if (empty.length > 0) {
        notices.push({
          level: 'warning',
          message: `${vehicle.name} fährt unterbesetzt: ${empty.join(', ')} nicht besetzt.`,
        });
      }
    }

    for (const seat of occupied) {
      const gaps = seatGaps(vehicle.id, crew.id, seat, participants, matrix);
      if (gaps.length === 0) continue;
      const person = nameOf(seat.memberId as string);
      const slotLabel = getSlot(crew, seat.slotId).label;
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
