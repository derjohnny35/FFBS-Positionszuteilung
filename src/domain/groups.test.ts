import { describe, expect, it } from 'vitest';
import {
  allocateGroups,
  BALANCED_QUALIFICATIONS,
  groupNotices,
  groupSummary,
  isLeader,
  setGroupLeader,
  sortGroupMembers,
  swapGroupMembers,
  type GroupResult,
} from './groups';
import { indexParticipants, type Participant } from './participants';
import { QUALIFICATIONS } from './qualifications';
import { createSeededRandom } from './random';
import { people, person } from './testing';

function allocate(participants: Participant[], groupCount: number, seed = 1) {
  return allocateGroups({ participants, groupCount, random: createSeededRandom(seed) });
}

function spread(values: number[]): number {
  return Math.max(...values) - Math.min(...values);
}

describe('allocateGroups', () => {
  it('verteilt jede Person genau einmal auf gleich große Gruppen', () => {
    const team = people('p', 17, 'TF');
    for (const groupCount of [2, 3, 4]) {
      const result = allocate(team, groupCount);
      expect(result.groups).toHaveLength(groupCount);
      const sizes = result.groups.map((group) => group.members.length);
      expect(spread(sizes)).toBeLessThanOrEqual(1);
      const ids = result.groups.flatMap((group) => group.members.map((m) => m.memberId));
      expect(ids.sort()).toEqual(team.map((p) => p.memberId).sort());
    }
  });

  it('verteilt jede Qualifikation einzeln gleichmäßig', () => {
    for (const qualification of BALANCED_QUALIFICATIONS) {
      const team = [...people('q', 5, qualification), ...people('m', 7)];
      for (let seed = 0; seed < 20; seed++) {
        const result = allocate(team, 3, seed);
        const byId = indexParticipants(team);
        const counts = result.groups.map((group) => groupSummary(group, byId)[qualification]);
        expect(spread(counts)).toBeLessThanOrEqual(1);
      }
    }
  });

  it('gleicht das Beispiel aus den Skizzen aus', () => {
    const team = [
      person('Anna', 'GF TF AGT'),
      person('Jonas', 'MA TF AGT'),
      person('Lukas'),
      person('Mia', 'AGT'),
      person('Felix', 'ZF TF'),
      person('Lea'),
      person('Tim', 'MA AGT'),
      person('Sarah', 'TF AGT'),
      person('Ben', 'GF MA TF'),
      person('Laura', 'AGT'),
      person('Max', 'TF'),
      person('Nina', 'AGT'),
      person('Paula'),
      person('Julian', 'AGT'),
      person('Tom', 'TF'),
    ];
    const byId = indexParticipants(team);
    for (let seed = 0; seed < 20; seed++) {
      const result = allocate(team, 3, seed);
      const summaries = result.groups.map((group) => groupSummary(group, byId));
      for (const qualification of ['GF', 'MA'] as const) {
        expect(summaries.map((summary) => summary[qualification])).toEqual([1, 1, 1]);
      }
      for (const qualification of ['TF', 'AGT'] as const) {
        expect(spread(summaries.map((summary) => summary[qualification]))).toBeLessThanOrEqual(1);
      }
    }
  });

  it('lost zufällig', () => {
    const team = people('p', 6);
    const firstGroups = new Set<string>();
    for (let seed = 0; seed < 30; seed++) {
      const result = allocate(team, 2, seed);
      firstGroups.add(
        (result.groups[0]?.members ?? [])
          .map((m) => m.memberId)
          .sort()
          .join(),
      );
    }
    expect(firstGroups.size).toBeGreaterThan(5);
  });

  it('kommt mit weniger Personen als Gruppen zurecht', () => {
    const result = allocate([person('a')], 3);
    expect(result.groups.map((group) => group.members.length).sort()).toEqual([0, 0, 1]);
  });

  it('prüft die Gruppenanzahl', () => {
    expect(() => allocate([], 1)).toThrow();
    expect(() => allocate([], 5)).toThrow();
  });
});

describe('groupSummary', () => {
  it('zählt alle Qualifikationen inklusive eingeschlossener', () => {
    const team = [person('a', 'ZF'), person('b', 'GF AGT')];
    const summary = groupSummary(
      { members: team.map((p) => ({ memberId: p.memberId, origin: 'drawn' })), leaderId: null },
      indexParticipants(team),
    );
    expect(QUALIFICATIONS.map((q) => summary[q])).toEqual([1, 2, 0, 2, 1]);
  });
});

