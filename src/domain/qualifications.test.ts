import { describe, expect, it } from 'vitest';
import {
  effectiveQualifications,
  formatQualificationList,
  isQualification,
  sortQualifications,
  withImpliedQualifications,
} from './qualifications';

describe('Qualifikationen', () => {
  it('ZF schließt GF ein', () => {
    expect([...withImpliedQualifications(['ZF'])].sort()).toEqual(['GF', 'ZF']);
  });

  it('heute abgeschaltete Qualifikationen werden entfernt', () => {
    expect([...effectiveQualifications(['TF', 'AGT'], ['AGT'])]).toEqual(['TF']);
  });

  it('eine abgeschaltete GF bleibt auch bei einem ZF abgeschaltet', () => {
    expect([...effectiveQualifications(['ZF'], ['GF'])]).toEqual(['ZF']);
  });

  it('heute zusätzliche Qualifikationen zählen mit, eingeschlossene auch', () => {
    expect([...effectiveQualifications(['TF'], [], ['MA'])].sort()).toEqual(['MA', 'TF']);
    expect([...effectiveQualifications([], [], ['ZF'])].sort()).toEqual(['GF', 'ZF']);
  });

  it('ein abgeschalteter ZF schließt heute kein GF ein', () => {
    expect([...effectiveQualifications(['ZF', 'TF'], ['ZF'])]).toEqual(['TF']);
    expect([...effectiveQualifications(['ZF', 'GF'], ['ZF'])]).toEqual(['GF']);
  });

  it('sortiert in Anzeigereihenfolge ohne Duplikate', () => {
    expect(sortQualifications(['AGT', 'GF', 'AGT', 'ZF'])).toEqual(['ZF', 'GF', 'AGT']);
  });

  it('formatiert Listen lesbar', () => {
    expect(formatQualificationList([])).toBe('');
    expect(formatQualificationList(['AGT'])).toBe('AGT');
    expect(formatQualificationList(['AGT', 'TF'])).toBe('TF und AGT');
    expect(formatQualificationList(['AGT', 'TF', 'GF'])).toBe('GF, TF und AGT');
  });

  it('erkennt gültige Kürzel', () => {
    expect(isQualification('MA')).toBe(true);
    expect(isQualification('ma')).toBe(false);
    expect(isQualification('XY')).toBe(false);
  });
});
