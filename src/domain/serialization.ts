/*
 * Prüfen und Reparieren von Domänendaten aus dem Speicher oder aus Dateien.
 * Ältere oder beschädigte Daten werden so weit wie möglich übernommen, damit z. B. ein neues
 * Fahrzeug in einer späteren Version die gespeicherte Konfiguration nicht ungültig macht.
 */
import {
  expectArray,
  expectBoolean,
  expectOneOf,
  expectRecord,
  expectString,
  isRecord,
  ValidationError,
} from '../lib/validation';
import {
  assignmentCrew,
  type PlatoonLeaderResult,
  type VehicleAssignment,
  type VehicleResult,
} from './allocation';
import {
  defaultExerciseConfig,
  keepValidSeats,
  MAX_GROUPS,
  MIN_GROUPS,
  type ExerciseConfig,
  type PreAssignment,
  type VehicleSelection,
} from './exercise';
import type { GroupResult } from './groups';
import { createMember, type Member } from './members';
import { DEFAULT_MATRIX, POSITION_TYPES, type RequirementMatrix } from './positions';
import { isQualification, QUALIFICATIONS, type Qualification } from './qualifications';
import type { AllocationResult } from './result';
import { getCrew, getVehicle, largestCrew, VEHICLES } from './vehicles';

export function parseQualificationList(value: unknown, what: string): Qualification[] {
  return expectArray(value, what).map((entry) => {
    const text = expectString(entry, what);
    if (!isQualification(text)) throw new ValidationError(`${what}: unbekannte Qualifikation`);
    return text;
  });
}

export function parseMember(value: unknown): Member {
  const record = expectRecord(value, 'Mitglied');
  const id = expectString(record.id, 'Mitglied.id');
  if (id === '') throw new ValidationError('Mitglied.id: leer');
  return createMember(
    expectString(record.name, 'Mitglied.name'),
    parseQualificationList(record.qualifications, 'Mitglied.qualifications'),
    id,
    // Ältere Daten kennen das Feld nicht: Mitglied gilt dann als aktiv.
    record.inactive === undefined ? false : expectBoolean(record.inactive, 'Mitglied.inactive'),
  );
}

/** Prüft eine Mitgliederliste vollständig (keine stillen Reparaturen bei Stammdaten). */
export function parseMembers(value: unknown): Member[] {
  const members = expectArray(value, 'Mitglieder').map(parseMember);
  const ids = new Set(members.map((member) => member.id));
  if (ids.size !== members.length) throw new ValidationError('Mitglieder: doppelte Id');
  return members;
}

function repairMatrix(value: unknown): RequirementMatrix {
  if (!isRecord(value)) return DEFAULT_MATRIX;
  const matrix = { ...DEFAULT_MATRIX } as Record<(typeof POSITION_TYPES)[number], Qualification[]>;
  for (const type of POSITION_TYPES) {
    const entry = value[type];
    if (!Array.isArray(entry)) continue;
    matrix[type] = QUALIFICATIONS.filter((qualification) => entry.includes(qualification));
  }
  return matrix;
}

/** Übernimmt eine gespeicherte Übungskonfiguration und ergänzt/entfernt Unpassendes. */
export function repairExerciseConfig(value: unknown): ExerciseConfig {
  const defaults = defaultExerciseConfig();
  if (!isRecord(value)) return defaults;

  const stored = Array.isArray(value.vehicles) ? value.vehicles.filter(isRecord) : [];
  const vehicles: VehicleSelection[] = [];
  for (const entry of stored) {
    const vehicle = VEHICLES.find((candidate) => candidate.id === entry.vehicleId);
    if (!vehicle || vehicles.some((selection) => selection.vehicleId === vehicle.id)) continue;
    const crewId = vehicle.crews.some((crew) => crew.id === entry.crewId)
      ? (entry.crewId as string)
      : largestCrew(vehicle).id;
    vehicles.push({ vehicleId: vehicle.id, active: entry.active === true, crewId });
  }
  for (const selection of defaults.vehicles) {
    if (!vehicles.some((existing) => existing.vehicleId === selection.vehicleId)) {
      vehicles.push({ ...selection, active: false });
    }
  }

  const emergency = isRecord(value.emergency) ? value.emergency : {};
  const groupCount =
    typeof value.groupCount === 'number' &&
    Number.isInteger(value.groupCount) &&
    value.groupCount >= MIN_GROUPS &&
    value.groupCount <= MAX_GROUPS
      ? value.groupCount
      : defaults.groupCount;

  const preAssignments: PreAssignment[] = [];
  for (const entry of Array.isArray(value.preAssignments) ? value.preAssignments : []) {
    if (!isRecord(entry)) continue;
    const { memberId, vehicleId, slotId } = entry;
    if (typeof memberId !== 'string' || typeof vehicleId !== 'string' || typeof slotId !== 'string')
      continue;
    // Ob Fahrzeug und Position passen, prüft `keepValidSeats` (abhängig vom ZF-Platz).
    if (
      preAssignments.some(
        (pre) =>
          pre.memberId === memberId || (pre.vehicleId === vehicleId && pre.slotId === slotId),
      )
    )
      continue;
    preAssignments.push({ memberId, vehicleId, slotId });
  }

  const seat = isRecord(value.platoonLeaderSeat) ? value.platoonLeaderSeat : null;
  const config: ExerciseConfig = {
    mode: value.mode === 'groups' ? 'groups' : 'vehicles',
    vehicles,
    matrix: repairMatrix(value.matrix),
    emergency: {
      truppmannOnTf:
        typeof emergency.truppmannOnTf === 'boolean'
          ? emergency.truppmannOnTf
          : defaults.emergency.truppmannOnTf,
      nonAgtOnAgt:
        typeof emergency.nonAgtOnAgt === 'boolean'
          ? emergency.nonAgtOnAgt
          : defaults.emergency.nonAgtOnAgt,
    },
    preAssignments,
    groupCount,
    groupLeaders: value.groupLeaders === true,
    platoonLeaderSeat:
      seat && typeof seat.vehicleId === 'string' && typeof seat.slotId === 'string'
        ? { vehicleId: seat.vehicleId, slotId: seat.slotId }
        : null,
  };
  // Ein nicht mehr vorhandener ZF-Platz wird durch einen gültigen ersetzt;
  // Vorab-Zuteilungen auf Plätze, die es nicht (mehr) gibt, entfallen.
  return keepValidSeats(config);
}

