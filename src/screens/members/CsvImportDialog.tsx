import { useState } from 'react';
import { Button } from '../../components/Button';
import { Banner } from '../../components/Controls';
import { Dialog, FieldError } from '../../components/Dialog';
import type { Member } from '../../domain/members';
import {
  parseMemberCsv,
  planMemberImport,
  type ImportPlan,
  type ImportProblem,
} from '../../import/memberCsv';
import { readFileAsText } from '../../lib/files';
import styles from '../MembersScreen.module.css';

export interface CsvImportDialogProps {
  readonly existing: readonly Member[];
  readonly onImport: (members: Member[]) => void;
  readonly onClose: () => void;
}

/** CSV-Datei wählen, Vorschau anzeigen, übernehmen. */
export function CsvImportDialog({ existing, onImport, onClose }: CsvImportDialogProps) {
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [problems, setProblems] = useState<readonly ImportProblem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = async (file: File | undefined) => {
    setPlan(null);
    setProblems([]);
    setError(null);
    if (!file) return;
    try {
      const parsed = parseMemberCsv(await readFileAsText(file));
      setProblems(parsed.problems);
      setPlan(planMemberImport(existing, parsed.members));
    } catch {
      setError('Die Datei konnte nicht gelesen werden.');
    }
  };

  const changes = plan ? [...plan.added, ...plan.updated] : [];

  return (
    <Dialog
      title="Mitglieder aus CSV importieren"
      wide
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>Abbrechen</Button>
          <Button
            variant="primary"
            disabled={changes.length === 0}
            onClick={() => onImport(changes)}
          >
            Übernehmen
          </Button>
        </>
      }
    >
      <p className={styles.muted}>
        Erwartet wird eine Spalte „Name“ (oder „Vorname“ und „Nachname“) sowie je Qualifikation eine
        Spalte ZF, GF, MA, TF, AGT mit „x“ – oder eine Spalte „Qualifikationen“ wie „GF TF AGT“.
        Bestehende Mitglieder werden über den Namen erkannt; ihre Qualifikationen werden aus der
        Datei übernommen. Niemand wird gelöscht.
      </p>
      <input
        className={styles.fileInput}
        type="file"
        accept=".csv,text/csv,text/plain"
        aria-label="CSV-Datei"
        onChange={(event) => void load(event.target.files?.[0])}
      />
      {error && <FieldError>{error}</FieldError>}
      {plan && (
        <Banner tone={changes.length > 0 ? 'info' : 'warning'}>
          {plan.added.length} neu, {plan.updated.length} geändert, {plan.unchanged} unverändert.
        </Banner>
      )}
      {problems.length > 0 && (
        <>
          <Banner tone="warning">
            {problems.length} {problems.length === 1 ? 'Zeile wird' : 'Zeilen werden'} nicht
            übernommen:
          </Banner>
          <ul className={styles.problems}>
            {problems.map((problem, index) => (
              <li key={index}>
                {problem.row > 0 ? `Zeile ${problem.row}: ` : ''}
                {problem.message}
              </li>
            ))}
          </ul>
        </>
      )}
    </Dialog>
  );
}
