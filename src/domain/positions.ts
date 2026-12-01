import type { Qualification } from './qualifications';

/**
 * Positionsarten. Jede Position auf einem Fahrzeug gehört zu genau einer Art;
 * die Anforderungen (Positions-Matrix) werden je Art festgelegt.
 */
export const POSITION_TYPES = [
  'GF',
  'MA',
  'ME',
  'ATF',
  'ATM',
  'WTF',
  'WTM',
  'STF',
  'STM',
  'TRF',
  'TRM',
  'FA',
  'MF',
] as const;

export type PositionType = (typeof POSITION_TYPES)[number];

export interface PositionTypeInfo {
  /** Bezeichnung in der Positions-Matrix. */
  readonly label: string;
  /**
   * Wichtigkeit (kleiner = wichtiger). Bei Personalmangel werden wichtigere Positionen
   * zuerst besetzt.
   */
  readonly importance: number;
}

export const POSITION_TYPE_INFO: Readonly<Record<PositionType, PositionTypeInfo>> = {
  GF: { label: 'Gruppenführer (Einheitsführer)', importance: 0 },
  MA: { label: 'Maschinist', importance: 1 },
  ATF: { label: 'Angriffstrupp-Führer', importance: 2 },
  ATM: { label: 'Angriffstrupp-Mann', importance: 3 },
  TRF: { label: 'Truppführer (GW-T)', importance: 2 },
  TRM: { label: 'Truppmann (GW-T)', importance: 3 },
  WTF: { label: 'Wassertrupp-Führer', importance: 4 },
  WTM: { label: 'Wassertrupp-Mann', importance: 5 },
  STF: { label: 'Schlauchtrupp-Führer', importance: 6 },
  STM: { label: 'Schlauchtrupp-Mann', importance: 7 },
  ME: { label: 'Melder', importance: 8 },
  FA: { label: 'Maschinist (MTW)', importance: 9 },
  MF: { label: 'Truppmann (MTW)', importance: 10 },
};

/** Benötigte Qualifikationen je Positionsart. */
export type RequirementMatrix = Readonly<Record<PositionType, readonly Qualification[]>>;

/**
 * Standard-Matrix laut Funktionsumfang, Abschnitt 4 (Übung mit Atemschutz).
 * Seit dem ersten Feedback braucht standardmäßig auch der Wassertrupp AGT.
 */
export const DEFAULT_MATRIX: RequirementMatrix = {
  GF: ['GF'],
  MA: ['MA'],
  ME: [],
  ATF: ['TF', 'AGT'],
  ATM: ['AGT'],
  WTF: ['TF', 'AGT'],
  WTM: ['AGT'],
  STF: ['TF'],
  STM: [],
  TRF: ['TF'],
  TRM: [],
  FA: [],
  MF: [],
};

export function setRequirement(
  matrix: RequirementMatrix,
  type: PositionType,
  qualification: Qualification,
  required: boolean,
): RequirementMatrix {
  const current = matrix[type].filter((q) => q !== qualification);
  return { ...matrix, [type]: required ? [...current, qualification] : current };
}

/** Positionsarten, für die es einen Schnellschalter „braucht AGT“ gibt. */
export const AGT_SWITCHES = {
  attackTeam: ['ATF', 'ATM'],
  waterTeam: ['WTF', 'WTM'],
} as const satisfies Record<string, readonly PositionType[]>;

export type AgtSwitch = keyof typeof AGT_SWITCHES;

/** true, wenn alle Positionen des Schalters AGT verlangen. */
export function isAgtRequired(matrix: RequirementMatrix, agtSwitch: AgtSwitch): boolean {
  return AGT_SWITCHES[agtSwitch].every((type) => matrix[type].includes('AGT'));
}

export function setAgtRequired(
  matrix: RequirementMatrix,
  agtSwitch: AgtSwitch,
  required: boolean,
): RequirementMatrix {
  return AGT_SWITCHES[agtSwitch].reduce<RequirementMatrix>(
    (result, type) => setRequirement(result, type, 'AGT', required),
    matrix,
  );
}

/** Qualifikationen aus `required`, die in `available` fehlen. */
export function missingQualifications(
  available: ReadonlySet<Qualification>,
  required: readonly Qualification[],
): Qualification[] {
  return required.filter((qualification) => !available.has(qualification));
}

/** Regeln für die Notbesetzung (nur wenn eine Position sonst leer bliebe). */
export interface EmergencyRules {
  /** Ein Truppmann darf eine Position besetzen, die TF verlangt. */
  readonly truppmannOnTf: boolean;
  /** Eine Person ohne AGT darf eine Position besetzen, die AGT verlangt. */
  readonly nonAgtOnAgt: boolean;
}

/** Für diese Qualifikationen gibt es laut Treffen nie eine Notbesetzung. */
const NEVER_RELAXED: readonly Qualification[] = ['ZF', 'GF', 'MA'];

/**
 * Abgeschwächte Anforderungen für eine Notbesetzung oder `null`, wenn für diese Position
 * keine Notbesetzung erlaubt ist.
 */
export function relaxedRequirements(
  required: readonly Qualification[],
  rules: EmergencyRules,
): Qualification[] | null {
  if (required.some((qualification) => NEVER_RELAXED.includes(qualification))) return null;
  const relaxed = required.filter(
    (qualification) =>
      !(qualification === 'TF' && rules.truppmannOnTf) &&
      !(qualification === 'AGT' && rules.nonAgtOnAgt),
  );
  return relaxed.length < required.length ? relaxed : null;
}
