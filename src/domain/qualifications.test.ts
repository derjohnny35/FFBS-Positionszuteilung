import { describe, expect, it } from 'vitest';
import {
  effectiveQualifications,
  formatQualificationList,
  isQualification,
  sortQualifications,
  withImpliedQualifications,
  withoutImpliedQualifications,
} from './qualifications';

describe('Qualifikationen', () => {
  it('ZF schließt GF und TF ein, GF schließt TF ein', () => {
    expect(sortQualifications(withImpliedQualifications(['ZF']))).toEqual(['ZF', 'GF', 'TF']);
    expect(sortQualifications(withImpliedQualifications(['GF', 'AGT']))).toEqual([
      'GF',
      'TF',
      'AGT',
    ]);
  });

  it('zeigt nur die höchste Führungsqualifikation an', () => {
    expect(withoutImpliedQualifications(['ZF', 'GF', 'TF', 'AGT'])).toEqual(['ZF', 'AGT']);
    expect(withoutImpliedQualifications(['GF', 'TF', 'MA'])).toEqual(['GF', 'MA']);
    expect(withoutImpliedQualifications(['TF', 'AGT'])).toEqual(['TF', 'AGT']);
    expect(withoutImpliedQualifications([])).toEqual([]);
  });

  it('heute abgeschaltete Qualifikationen werden entfernt', () => {
    expect([...effectiveQualifications(['TF', 'AGT'], ['AGT'])]).toEqual(['TF']);
  });

  it('eine abgeschaltete GF bleibt auch bei einem ZF abgeschaltet', () => {
    expect(sortQualifications(effectiveQualifications(['ZF'], ['GF']))).toEqual(['ZF', 'TF']);
  });

  it('heute zusätzliche Qualifikationen zählen mit, eingeschlossene auch', () => {
    expect([...effectiveQualifications(['TF'], [], ['MA'])].sort()).toEqual(['MA', 'TF']);
    expect(sortQualifications(effectiveQualifications([], [], ['ZF']))).toEqual(['ZF', 'GF', 'TF']);
  });

  it('ein abgeschalteter ZF schließt heute kein GF ein', () => {
    expect([...effectiveQualifications(['ZF', 'TF'], ['ZF'])]).toEqual(['TF']);
    expect(sortQualifications(effectiveQualifications(['ZF', 'GF'], ['ZF']))).toEqual(['GF', 'TF']);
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
