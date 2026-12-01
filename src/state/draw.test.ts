import { describe, expect, it } from 'vitest';
import { createMember } from '../domain/members';
import { createSeededRandom } from '../domain/random';
import { createInitialState, type AppState } from './appState';
import { drawAllocation, selectParticipants } from './draw';

function stateWith(mode: 'vehicles' | 'groups'): AppState {
  const initial = createInitialState();
  const members = [
    createMember('Anna', ['GF', 'AGT'], 'a'),
    createMember('Ben', ['MA'], 'b'),
    createMember('Carl', [], 'c'),
  ];
  return {
    ...initial,
    members,
    session: {
      ...initial.session,
      presentIds: ['a', 'b'],
      qualificationsToday: { a: { added: [], removed: ['AGT'] } },
      config: { ...initial.session.config, mode, groupCount: 2 },
    },
  };
}

describe('drawAllocation', () => {
  it('berücksichtigt nur Anwesende mit heutiger Tauglichkeit', () => {
    const participants = selectParticipants(stateWith('vehicles'));
    expect(participants.map((p) => [p.memberId, [...p.qualifications]])).toEqual([
      ['a', ['GF', 'TF']],
      ['b', ['MA']],
    ]);
  });

  it('lost im Fahrzeug-Modus Positionen', () => {
    const result = drawAllocation(stateWith('vehicles'), createSeededRandom(1));
    expect(result.mode).toBe('vehicles');
  });

  it('lost im Gruppen-Modus Gruppen', () => {
    const result = drawAllocation(stateWith('groups'), createSeededRandom(1));
    expect(result.mode).toBe('groups');
    if (result.mode === 'groups') expect(result.groups).toHaveLength(2);
  });
});
