import type { Member } from './members';
import {
  effectiveQualifications,
  QUALIFICATIONS,
  sortQualifications,
  type Qualification,
} from './qualifications';

/** Eine heute anwesende Person mit den Qualifikationen, die sie heute einsetzen kann. */
export interface Participant {
  readonly memberId: string;
  readonly name: string;
  readonly qualifications: ReadonlySet<Qualification>;
}

/**
 * Abweichung von den Stammdaten nur für die aktuelle Übung: Qualifikationen, die heute
 * zusätzlich gelten (z. B. Praxis vor dem Lehrgang) oder heute nicht (z. B. nicht tauglich).
 */
export interface TodayChange {
  readonly added: readonly Qualification[];
  readonly removed: readonly Qualification[];
}

/** Abweichungen für heute je Person (memberId → Abweichung). */
export type QualificationsToday = Readonly<Record<string, TodayChange>>;

export const NO_CHANGE: TodayChange = { added: [], removed: [] };

export function isNoChange(change: TodayChange): boolean {
  return change.added.length === 0 && change.removed.length === 0;
}

/**
 * Abweichung, die aus den Stammdaten `own` die gewünschten Qualifikationen `wanted` macht.
 * Hinzugefügt wird nur, was nicht erfasst ist; entfernt nur, was erfasst ist.
 */
export function todayChange(
  own: readonly Qualification[],
  wanted: Iterable<Qualification>,
): TodayChange {
  const wantedSet = new Set(wanted);
  return {
    added: QUALIFICATIONS.filter((q) => wantedSet.has(q) && !own.includes(q)),
    removed: sortQualifications(own.filter((q) => !wantedSet.has(q))),
  };
}

/** Qualifikationen laut Stammdaten mit der heutigen Abweichung (ohne eingeschlossene). */
export function qualificationsForToday(
  own: readonly Qualification[],
  change: TodayChange = NO_CHANGE,
): Qualification[] {
  return sortQualifications([...own.filter((q) => !change.removed.includes(q)), ...change.added]);
}

/** Erzeugt die Teilnehmerliste in der Reihenfolge der Stammdaten. */
export function buildParticipants(
  members: readonly Member[],
  presentIds: Iterable<string>,
  today: QualificationsToday,
): Participant[] {
  const present = new Set(presentIds);
  return members
    .filter((member) => present.has(member.id))
    .map((member) => {
      const change = today[member.id] ?? NO_CHANGE;
      return {
        memberId: member.id,
        name: member.name,
        qualifications: effectiveQualifications(
          member.qualifications,
          change.removed,
          change.added,
        ),
      };
    });
}

export function indexParticipants(
  participants: readonly Participant[],
): ReadonlyMap<string, Participant> {
  return new Map(participants.map((participant) => [participant.memberId, participant]));
}
