import { MAX_GROUPS, MIN_GROUPS } from './exercise';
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

/** Bewertung einer Verteilung: Summe der quadrierten Anzahlen je Gruppe und Qualifikation. */
function imbalance(counts: readonly (readonly number[])[]): number {
  return counts.reduce((sum, row) => sum + row.reduce((s, value) => s + value * value, 0), 0);
}

/**
 * Teilt die Anwesenden in gleich große Gruppen (Größen unterscheiden sich höchstens um 1).
 * GF, MA, TF und AGT werden möglichst gleichmäßig verteilt, sonst entscheidet der Zufall.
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

  return {
    mode: 'groups',
    groups: groups.map((members) => ({
      members: members.map((person) => ({
        memberId: (participants[person] as Participant).memberId,
        origin: 'drawn' as const,
      })),
    })),
  };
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

/** Tauscht zwei Personen zwischen Gruppen. Beide werden als „händisch“ markiert. */
export function swapGroupMembers(
  result: GroupResult,
  memberA: string,
  memberB: string,
): GroupResult {
  const groupOf = (memberId: string) =>
    result.groups.findIndex((group) => group.members.some((m) => m.memberId === memberId));
  const groupA = groupOf(memberA);
  const groupB = groupOf(memberB);
  if (groupA === -1 || groupB === -1) throw new Error('Person ist keiner Gruppe zugeordnet');
  if (groupA === groupB) return result;
  return {
    ...result,
    groups: result.groups.map((group) => ({
      members: group.members.map((member) => {
        if (member.memberId === memberA) return { memberId: memberB, origin: 'manual' as const };
        if (member.memberId === memberB) return { memberId: memberA, origin: 'manual' as const };
        return member;
      }),
    })),
  };
}
