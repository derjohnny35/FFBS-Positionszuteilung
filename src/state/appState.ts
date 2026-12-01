import { defaultExerciseConfig, type ExerciseConfig } from '../domain/exercise';
import type { Member } from '../domain/members';
import {
  isNoChange,
  todayChange,
  type QualificationsToday,
  type TodayChange,
} from '../domain/participants';
import { isQualification, type Qualification } from '../domain/qualifications';
import type { AllocationResult } from '../domain/result';
import { parseAllocationResult, parseMembers, repairExerciseConfig } from '../domain/serialization';
import { expectNumber, expectRecord, isRecord } from '../lib/validation';

export type Step = 'attendance' | 'exercise' | 'result';

/** Daten der laufenden Übung. Werden mit „Neue Übung“ verworfen. */
export interface Session {
  readonly step: Step;
  readonly presentIds: readonly string[];
  /** Für heute abweichende Qualifikationen (nicht tauglich bzw. zusätzlich zum Üben). */
  readonly qualificationsToday: QualificationsToday;
  readonly config: ExerciseConfig;
  readonly result: AllocationResult | null;
  /** Übernommene Einteilung (bleibt bis zur nächsten Losung angezeigt). */
  readonly resultConfirmed: boolean;
}

export interface BackupStatus {
  readonly lastBackupAt: string | null;
  /** Änderungen an den Stammdaten seit dem letzten Backup. */
  readonly changesSinceBackup: number;
}

export interface AppState {
  readonly members: readonly Member[];
  readonly backup: BackupStatus;
  readonly session: Session;
}

export const SCHEMA_VERSION = 1;

export function createSession(config: ExerciseConfig = defaultExerciseConfig()): Session {
  return {
    step: 'attendance',
    presentIds: [],
    qualificationsToday: {},
    config,
    result: null,
    resultConfirmed: false,
  };
}

export function createInitialState(): AppState {
  return {
    members: [],
    backup: { lastBackupAt: null, changesSinceBackup: 0 },
    session: createSession(),
  };
}

export function serializeState(state: AppState): string {
  return JSON.stringify({ schemaVersion: SCHEMA_VERSION, ...state });
}

/** Ein beschädigtes Ergebnis wird verworfen; es lässt sich jederzeit neu losen. */
function parseResultOrNull(value: unknown): AllocationResult | null {
  if (value === null || value === undefined) return null;
  try {
    return parseAllocationResult(value);
  } catch {
    return null;
  }
}

function qualificationList(value: unknown): Qualification[] {
  return Array.isArray(value)
    ? value.filter(
        (entry): entry is Qualification => typeof entry === 'string' && isQualification(entry),
      )
    : [];
}

/**
 * Liest die Abweichungen für heute. Ältere Daten speicherten nur abgeschaltete
 * Qualifikationen als `disabledToday` (memberId → Qualifikationen).
 */
function repairQualificationsToday(
  session: Record<string, unknown>,
  members: readonly Member[],
): QualificationsToday {
  const result: Record<string, TodayChange> = {};
  const stored = isRecord(session.qualificationsToday) ? session.qualificationsToday : {};
  const legacy = isRecord(session.disabledToday) ? session.disabledToday : {};
  for (const member of members) {
    const entry = stored[member.id];
    const removed = isRecord(entry)
      ? qualificationList(entry.removed)
      : qualificationList(legacy[member.id]);
    const added = isRecord(entry) ? qualificationList(entry.added) : [];
    const wanted = [...member.qualifications.filter((q) => !removed.includes(q)), ...added];
    const change = todayChange(member.qualifications, wanted);
    if (!isNoChange(change)) result[member.id] = change;
  }
  return result;
}

function repairSession(value: unknown, members: readonly Member[]): Session {
  if (!isRecord(value)) return createSession();
  const memberIds = new Set(members.map((member) => member.id));
  const step: Step =
    value.step === 'exercise' || value.step === 'result' ? value.step : 'attendance';
  const presentIds = Array.isArray(value.presentIds)
    ? [
        ...new Set(
          value.presentIds.filter(
            (id): id is string => typeof id === 'string' && memberIds.has(id),
          ),
        ),
      ]
    : [];

  const config = repairExerciseConfig(value.config);
  const present = new Set(presentIds);
  const cleanedConfig = {
    ...config,
    preAssignments: config.preAssignments.filter((pre) => present.has(pre.memberId)),
  };

  const result = parseResultOrNull(value.result);

  return {
    step: result === null && step === 'result' ? 'exercise' : step,
    presentIds,
    qualificationsToday: repairQualificationsToday(value, members),
    config: cleanedConfig,
    result,
    resultConfirmed: result !== null && value.resultConfirmed === true,
  };
}

/**
 * Liest gespeicherte Daten. Die Stammdaten werden streng geprüft (Fehler → Ausnahme, damit
 * nichts stillschweigend verloren geht); die Übungsdaten werden bei Bedarf repariert.
 */
export function parseState(json: string): AppState {
  const record = expectRecord(JSON.parse(json) as unknown, 'Gespeicherte Daten');
  const version = expectNumber(record.schemaVersion, 'schemaVersion');
  if (version > SCHEMA_VERSION) {
    throw new Error('Die gespeicherten Daten stammen aus einer neueren Version der App.');
  }
  const members = parseMembers(record.members);
  const backup = isRecord(record.backup) ? record.backup : {};
  return {
    members,
    backup: {
      lastBackupAt: typeof backup.lastBackupAt === 'string' ? backup.lastBackupAt : null,
      changesSinceBackup:
        typeof backup.changesSinceBackup === 'number' && backup.changesSinceBackup >= 0
          ? Math.floor(backup.changesSinceBackup)
          : 0,
    },
    session: repairSession(record.session, members),
  };
}
