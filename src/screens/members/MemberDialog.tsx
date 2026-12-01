import { useState } from 'react';
import { Button } from '../../components/Button';
import { Dialog, Field, FieldError } from '../../components/Dialog';
import { createMember, nameKey, normalizeName, type Member } from '../../domain/members';
import {
  QUALIFICATION_LABELS,
  QUALIFICATIONS,
  type Qualification,
} from '../../domain/qualifications';
import styles from '../MembersScreen.module.css';

export interface MemberDialogProps {
  /** Zu bearbeitendes Mitglied; ohne Angabe wird ein neues angelegt. */
  readonly member?: Member;
  readonly existing: readonly Member[];
  readonly onSave: (member: Member) => void;
  readonly onClose: () => void;
}

export function MemberDialog({ member, existing, onSave, onClose }: MemberDialogProps) {
  const [name, setName] = useState(member?.name ?? '');
  const [qualifications, setQualifications] = useState<readonly Qualification[]>(
    member?.qualifications ?? [],
  );
  const [inactive, setInactive] = useState(member?.inactive ?? false);
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    const normalized = normalizeName(name);
    if (normalized === '') {
      setError('Bitte einen Namen eingeben.');
      return;
    }
    const duplicate = existing.some(
      (other) => other.id !== member?.id && nameKey(other.name) === nameKey(normalized),
    );
    if (duplicate) {
      setError('Ein Mitglied mit diesem Namen gibt es bereits.');
      return;
    }
    onSave(createMember(normalized, qualifications, member?.id, inactive));
  };

  const toggle = (qualification: Qualification, on: boolean) =>
    setQualifications((current) =>
      on ? [...current, qualification] : current.filter((q) => q !== qualification),
    );

  return (
    <Dialog
      title={member ? 'Mitglied bearbeiten' : 'Mitglied anlegen'}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>Abbrechen</Button>
          <Button variant="primary" onClick={save}>
            Speichern
          </Button>
        </>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <Field
          label="Name"
          value={name}
          autoComplete="off"
          onChange={(event) => {
            setName(event.target.value);
            setError(null);
          }}
        />
      </form>
      <div className={styles.qualChecks} role="group" aria-label="Qualifikationen">
        {QUALIFICATIONS.map((qualification) => (
          <label key={qualification} className={styles.qualCheck}>
            <input
              type="checkbox"
              checked={qualifications.includes(qualification)}
              onChange={(event) => toggle(qualification, event.target.checked)}
            />
            <span title={QUALIFICATION_LABELS[qualification]}>{qualification}</span>
          </label>
        ))}
      </div>
      <label className={styles.qualCheck}>
        <input
          type="checkbox"
          checked={inactive}
          onChange={(event) => setInactive(event.target.checked)}
        />
        <span>Inaktiv – in der Anwesenheit standardmäßig ausblenden</span>
      </label>
      {error && <FieldError>{error}</FieldError>}
    </Dialog>
  );
}
