import { describe, expect, it } from 'vitest';
import { createMember } from './members';
import {
  buildParticipants,
  isNoChange,
  NO_CHANGE,
  qualificationsForToday,
  todayChange,
} from './participants';

describe('Qualifikationen für heute', () => {
  it('leitet die Abweichung von den Stammdaten ab', () => {
    expect(todayChange(['GF', 'AGT'], ['GF', 'MA'])).toEqual({ added: ['MA'], removed: ['AGT'] });
    expect(todayChange(['TF'], ['TF'])).toEqual(NO_CHANGE);
    expect(isNoChange(todayChange(['TF'], ['TF']))).toBe(true);
  });

  it('wendet die Abweichung auf die Stammdaten an', () => {
    expect(qualificationsForToday(['GF', 'AGT'], { added: ['MA'], removed: ['AGT'] })).toEqual([
      'GF',
      'MA',
    ]);
    expect(qualificationsForToday(['TF'])).toEqual(['TF']);
  });

  it('berücksichtigt die Abweichung in der Teilnehmerliste', () => {
    const members = [createMember('Anna', ['TF', 'AGT'], 'a'), createMember('Ben', [], 'b')];
    const participants = buildParticipants(members, ['a', 'b'], {
      a: { added: ['MA'], removed: ['AGT'] },
    });
    expect([...(participants[0]?.qualifications ?? [])].sort()).toEqual(['MA', 'TF']);
    expect([...(participants[1]?.qualifications ?? [])]).toEqual([]);
  });
});
