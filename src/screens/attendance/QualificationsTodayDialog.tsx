import { useState } from 'react';
import { Button } from '../../components/Button';
import { SwitchRow } from '../../components/Controls';
import { Dialog } from '../../components/Dialog';
import type { Member } from '../../domain/members';
import { qualificationsForToday, todayChange, type TodayChange } from '../../domain/participants';
import {
  QUALIFICATION_LABELS,
  QUALIFICATIONS,
  type Qualification,
} from '../../domain/qualifications';

export interface QualificationsTodayDialogProps {
  readonly member: Member;
  readonly change: TodayChange;
  readonly onSave: (change: TodayChange) => void;
  readonly onClose: () => void;
}

function hint(own: boolean, on: boolean): string {
  if (own) return on ? 'laut Stammdaten' : 'heute nicht tauglich';
  return on ? 'heute zusätzlich (z. B. Praxis vor dem Lehrgang)' : 'nicht erfasst';
}

/** Qualifikationen einer Person nur für die aktuelle Übung ein- oder ausschalten. */
export function QualificationsTodayDialog({
  member,
  change,
  onSave,
  onClose,
}: QualificationsTodayDialogProps) {
  const [wanted, setWanted] = useState<ReadonlySet<Qualification>>(
    () => new Set(qualificationsForToday(member.qualifications, change)),
  );

  const toggle = (qualification: Qualification, on: boolean) =>
    setWanted((current) => {
      const next = new Set(current);
      if (on) next.add(qualification);
      else next.delete(qualification);
      return next;
    });

  return (
    <Dialog
      title={`${member.name}: Qualifikationen heute`}
      onClose={onClose}
      actions={
        <>
          <Button onClick={() => setWanted(new Set(member.qualifications))}>Wie Stammdaten</Button>
          <Button onClick={onClose}>Abbrechen</Button>
          <Button
            variant="primary"
            onClick={() => onSave(todayChange(member.qualifications, wanted))}
          >
            Übernehmen
          </Button>
        </>
      }
    >
      <p>
        Gilt nur für diese Übung. Die Stammdaten bleiben unverändert. Ein ZF zählt automatisch auch
        als GF.
      </p>
      <div>
        {QUALIFICATIONS.map((qualification) => {
          const on = wanted.has(qualification);
          return (
            <SwitchRow
              key={qualification}
              label={`${qualification} – ${QUALIFICATION_LABELS[qualification]}`}
              hint={hint(member.qualifications.includes(qualification), on)}
              checked={on}
              onChange={(value) => toggle(qualification, value)}
            />
          );
        })}
      </div>
    </Dialog>
  );
}
