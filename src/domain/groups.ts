import { MAX_GROUPS, MIN_GROUPS } from './exercise';
import { compareMembersByName } from './members';
import type { Participant } from './participants';
import type { Qualification } from './qualifications';
import { shuffle, type Random } from './random';

/** Qualifikationen, die im Gruppen-Modus gleichmäßig verteilt werden. */
export const BALANCED_QUALIFICATIONS: readonly Qualification[] = ['GF', 'MA', 'TF', 'AGT'];

export interface GroupMember {
  readonly memberId: string;
  readonly origin: 'drawn' | 'manual';
}

export interface Group {
  readonly members: readonly GroupMember[];
  /** Verantwortliche Führungskraft der Gruppe, `null` wenn die Gruppe keine hat. */
  readonly leaderId: string | null;
}

export interface GroupResult {
  readonly mode: 'groups';
  readonly groups: readonly Group[];
}

export interface GroupAllocationInput {
  readonly participants: readonly Participant[];
  readonly groupCount: number;
  readonly random: Random;
}

/** Führungskraft im Sinne der Gruppen-Verantwortung: GF (ein ZF schließt GF ein). */
export function isLeader(participant: Participant | undefined): boolean {
  return participant?.qualifications.has('GF') ?? false;
}

/** Lost unter den Führungskräften der Gruppe eine(n) Verantwortliche(n) aus. */
function drawLeader(
  members: readonly GroupMember[],
  participants: ReadonlyMap<string, Participant>,
  random: Random,
): string | null {
  const candidates = members.filter((member) => isLeader(participants.get(member.memberId)));
  return shuffle(candidates, random)[0]?.memberId ?? null;
}

/** Bewertung einer Verteilung: Summe der quadrierten Anzahlen je Gruppe und Qualifikation. */
function imbalance(counts: readonly (readonly number[])[]): number {
  return counts.reduce((sum, row) => sum + row.reduce((s, value) => s + value * value, 0), 0);
}

/**
 * Teilt die Anwesenden in gleich große Gruppen (Größen unterscheiden sich höchstens um 1).
 * GF, MA, TF und AGT werden möglichst gleichmäßig verteilt, sonst entscheidet der Zufall.
 * Je Gruppe wird unter ihren Führungskräften (GF/ZF) eine(r) als verantwortlich ausgelost.
 */
export function allocateGroups({
  participants,
  groupCount,
  random,
}: GroupAllocationInput): GroupResult {
  if (!Number.isInteger(groupCount) || groupCount < MIN_GROUPS || groupCount > MAX_GROUPS) {
    throw new Error(`Gruppenanzahl muss zwischen ${MIN_GROUPS} und ${MAX_GROUPS} liegen.`);
  }

  // Merkmalsvektor je Person: 1, wenn sie die Qualifikation hat.
  const features = participants.map((participant) =>
    BALANCED_QUALIFICATIONS.map((qualification) =>
      participant.qualifications.has(qualification) ? 1 : 0,
    ),
  );
  const totals = BALANCED_QUALIFICATIONS.map((_, q) =>
    features.reduce((sum, feature) => sum + (feature[q] as number), 0),
  );

  // Gruppengrößen: gleichmäßig, die Überzähligen auf zufällige Gruppen.
  const base = Math.floor(participants.length / groupCount);
  const extra = participants.length % groupCount;
  const capacities = new Array<number>(groupCount).fill(base);
  for (const index of shuffle([...capacities.keys()], random).slice(0, extra)) {
    capacities[index] = base + 1;
  }

  // Personen mit seltenen Qualifikationen zuerst verteilen.
  const rarity = (person: number) =>
    (features[person] as number[]).reduce(
      (sum, has, q) => sum + (has ? 1 / (totals[q] as number) : 0),
      0,
    );
  const order = shuffle([...participants.keys()], random).sort((a, b) => rarity(b) - rarity(a));

  const groups: number[][] = Array.from({ length: groupCount }, () => []);
  const counts: number[][] = Array.from({ length: groupCount }, () =>
    new Array<number>(BALANCED_QUALIFICATIONS.length).fill(0),
  );
  const add = (group: number, person: number, sign: 1 | -1) => {
    (features[person] as number[]).forEach((has, q) => {
      (counts[group] as number[])[q] = ((counts[group] as number[])[q] as number) + sign * has;
    });
  };

  for (const person of order) {
    const overlap = (group: number) =>
      (features[person] as number[]).reduce(
        (sum, has, q) => sum + has * ((counts[group] as number[])[q] as number),
        0,
      );
    const open = shuffle(
      groups.flatMap((members, group) =>
        members.length < (capacities[group] as number) ? [group] : [],
      ),
      random,
    ).sort(
      (a, b) =>
        overlap(a) - overlap(b) || (groups[a] as number[]).length - (groups[b] as number[]).length,
    );
    const target = open[0] as number;
    (groups[target] as number[]).push(person);
    add(target, person, 1);
  }

  // Lokale Verbesserung: Personen zwischen Gruppen tauschen, solange es ausgeglichener wird.
  let improved = true;
  for (let pass = 0; improved && pass < 100; pass++) {
    improved = false;
    for (let g1 = 0; g1 < groupCount; g1++) {
      for (let g2 = g1 + 1; g2 < groupCount; g2++) {
        const first = groups[g1] as number[];
        const second = groups[g2] as number[];
        for (let i = 0; i < first.length; i++) {
          for (let j = 0; j < second.length; j++) {
            const a = first[i] as number;
            const b = second[j] as number;
            const before = imbalance(counts);
            add(g1, a, -1);
            add(g2, b, -1);
            add(g1, b, 1);
            add(g2, a, 1);
            if (imbalance(counts) < before) {
              first[i] = b;
              second[j] = a;
              improved = true;
            } else {
              add(g1, b, -1);
              add(g2, a, -1);
              add(g1, a, 1);
              add(g2, b, 1);
            }
          }
        }
      }
    }
  }

  const byId = new Map(participants.map((participant) => [participant.memberId, participant]));
  return {
    mode: 'groups',
    groups: groups.map((indices) => {
      const members = indices.map((person) => ({
        memberId: (participants[person] as Participant).memberId,
        origin: 'drawn' as const,
      }));
      return { members, leaderId: drawLeader(members, byId, random) };
    }),
  };
}

