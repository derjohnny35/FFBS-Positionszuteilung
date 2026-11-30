import type { Member } from './members';
import { effectiveQualifications, type Qualification } from './qualifications';

/** Eine heute anwesende Person mit den Qualifikationen, die sie heute einsetzen kann. */
export interface Participant {
  readonly memberId: string;
  readonly name: string;
  readonly qualifications: ReadonlySet<Qualification>;
}

/** Heute für einzelne Personen abgeschaltete Qualifikationen (memberId → Qualifikationen). */
export type DisabledToday = Readonly<Record<string, readonly Qualification[]>>;

/** Erzeugt die Teilnehmerliste in der Reihenfolge der Stammdaten. */
export function buildParticipants(
  members: readonly Member[],
  presentIds: Iterable<string>,
  disabledToday: DisabledToday,
): Participant[] {
  const present = new Set(presentIds);
  return members
    .filter((member) => present.has(member.id))
    .map((member) => ({
      memberId: member.id,
      name: member.name,
      qualifications: effectiveQualifications(member.qualifications, disabledToday[member.id]),
    }));
}

export function indexParticipants(
  participants: readonly Participant[],
): ReadonlyMap<string, Participant> {
  return new Map(participants.map((participant) => [participant.memberId, participant]));
}
