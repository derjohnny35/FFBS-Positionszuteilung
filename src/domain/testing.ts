/* Hilfsfunktionen für Tests der Domänenlogik. */
import type { Participant } from './participants';
import { effectiveQualifications, type Qualification } from './qualifications';

/** Teilnehmer mit Id = Name; Qualifikationen als Leerzeichen-getrennte Liste („GF TF AGT“). */
export function person(name: string, qualifications = ''): Participant {
  const list = qualifications.split(' ').filter(Boolean) as Qualification[];
  return { memberId: name, name, qualifications: effectiveQualifications(list) };
}

/** Mehrere gleichartige Teilnehmer: prefix1, prefix2, … */
export function people(prefix: string, count: number, qualifications = ''): Participant[] {
  return Array.from({ length: count }, (_, index) =>
    person(`${prefix}${index + 1}`, qualifications),
  );
}
