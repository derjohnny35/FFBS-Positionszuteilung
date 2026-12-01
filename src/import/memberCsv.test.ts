import { describe, expect, it } from 'vitest';
import { createMember } from '../domain/members';
import { parseCsv } from './csv';
import { parseMemberCsv, planMemberImport } from './memberCsv';

describe('parseCsv', () => {
  it('erkennt Semikolon, Komma und Tabulator', () => {
    expect(parseCsv('a;b\n1;2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
    expect(parseCsv('a,b\r\n1,2\r\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
    expect(parseCsv('a\tb\n1\t2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('versteht Anführungszeichen, BOM und leere Zeilen', () => {
    expect(parseCsv('﻿Name;Info\n"Becker; Anna";"sagt ""hallo"""\n\n')).toEqual([
      ['Name', 'Info'],
      ['Becker; Anna', 'sagt "hallo"'],
    ]);
  });

  it('meldet nicht geschlossene Anführungszeichen', () => {
    expect(() => parseCsv('"offen')).toThrow();
  });
});

describe('parseMemberCsv', () => {
  it('liest Qualifikationsspalten mit x/ja/1', () => {
    const csv = 'Name;ZF;GF;MA;TF;AGT\nAnna Becker;;x;;x;ja\nBen Richter;;1;X;;\n';
    expect(parseMemberCsv(csv)).toEqual({
      members: [
        { name: 'Anna Becker', qualifications: ['GF', 'TF', 'AGT'] },
        { name: 'Ben Richter', qualifications: ['GF', 'MA'] },
      ],
      problems: [],
    });
  });

  it('liest Vor- und Nachname und eine Qualifikationsliste', () => {
    const csv =
      'Nachname,Vorname,Qualifikationen\nBecker,Anna,"GF, TF AGT"\nKlein,Laura,Atemschutzgeräteträger';
    expect(parseMemberCsv(csv).members).toEqual([
      { name: 'Anna Becker', qualifications: ['GF', 'TF', 'AGT'] },
      { name: 'Laura Klein', qualifications: ['AGT'] },
    ]);
  });

  it('akzeptiert ausgeschriebene Spaltennamen', () => {
    const csv = 'Mitglied;Maschinist;Truppführer\nTim;ja;nein';
    expect(parseMemberCsv(csv).members).toEqual([{ name: 'Tim', qualifications: ['MA'] }]);
  });

  it('meldet Probleme und überspringt fehlerhafte Zeilen', () => {
    const csv = 'Name;AGT;Qualifikationen\n;x;\nAnna;vielleicht;\nBen;;XYZ\nCarl;;\ncarl;x;';
    const result = parseMemberCsv(csv);
    expect(result.members).toEqual([{ name: 'Carl', qualifications: [] }]);
    expect(result.problems.map((p) => p.row)).toEqual([1, 2, 3, 5]);
    expect(result.problems[1]?.message).toMatch(/unklarer Wert „vielleicht“/);
    expect(result.problems[2]?.message).toMatch(/unbekannte Qualifikation „XYZ“/);
    expect(result.problems[3]?.message).toMatch(/mehrfach/);
  });

  it('verlangt eine Namensspalte', () => {
    expect(parseMemberCsv('AGT;TF\nx;x').problems[0]?.message).toMatch(/Name/);
    expect(parseMemberCsv('').problems[0]?.message).toMatch(/leer/);
  });
});

describe('planMemberImport', () => {
  it('unterscheidet neue, geänderte und unveränderte Mitglieder', () => {
    const existing = [createMember('Anna Becker', ['GF'], 'a'), createMember('Ben', ['MA'], 'b')];
    let next = 0;
    const plan = planMemberImport(
      existing,
      [
        { name: 'anna  becker', qualifications: ['GF', 'TF'] },
        { name: 'Ben', qualifications: ['MA'] },
        { name: 'Carl', qualifications: [] },
      ],
      () => `neu${++next}`,
    );
    expect(plan.updated).toEqual([createMember('Anna Becker', ['GF', 'TF'], 'a')]);
    expect(plan.added).toEqual([createMember('Carl', [], 'neu1')]);
    expect(plan.unchanged).toBe(1);
  });

  it('behält das Inaktiv-Merkmal bei geänderten Mitgliedern', () => {
    const existing = [createMember('Anna', ['GF'], 'a', true)];
    const plan = planMemberImport(existing, [{ name: 'Anna', qualifications: ['TF'] }]);
    expect(plan.updated).toEqual([createMember('Anna', ['TF'], 'a', true)]);
  });
});
