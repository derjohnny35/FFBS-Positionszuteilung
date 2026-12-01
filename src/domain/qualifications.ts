/** Qualifikationen, die in den Stammdaten erfasst werden. Die Reihenfolge ist die Anzeigereihenfolge. */
export const QUALIFICATIONS = ['ZF', 'GF', 'MA', 'TF', 'AGT'] as const;

export type Qualification = (typeof QUALIFICATIONS)[number];

export const QUALIFICATION_LABELS: Readonly<Record<Qualification, string>> = {
  ZF: 'Zugführer',
  GF: 'Gruppenführer',
  MA: 'Maschinist',
  TF: 'Truppführer',
  AGT: 'Atemschutzgeräteträger',
};

/**
 * Qualifikationen, die eine andere automatisch einschließen (Führungslaufbahn):
 * ein Zugführer ist auch Gruppenführer, ein Gruppenführer auch Truppführer.
 */
const IMPLIED_QUALIFICATIONS: Readonly<Partial<Record<Qualification, readonly Qualification[]>>> = {
  ZF: ['GF'],
  GF: ['TF'],
};

export function isQualification(value: string): value is Qualification {
  return (QUALIFICATIONS as readonly string[]).includes(value);
}

/** Ergänzt alle Qualifikationen, die durch andere eingeschlossen sind (transitiv). */
export function withImpliedQualifications(
  qualifications: Iterable<Qualification>,
): Set<Qualification> {
  const result = new Set<Qualification>();
  const queue = [...qualifications];
  while (queue.length > 0) {
    const qualification = queue.pop() as Qualification;
    if (result.has(qualification)) continue;
    result.add(qualification);
    queue.push(...(IMPLIED_QUALIFICATIONS[qualification] ?? []));
  }
  return result;
}

/**
 * Qualifikationen, die eine Person heute einsetzen kann: eigene und heute zusätzliche plus
 * eingeschlossene, abzüglich der für heute abgeschalteten (z. B. „AGT heute nicht tauglich“).
 * Eine abgeschaltete Qualifikation schließt auch nichts mehr ein (ZF heute nicht → kein GF,
 * außer GF ist selbst erfasst).
 */
export function effectiveQualifications(
  own: Iterable<Qualification>,
  disabledToday: Iterable<Qualification> = [],
  addedToday: Iterable<Qualification> = [],
): Set<Qualification> {
  const disabled = new Set(disabledToday);
  const result = withImpliedQualifications([...own, ...addedToday].filter((q) => !disabled.has(q)));
  for (const qualification of disabled) result.delete(qualification);
  return result;
}

/**
 * Für die Anzeige: Qualifikationen, die durch eine andere angezeigte eingeschlossen sind,
 * werden weggelassen – bei einem Zugführer steht also nur „ZF“ statt „ZF GF TF“.
 */
export function withoutImpliedQualifications(
  qualifications: Iterable<Qualification>,
): Qualification[] {
  const list = sortQualifications(qualifications);
  return list.filter(
    (qualification) =>
      !list.some(
        (other) =>
          other !== qualification &&
          withImpliedQualifications(IMPLIED_QUALIFICATIONS[other] ?? []).has(qualification),
      ),
  );
}

/** Sortiert Qualifikationen in Anzeigereihenfolge und entfernt Duplikate. */
export function sortQualifications(qualifications: Iterable<Qualification>): Qualification[] {
  const set = new Set(qualifications);
  return QUALIFICATIONS.filter((qualification) => set.has(qualification));
}

/** „TF“, „TF und AGT“, „GF, TF und AGT“ */
export function formatQualificationList(qualifications: readonly Qualification[]): string {
  const sorted = sortQualifications(qualifications);
  if (sorted.length <= 1) return sorted.join('');
  return `${sorted.slice(0, -1).join(', ')} und ${sorted[sorted.length - 1]}`;
}
