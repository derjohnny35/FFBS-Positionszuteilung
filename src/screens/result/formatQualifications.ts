import { NO_CHANGE, type Participant, type TodayChange } from '../../domain/participants';
import { sortQualifications } from '../../domain/qualifications';

/**
 * Qualifikationen einer Person für die Einteilung, z. B. „TF AGT“ oder „TF · heute MA“.
 * Nur heute zusätzliche Qualifikationen werden mit „heute“ gekennzeichnet.
 */
export function formatQualifications(
  participant: Participant | undefined,
  change: TodayChange = NO_CHANGE,
): string {
  const all = sortQualifications(participant?.qualifications ?? []);
  const added = all.filter((q) => change.added.includes(q));
  const regular = all.filter((q) => !change.added.includes(q)).join(' ');
  if (added.length === 0) return regular;
  return [regular, `heute ${added.join(' ')}`].filter(Boolean).join(' · ');
}