/** Reihenfolge der Anzeige: Verantwortliche(r) zuerst, danach alle alphabetisch. */
export function sortGroupMembers(
  group: Group,
  participants: ReadonlyMap<string, Participant>,
): GroupMember[] {
  const rank = (memberId: string) => (memberId === group.leaderId ? 0 : 1);
  const nameOf = (memberId: string) => ({ name: participants.get(memberId)?.name ?? '' });
  return [...group.members].sort(
    (a, b) =>
      rank(a.memberId) - rank(b.memberId) ||
      compareMembersByName(nameOf(a.memberId), nameOf(b.memberId)),
  );
}

/** Anzahl je ausgeglichener Qualifikation in einer Gruppe. */
export function groupSummary(
  group: Group,
  participants: ReadonlyMap<string, Participant>,
): Record<Qualification, number> {
  const summary: Record<Qualification, number> = { ZF: 0, GF: 0, MA: 0, TF: 0, AGT: 0 };
  for (const member of group.members) {
    const qualifications = participants.get(member.memberId)?.qualifications;
    if (!qualifications) continue;
    for (const qualification of qualifications) summary[qualification] += 1;
  }
  return summary;
}

/**
 * Tauscht zwei Personen zwischen Gruppen. Beide werden als „händisch“ markiert. Verlässt
 * ein(e) Verantwortliche(r) die Gruppe, wird unter den Führungskräften der Gruppe neu gelost.
 */
export function swapGroupMembers(
  result: GroupResult,
  memberA: string,
  memberB: string,
  participants: ReadonlyMap<string, Participant>,
  random: Random,
): GroupResult {
  const groupOf = (memberId: string) =>
    result.groups.findIndex((group) => group.members.some((m) => m.memberId === memberId));
  const groupA = groupOf(memberA);
  const groupB = groupOf(memberB);
  if (groupA === -1 || groupB === -1) throw new Error('Person ist keiner Gruppe zugeordnet');
  if (groupA === groupB) return result;
  return {
    ...result,
    groups: result.groups.map((group) => {
      const members = group.members.map((member) => {
        if (member.memberId === memberA) return { memberId: memberB, origin: 'manual' as const };
        if (member.memberId === memberB) return { memberId: memberA, origin: 'manual' as const };
        return member;
      });
      const leaderLeft =
        group.leaderId !== null && !members.some((member) => member.memberId === group.leaderId);
      return {
        members,
        leaderId: leaderLeft ? drawLeader(members, participants, random) : group.leaderId,
      };
    }),
  };
}

/** Setzt die verantwortliche Person einer Gruppe händisch. */
export function setGroupLeader(result: GroupResult, memberId: string): GroupResult {
  const index = result.groups.findIndex((group) =>
    group.members.some((member) => member.memberId === memberId),
  );
  if (index === -1) throw new Error('Person ist keiner Gruppe zugeordnet');
  return {
    ...result,
    groups: result.groups.map((group, i) =>
      i === index ? { ...group, leaderId: memberId } : group,
    ),
  };
}

/** Hinweise zu den Verantwortlichen: Gruppe ohne Führungskraft oder Verantwortliche(r) ohne GF. */
export function groupNotices(
  result: GroupResult,
  participants: ReadonlyMap<string, Participant>,
): { readonly level: 'warning'; readonly message: string }[] {
  return result.groups.flatMap((group, index) => {
    const name = `Gruppe ${index + 1}`;
    if (group.leaderId === null) {
      return [
        {
          level: 'warning' as const,
          message: `${name}: keine Führungskraft (GF/ZF) als Verantwortliche(r).`,
        },
      ];
    }
    const leader = participants.get(group.leaderId);
    if (isLeader(leader)) return [];
    return [
      {
        level: 'warning' as const,
        message: `${leader?.name ?? 'Unbekannte Person'} ist verantwortlich für ${name}, hat aber kein GF.`,
      },
    ];
  });
}
