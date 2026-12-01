import { describe, expect, it } from 'vitest';
import { person } from '../../domain/testing';
import { formatQualifications } from './formatQualifications';

describe('formatQualifications', () => {
  it('zeigt die Qualifikationen in Anzeigereihenfolge', () => {
    expect(formatQualifications(person('a', 'AGT TF'))).toBe('TF AGT');
    expect(formatQualifications(undefined)).toBe('');
  });

  it('kennzeichnet heute zusätzliche Qualifikationen', () => {
    expect(formatQualifications(person('a', 'TF MA'), { added: ['MA'], removed: [] })).toBe(
      'TF · heute MA',
    );
    expect(formatQualifications(person('a', 'AGT'), { added: ['AGT'], removed: [] })).toBe(
      'heute AGT',
    );
  });

  it('zeigt nur die höchste Führungsqualifikation', () => {
    expect(formatQualifications(person('a', 'ZF AGT'))).toBe('ZF AGT');
    expect(formatQualifications(person('a', 'GF TF MA'))).toBe('GF MA');
    expect(formatQualifications(person('a', 'TF GF'), { added: ['GF'], removed: [] })).toBe(
      'heute GF',
    );
  });
});
