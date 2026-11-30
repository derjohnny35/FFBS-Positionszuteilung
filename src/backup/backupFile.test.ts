// @vitest-environment node
// Web Crypto (crypto.subtle) steht in Node vollständig zur Verfügung.
import { describe, expect, it } from 'vitest';
import { createMember } from '../domain/members';
import { backupFileName, BackupFormatError, createBackup, readBackup } from './backupFile';
import { WrongPasswordError } from './encryption';

// Wenige Iterationen, damit die Tests schnell laufen. Die App nutzt den Standardwert.
const ITERATIONS = 1_000;
const members = [createMember('Anna Becker', ['GF', 'TF'], 'a'), createMember('Lea', [], 'b')];
const now = new Date('2026-12-01T10:00:00Z');

describe('Backup', () => {
  it('stellt verschlüsselte Stammdaten mit dem richtigen Passwort wieder her', async () => {
    const file = await createBackup(members, 'geheim123', now, ITERATIONS);
    expect(file).not.toContain('Anna');
    await expect(readBackup(file, 'geheim123')).resolves.toEqual(members);
  });

  it('lehnt ein falsches Passwort ab', async () => {
    const file = await createBackup(members, 'geheim123', now, ITERATIONS);
    await expect(readBackup(file, 'falsch123')).rejects.toBeInstanceOf(WrongPasswordError);
  });

  it('erkennt veränderte Dateien', async () => {
    const file = JSON.parse(await createBackup(members, 'geheim123', now, ITERATIONS)) as {
      data: string;
    };
    const replacement = file.data.startsWith('A') ? 'B' : 'A';
    const tampered = { ...file, data: `${replacement}${file.data.slice(1)}` };
    await expect(readBackup(JSON.stringify(tampered), 'geheim123')).rejects.toBeInstanceOf(
      WrongPasswordError,
    );
  });

  it('verlangt ein Passwort mit Mindestlänge', async () => {
    await expect(createBackup(members, 'kurz', now, ITERATIONS)).rejects.toThrow(/mindestens/);
  });

  it('lehnt fremde Dateien ab', async () => {
    await expect(readBackup('kein json', 'geheim123')).rejects.toBeInstanceOf(BackupFormatError);
    await expect(readBackup('{"format":"anderes"}', 'geheim123')).rejects.toBeInstanceOf(
      BackupFormatError,
    );
    await expect(
      readBackup('{"format":"ffbs-positionen-backup","version":1}', 'geheim123'),
    ).rejects.toBeInstanceOf(BackupFormatError);
  });

  it('lehnt Backups einer neueren Version ab', async () => {
    const file = JSON.parse(await createBackup(members, 'geheim123', now, ITERATIONS)) as object;
    await expect(readBackup(JSON.stringify({ ...file, version: 2 }), 'geheim123')).rejects.toThrow(
      /neueren Version/,
    );
  });

  it('erzeugt einen Dateinamen mit Datum', () => {
    expect(backupFileName(new Date(2026, 11, 1))).toBe('positionen-backup-2026-12-01.json');
  });
});