describe('swapGroupMembers', () => {
  const team = people('p', 4);
  const byId = indexParticipants(team);
  const random = createSeededRandom(1);
  const result = allocate(team, 2, 3);
  const [first, second] = result.groups;
  const a = first?.members[0]?.memberId as string;
  const b = second?.members[0]?.memberId as string;

  it('tauscht zwei Personen zwischen Gruppen', () => {
    const swapped = swapGroupMembers(result, a, b, byId, random);
    expect(swapped.groups[0]?.members[0]).toEqual({ memberId: b, origin: 'manual' });
    expect(swapped.groups[1]?.members[0]).toEqual({ memberId: a, origin: 'manual' });
  });

  it('ändert nichts innerhalb derselben Gruppe', () => {
    const c = first?.members[1]?.memberId as string;
    expect(swapGroupMembers(result, a, c, byId, random)).toBe(result);
  });

  it('wirft bei unbekannten Personen', () => {
    expect(() => swapGroupMembers(result, a, 'nobody', byId, random)).toThrow();
  });
});

describe('Verantwortliche je Gruppe', () => {
  const team = [...people('gf', 2, 'GF'), person('zf', 'ZF'), ...people('m', 6)];
  const byId = indexParticipants(team);

  it('meldet eine Gruppe ohne Führungskraft', () => {
    // Drei Führungskräfte auf vier Gruppen: eine Gruppe bleibt ohne.
    const result = allocate(team, 4);
    expect(result.groups.filter((group) => group.leaderId === null)).toHaveLength(1);
    expect(groupNotices(result, byId)).toHaveLength(1);
    expect(groupNotices(result, byId)[0]?.message).toMatch(/keine Führungskraft/);
  });

  it('jede Gruppe bekommt eine Führungskraft (GF/ZF) aus ihren Mitgliedern', () => {
    for (let seed = 0; seed < 20; seed++) {
      const result = allocate(team, 3, seed);
      for (const group of result.groups) {
        expect(group.members.map((m) => m.memberId)).toContain(group.leaderId);
        expect(isLeader(byId.get(group.leaderId as string))).toBe(true);
      }
      expect(groupNotices(result, byId)).toEqual([]);
    }
  });

  it('lost neu aus, wenn die verantwortliche Person weggetauscht wird', () => {
    const result = allocate(team, 3, 4);
    const [first, second] = result.groups;
    const leader = first?.leaderId as string;
    const other = second?.members.find((m) => !isLeader(byId.get(m.memberId)))?.memberId as string;
    const swapped = swapGroupMembers(result, leader, other, byId, createSeededRandom(1));
    // Die Gruppe hat nach dem Tausch keine Führungskraft mehr: Hinweis.
    expect(swapped.groups[0]?.leaderId).toBeNull();
    expect(swapped.groups[1]?.leaderId).toBe(second?.leaderId);
    expect(groupNotices(swapped, byId)).toEqual([
      {
        level: 'warning',
        message: 'Gruppe 1: keine Führungskraft (GF/ZF) als Verantwortliche(r).',
      },
    ]);
  });

  it('wählt bei mehreren Führungskräften in der Gruppe eine andere aus', () => {
    const result: GroupResult = {
      mode: 'groups',
      groups: [
        {
          members: [
            { memberId: 'gf1', origin: 'drawn' },
            { memberId: 'gf2', origin: 'drawn' },
          ],
          leaderId: 'gf1',
        },
        {
          members: [
            { memberId: 'm1', origin: 'drawn' },
            { memberId: 'zf', origin: 'drawn' },
          ],
          leaderId: 'zf',
        },
      ],
    };
    const swapped = swapGroupMembers(result, 'gf1', 'm1', byId, createSeededRandom(1));
    expect(swapped.groups[0]?.leaderId).toBe('gf2');
    expect(swapped.groups[1]?.leaderId).toBe('zf');
  });

  it('lässt sich händisch setzen, auch ohne GF (mit Hinweis)', () => {
    const result = allocate(team, 3, 2);
    const member = result.groups[1]?.members.find((m) => !isLeader(byId.get(m.memberId)));
    const changed = setGroupLeader(result, member?.memberId as string);
    expect(changed.groups[1]?.leaderId).toBe(member?.memberId);
    expect(groupNotices(changed, byId)).toEqual([
      {
        level: 'warning',
        message: `${member?.memberId} ist verantwortlich für Gruppe 2, hat aber kein GF.`,
      },
    ]);
    expect(() => setGroupLeader(result, 'nobody')).toThrow();
  });
});

describe('sortGroupMembers', () => {
  it('zeigt die verantwortliche Person zuerst, dann alle alphabetisch', () => {
    const participants = indexParticipants([
      person('Bert', 'GF'),
      person('Anna', 'GF'),
      person('Zora', 'ZF'),
      person('Carl'),
      person('Alma', 'MA'),
    ]);
    const group = {
      members: ['Carl', 'Alma', 'Bert', 'Zora', 'Anna'].map((memberId) => ({
        memberId,
        origin: 'drawn' as const,
      })),
      leaderId: 'Bert',
    };
    expect(sortGroupMembers(group, participants).map((member) => member.memberId)).toEqual([
      'Bert',
      'Alma',
      'Anna',
      'Carl',
      'Zora',
    ]);
  });
});
