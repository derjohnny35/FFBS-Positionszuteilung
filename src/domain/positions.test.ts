import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MATRIX,
  isAgtRequired,
  missingQualifications,
  relaxedRequirements,
  setAgtRequired,
  setRequirement,
} from './positions';

const allRules = { truppmannOnTf: true, nonAgtOnAgt: true };
const noRules = { truppmannOnTf: false, nonAgtOnAgt: false };

describe('Positions-Matrix', () => {
  it('Standard: Angriffs- und Wassertrupp brauchen AGT', () => {
    expect(isAgtRequired(DEFAULT_MATRIX, 'attackTeam')).toBe(true);
    expect(isAgtRequired(DEFAULT_MATRIX, 'waterTeam')).toBe(true);
    expect(DEFAULT_MATRIX.WTF).toEqual(['TF', 'AGT']);
    expect(DEFAULT_MATRIX.WTM).toEqual(['AGT']);
  });

  it('Schnellschalter setzt AGT auf beide Trupp-Positionen', () => {
    const off = setAgtRequired(DEFAULT_MATRIX, 'waterTeam', false);
    expect(off.WTF).toEqual(['TF']);
    expect(off.WTM).toEqual([]);
    expect(isAgtRequired(off, 'waterTeam')).toBe(false);
    expect(setAgtRequired(off, 'waterTeam', true)).toEqual(DEFAULT_MATRIX);
  });

  it('setRequirement fügt nichts doppelt hinzu', () => {
    const matrix = setRequirement(DEFAULT_MATRIX, 'ATF', 'AGT', true);
    expect(matrix.ATF).toEqual(['TF', 'AGT']);
  });

  it('ermittelt fehlende Qualifikationen', () => {
    expect(missingQualifications(new Set(['TF']), ['TF', 'AGT'])).toEqual(['AGT']);
  });
});

describe('Notbesetzung', () => {
  it('lockert TF und AGT nur, wenn erlaubt', () => {
    expect(relaxedRequirements(['TF', 'AGT'], allRules)).toEqual([]);
    expect(relaxedRequirements(['TF', 'AGT'], { ...noRules, truppmannOnTf: true })).toEqual([
      'AGT',
    ]);
    expect(relaxedRequirements(['TF', 'AGT'], { ...noRules, nonAgtOnAgt: true })).toEqual(['TF']);
    expect(relaxedRequirements(['TF'], noRules)).toBeNull();
  });

  it('gibt es nie für GF oder MA', () => {
    expect(relaxedRequirements(['GF'], allRules)).toBeNull();
    expect(relaxedRequirements(['MA'], allRules)).toBeNull();
    expect(relaxedRequirements(['GF', 'TF'], allRules)).toBeNull();
  });

  it('ist für Positionen ohne Anforderungen nicht nötig', () => {
    expect(relaxedRequirements([], allRules)).toBeNull();
  });
});
