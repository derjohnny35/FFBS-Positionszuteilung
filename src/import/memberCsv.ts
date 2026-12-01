import { createMember, nameKey, normalizeName, type Member } from '../domain/members';
import {
  isQualification,
  QUALIFICATION_LABELS,
  QUALIFICATIONS,
  sortQualifications,
  type Qualification,
} from '../domain/qualifications';
import { parseCsv } from './csv';

export interface ImportedMember {
  readonly name: string;
  readonly qualifications: readonly Qualification[];
}

export interface ImportProblem {
  /** Nummer der Datenzeile (1 = erste Zeile nach der Kopfzeile). */
  readonly row: number;
  readonly message: string;
}

export interface CsvImport {
  readonly members: readonly ImportedMember[];
  readonly problems: readonly ImportProblem[];
}

const NAME_HEADERS = ['name', 'mitglied', 'person'];
const FIRST_NAME_HEADERS = ['vorname'];
const LAST_NAME_HEADERS = ['nachname', 'familienname'];
const LIST_HEADERS = [
  'qualifikationen',
  'qualifikation',
  'ausbildung',
  'ausbildungen',
  'lehrgänge',
];
const TRUE_VALUES = ['x', 'ja', 'j', '1', 'true', 'wahr', 'yes', '✓', '✔'];
const FALSE_VALUES = ['', 'nein', 'n', '0', 'false', 'falsch', 'no', '-'];

function normalizeHeader(header: string): string {
  return header.trim().toLocaleLowerCase('de');
}

/** Erkennt eine Qualifikation am Kürzel („AGT“) oder an der Bezeichnung („Maschinist“). */
function toQualification(text: string): Qualification | null {
  const upper = text.trim().toUpperCase();
  if (isQualification(upper)) return upper;
  const lower = text.trim().toLocaleLowerCase('de');
  return (
    QUALIFICATIONS.find((q) => QUALIFICATION_LABELS[q].toLocaleLowerCase('de') === lower) ?? null
  );
}

interface Columns {
  readonly name: number;
  readonly firstName: number;
  readonly lastName: number;
  readonly list: number;
  readonly flags: readonly { readonly index: number; readonly qualification: Qualification }[];
}

function findColumns(header: readonly string[]): Columns {
  const normalized = header.map(normalizeHeader);
  const indexOf = (names: readonly string[]) => normalized.findIndex((h) => names.includes(h));
  return {
    name: indexOf(NAME_HEADERS),
    firstName: indexOf(FIRST_NAME_HEADERS),
    lastName: indexOf(LAST_NAME_HEADERS),
    list: indexOf(LIST_HEADERS),
    flags: header.flatMap((title, index) => {
      const qualification = toQualification(title);
      return qualification ? [{ index, qualification }] : [];
    }),
  };
}

/**
 * Liest eine Mitgliederliste. Erkannte Spalten:
 * - „Name“ oder „Vorname“ + „Nachname“
 * - je Qualifikation eine Spalte („ZF“, „GF“, „MA“, „TF“, „AGT“ oder die ausgeschriebene
 *   Bezeichnung) mit „x“/„ja“/„1“ für vorhanden, oder
 * - eine Spalte „Qualifikationen“ mit einer Liste wie „GF TF AGT“.
 */
export function parseMemberCsv(text: string): CsvImport {
  let rows: string[][];
  try {
    rows = parseCsv(text);
  } catch (error) {
    return { members: [], problems: [{ row: 0, message: (error as Error).message }] };
  }
  const [header, ...data] = rows;
  if (!header) return { members: [], problems: [{ row: 0, message: 'Die Datei ist leer.' }] };

  const columns = findColumns(header);
  const hasName = columns.name !== -1 || columns.firstName !== -1 || columns.lastName !== -1;
  if (!hasName) {
    return {
      members: [],
      problems: [{ row: 0, message: 'Keine Spalte „Name“ (oder „Vorname“/„Nachname“) gefunden.' }],
    };
  }

  const members: ImportedMember[] = [];
  const problems: ImportProblem[] = [];
  const seen = new Set<string>();

  data.forEach((cells, index) => {
    const row = index + 1;
    const cell = (column: number) => (column === -1 ? '' : (cells[column] ?? ''));
    const name = normalizeName(
      columns.name !== -1
        ? cell(columns.name)
        : `${cell(columns.firstName)} ${cell(columns.lastName)}`,
    );
    if (name === '') {
      problems.push({ row, message: 'Name fehlt – Zeile übersprungen.' });
      return;
    }
    if (seen.has(nameKey(name))) {
      problems.push({ row, message: `${name} kommt mehrfach vor – Zeile übersprungen.` });
      return;
    }

    const qualifications = new Set<Qualification>();
    let valid = true;
    for (const { index: column, qualification } of columns.flags) {
      const value = cell(column).toLocaleLowerCase('de');
      if (TRUE_VALUES.includes(value)) qualifications.add(qualification);
      else if (!FALSE_VALUES.includes(value)) {
        problems.push({
          row,
          message: `${name}: unklarer Wert „${cell(column)}“ in Spalte ${qualification}.`,
        });
        valid = false;
      }
    }
    if (columns.list !== -1) {
      for (const token of cell(columns.list)
        .split(/[\s,;|/+]+/)
        .filter(Boolean)) {
        const qualification = toQualification(token);
        if (qualification) qualifications.add(qualification);
        else {
          problems.push({ row, message: `${name}: unbekannte Qualifikation „${token}“.` });
          valid = false;
        }
      }
    }
    if (!valid) return;

    seen.add(nameKey(name));
    members.push({ name, qualifications: sortQualifications(qualifications) });
  });

  return { members, problems };
}

export interface ImportPlan {
  /** Neue Mitglieder. */
  readonly added: readonly Member[];
  /** Bestehende Mitglieder mit geänderten Qualifikationen (neuer Stand). */
  readonly updated: readonly Member[];
  /** Anzahl unveränderter Mitglieder. */
  readonly unchanged: number;
}

/**
 * Gleicht importierte Mitglieder über den Namen (ohne Groß-/Kleinschreibung) mit den
 * Stammdaten ab. Die Qualifikationen aus der Datei ersetzen die bisherigen.
 * Mitglieder, die in der Datei fehlen, bleiben unverändert erhalten.
 */
export function planMemberImport(
  existing: readonly Member[],
  imported: readonly ImportedMember[],
  createId?: () => string,
): ImportPlan {
  const byName = new Map(existing.map((member) => [nameKey(member.name), member]));
  const added: Member[] = [];
  const updated: Member[] = [];
  let unchanged = 0;
  for (const entry of imported) {
    const current = byName.get(nameKey(entry.name));
    if (!current) {
      added.push(createMember(entry.name, entry.qualifications, createId?.()));
      continue;
    }
    const same =
      sortQualifications(current.qualifications).join() ===
      sortQualifications(entry.qualifications).join();
    if (same) unchanged++;
    else
      updated.push(createMember(current.name, entry.qualifications, current.id, current.inactive));
  }
  return { added, updated, unchanged };
}
