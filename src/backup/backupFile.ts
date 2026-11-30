import type { Member } from '../domain/members';
import { parseMembers } from '../domain/serialization';
import { expectNumber, expectRecord, ValidationError } from '../lib/validation';
import { decryptText, DEFAULT_ITERATIONS, encryptText, parseEncryptedData } from './encryption';

const FORMAT = 'ffbs-positionen-backup';
const VERSION = 1;

/** Mindestlänge des Backup-Passworts. */
export const MIN_PASSWORD_LENGTH = 8;

export class BackupFormatError extends Error {
  constructor(message = 'Die Datei ist kein gültiges Backup des Positions-Generators.') {
    super(message);
    this.name = 'BackupFormatError';
  }
}

/** Dateiname, z. B. „positionen-backup-2026-12-01.json“. */
export function backupFileName(now: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `positionen-backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

/** Erstellt den Inhalt einer verschlüsselten Backup-Datei mit allen Stammdaten. */
export async function createBackup(
  members: readonly Member[],
  password: string,
  now: Date,
  iterations: number = DEFAULT_ITERATIONS,
): Promise<string> {
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Das Passwort muss mindestens ${MIN_PASSWORD_LENGTH} Zeichen haben.`);
  }
  const payload = JSON.stringify({ createdAt: now.toISOString(), members });
  const encrypted = await encryptText(payload, password, iterations);
  return JSON.stringify({ format: FORMAT, version: VERSION, ...encrypted }, null, 2);
}

/** Liest eine Backup-Datei und gibt die Stammdaten zurück. */
export async function readBackup(content: string, password: string): Promise<Member[]> {
  let encrypted;
  try {
    const record = expectRecord(JSON.parse(content) as unknown, 'Backup');
    if (record.format !== FORMAT) throw new BackupFormatError();
    if (expectNumber(record.version, 'version') > VERSION) {
      throw new BackupFormatError('Das Backup stammt aus einer neueren Version der App.');
    }
    encrypted = parseEncryptedData(record);
  } catch (error) {
    if (error instanceof BackupFormatError) throw error;
    throw new BackupFormatError();
  }

  const plaintext = await decryptText(encrypted, password);
  try {
    const payload = expectRecord(JSON.parse(plaintext) as unknown, 'Inhalt');
    return parseMembers(payload.members);
  } catch (error) {
    const detail = error instanceof ValidationError ? ` (${error.message})` : '';
    throw new BackupFormatError(`Der Inhalt des Backups ist beschädigt${detail}.`);
  }
}