function parseVehicleAssignment(
  value: unknown,
  platoonLeader: PlatoonLeaderResult | null,
): VehicleAssignment {
  const record = expectRecord(value, 'Fahrzeug');
  const vehicle = getVehicle(expectString(record.vehicleId, 'Fahrzeug.vehicleId'));
  // Ältere Ergebnisse speicherten die gewählte Besetzung als `selectedCrewId` und nur die
  // Plätze einer ggf. kleineren Besetzung. Fehlende Plätze werden als leer ergänzt.
  const crewId = getCrew(
    vehicle,
    expectString(record.selectedCrewId ?? record.crewId, 'Fahrzeug.crewId'),
  ).id;
  // Plätze inklusive eines ggf. ergänzten ZF-Platzes (z. B. Melder in einer Staffel).
  const crew = assignmentCrew(
    { mode: 'vehicles', vehicles: [], unassigned: [], platoonLeader },
    { vehicleId: vehicle.id, crewId, seats: [] },
  );
  const stored = expectArray(record.seats, 'Fahrzeug.seats').map((entry) => {
    const seat = expectRecord(entry, 'Platz');
    const memberId = seat.memberId === null ? null : expectString(seat.memberId, 'Platz.memberId');
    return {
      slotId: expectString(seat.slotId, 'Platz.slotId'),
      memberId,
      origin: expectOneOf(seat.origin, ['drawn', 'fixed', 'manual'] as const, 'Platz.origin'),
    };
  });
  const bySlot = new Map(stored.map((seat) => [seat.slotId, seat]));
  if (
    bySlot.size !== stored.length ||
    stored.some((seat) => !crew.slots.some((s) => s.id === seat.slotId))
  ) {
    throw new ValidationError('Fahrzeug.seats passen nicht zur Besetzung');
  }
  const seats = crew.slots.map(
    (slot) => bySlot.get(slot.id) ?? { slotId: slot.id, memberId: null, origin: 'drawn' as const },
  );
  return { vehicleId: vehicle.id, crewId, seats };
}

function parsePlatoonLeader(value: unknown): PlatoonLeaderResult | null {
  if (value === null || value === undefined) return null;
  const record = expectRecord(value, 'Zugführer');
  return {
    vehicleId: expectString(record.vehicleId, 'Zugführer.vehicleId'),
    slotId: expectString(record.slotId, 'Zugführer.slotId'),
    status: expectOneOf(
      record.status,
      ['assigned', 'absent', 'preassigned'] as const,
      'Zugführer.status',
    ),
  };
}

/** Prüft ein gespeichertes Ergebnis. Wirft bei Unstimmigkeiten (dann wird es verworfen). */
export function parseAllocationResult(value: unknown): AllocationResult {
  const record = expectRecord(value, 'Ergebnis');
  let result: AllocationResult;
  if (record.mode === 'vehicles') {
    // Ältere Ergebnisse kennen keine Zugführer-Losung.
    const platoonLeader = parsePlatoonLeader(record.platoonLeader);
    const vehicleResult: VehicleResult = {
      mode: 'vehicles',
      vehicles: expectArray(record.vehicles, 'Ergebnis.vehicles').map((entry) =>
        parseVehicleAssignment(entry, platoonLeader),
      ),
      unassigned: expectArray(record.unassigned, 'Ergebnis.unassigned').map((id) =>
        expectString(id, 'Ergebnis.unassigned'),
      ),
      platoonLeader,
    };
    result = vehicleResult;
  } else if (record.mode === 'groups') {
    const groupResult: GroupResult = {
      mode: 'groups',
      // Ältere Ergebnisse kennen keine Verantwortlichen.
      withLeaders: record.withLeaders === true,
      groups: expectArray(record.groups, 'Ergebnis.groups').map((entry) => {
        const group = expectRecord(entry, 'Gruppe');
        const members = expectArray(group.members, 'Gruppe.members').map((member) => {
          const m = expectRecord(member, 'Gruppenmitglied');
          return {
            memberId: expectString(m.memberId, 'Gruppenmitglied.memberId'),
            origin: expectOneOf(m.origin, ['drawn', 'manual'] as const, 'Gruppenmitglied.origin'),
          };
        });
        const leaderId =
          typeof group.leaderId === 'string' &&
          members.some((member) => member.memberId === group.leaderId)
            ? group.leaderId
            : null;
        return { members, leaderId };
      }),
    };
    result = groupResult;
  } else {
    throw new ValidationError('Ergebnis: unbekannter Modus');
  }
  return result;
}
