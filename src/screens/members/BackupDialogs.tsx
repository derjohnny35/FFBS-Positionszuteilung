import { useState } from 'react';
import {
  backupFileName,
  createBackup,
  MIN_PASSWORD_LENGTH,
  readBackup,
} from '../../backup/backupFile';
import { Button } from '../../components/Button';
import { Banner } from '../../components/Controls';
import { Dialog, Field, FieldError } from '../../components/Dialog';
import type { Member } from '../../domain/members';
import { readFileAsText, saveFile } from '../../lib/files';
import styles from '../MembersScreen.module.css';

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unbekannter Fehler';
}

export interface ExportBackupDialogProps {
  readonly members: readonly Member[];
  readonly onExported: (at: Date) => void;
  readonly onClose: () => void;
}

/** Fragt ein Passwort ab und gibt die verschlüsselte Backup-Datei aus. */
export function ExportBackupDialog({ members, onExported, onClose }: ExportBackupDialogProps) {
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const exportBackup = async () => {
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Das Passwort muss mindestens ${MIN_PASSWORD_LENGTH} Zeichen haben.`);
      return;
    }
    if (password !== repeat) {
      setError('Die Passwörter stimmen nicht überein.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const now = new Date();
      const content = await createBackup(members, password, now);
      const saved = await saveFile(backupFileName(now), content, 'application/json');
      if (saved) onExported(now);
      else setBusy(false);
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title="Verschlüsseltes Backup exportieren"
      icon="lock"
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>Abbrechen</Button>
          <Button variant="primary" disabled={busy} onClick={() => void exportBackup()}>
            {busy ? 'Wird verschlüsselt …' : 'Exportieren'}
          </Button>
        </>
      }
    >
      <p>
        Die Datei enthält alle {members.length} Mitglieder mit Qualifikationen. Ohne das Passwort
        lässt sie sich nicht öffnen – bitte gut aufbewahren. Ablage auf dem iPad oder im
        Feuerwehr-OneDrive.
      </p>
      <Field
        label="Passwort"
        type="password"
        autoComplete="new-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      <Field
        label="Passwort wiederholen"
        type="password"
        autoComplete="new-password"
        value={repeat}
        onChange={(event) => setRepeat(event.target.value)}
      />
      {error && <FieldError>{error}</FieldError>}
    </Dialog>
  );
}

export interface ImportBackupDialogProps {
  readonly currentCount: number;
  readonly onRestore: (members: Member[]) => void;
  readonly onClose: () => void;
}

/** Liest eine Backup-Datei und ersetzt nach Rückfrage alle Stammdaten. */
export function ImportBackupDialog({ currentCount, onRestore, onClose }: ImportBackupDialogProps) {
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState<Member[] | null>(null);

  const open = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      setLoaded(await readBackup(await readFileAsText(file), password));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  if (loaded) {
    return (
      <Dialog
        title="Backup wiederherstellen?"
        icon="warning"
        onClose={onClose}
        actions={
          <>
            <Button onClick={onClose}>Abbrechen</Button>
            <Button variant="primary" onClick={() => onRestore(loaded)}>
              Wiederherstellen
            </Button>
          </>
        }
      >
        <p>
          Das Backup enthält {loaded.length} Mitglieder. Die aktuellen {currentCount} Mitglieder
          werden dadurch ersetzt, und die laufende Übung wird zurückgesetzt.
        </p>
      </Dialog>
    );
  }

  return (
    <Dialog
      title="Backup laden"
      icon="lock"
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>Abbrechen</Button>
          <Button
            variant="primary"
            disabled={!file || password === '' || busy}
            onClick={() => void open()}
          >
            {busy ? 'Wird entschlüsselt …' : 'Öffnen'}
          </Button>
        </>
      }
    >
      <label className={styles.muted}>
        Backup-Datei
        <br />
        <input
          className={styles.fileInput}
          type="file"
          accept=".json,application/json"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
      </label>
      <Field
        label="Passwort"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      {error && <FieldError>{error}</FieldError>}
      <Banner tone="info">Die Stammdaten werden erst nach einer weiteren Rückfrage ersetzt.</Banner>
    </Dialog>
  );
}
