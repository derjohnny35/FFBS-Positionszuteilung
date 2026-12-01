import { describe, expect, it } from 'vitest';
import { parseMember } from './serialization';

describe('parseMember', () => {
  it('übernimmt das Inaktiv-Merkmal', () => {
    expect(parseMember({ id: 'a', name: 'Anna', qualifications: ['GF'], inactive: true })).toEqual({
      id: 'a',
      name: 'Anna',
      qualifications: ['GF'],
      inactive: true,
    });
  });

  it('behandelt ältere Daten ohne Merkmal als aktiv', () => {
    expect(parseMember({ id: 'a', name: 'Anna', qualifications: [] }).inactive).toBe(false);
  });

  it('lehnt ungültige Werte ab', () => {
    expect(() =>
      parseMember({ id: 'a', name: 'Anna', qualifications: [], inactive: 'ja' }),
    ).toThrow();
  });
});
