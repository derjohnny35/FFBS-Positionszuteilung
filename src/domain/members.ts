import { sortQualifications, type Qualification } from './qualifications';

/** Stammdaten eines Mitglieds. Laut Datenschutzkonzept nur Name und Qualifikationen. */
export interface Member {
  readonly id: string;
  readonly name: string;
  readonly qualifications: readonly Qualification[];
  /** Inaktive Mitglieder werden in der Anwesenheit standardmäßig ausgeblendet. */
  readonly inactive: boolean;
}

/** Entfernt überflüssige Leerzeichen. */
export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

export function createId(): string {
  return crypto.randomUUID();
}

export function createMember(
  name: string,
  qualifications: Iterable<Qualification>,
  id: string = createId(),
  inactive = false,
): Member {
  const normalized = normalizeName(name);
  if (normalized === '') throw new Error('Der Name darf nicht leer sein.');
  return { id, name: normalized, qualifications: sortQualifications(qualifications), inactive };
}

/** Vergleich für die alphabetische Sortierung nach Namen (deutsche Sortierregeln). */
export function compareMembersByName(a: Pick<Member, 'name'>, b: Pick<Member, 'name'>): number {
  return a.name.localeCompare(b.name, 'de', { sensitivity: 'base' });
}

/** Schlüssel, unter dem zwei Namen als dieselbe Person gelten (Groß-/Kleinschreibung egal). */
export function nameKey(name: string): string {
  return normalizeName(name).toLocaleLowerCase('de');
}
