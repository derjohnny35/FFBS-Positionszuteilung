import { useMemo, useState } from 'react';
import { useApp } from '../../app/appContext';
import { Button } from '../../components/Button';
import { Banner } from '../../components/Controls';
import { Dialog, SelectField } from '../../components/Dialog';
import {
  activeSelections,
  addPreAssignment,
  exerciseCrew,
  isPlatoonSeat,
  type ExerciseConfig,
} from '../../domain/exercise';
import { compareMembersByName } from '../../domain/members';
import { missingQualifications } from '../../domain/positions';
import { formatQualificationList } from '../../domain/qualifications';
import { getVehicle } from '../../domain/vehicles';
import { selectParticipants } from '../../state/draw';

export interface PreAssignmentDialogProps {
  readonly config: ExerciseConfig;
  readonly onSave: (config: ExerciseConfig) => void;
  readonly onClose: () => void;
}

/** Eine anwesende Person vor der Losung fest auf eine Position setzen. */
export function PreAssignmentDialog({ config, onSave, onClose }: PreAssignmentDialogProps) {
  const { state } = useApp();
  const participants = useMemo(() => selectParticipants(state).sort(compareMembersByName), [state]);
  const vehicles = activeSelections(config);

  const [memberId, setMemberId] = useState(participants[0]?.memberId ?? '');
  const [vehicleId, setVehicleId] = useState(vehicles[0]?.vehicleId ?? '');
  const selection = vehicles.find((candidate) => candidate.vehicleId === vehicleId);
  const crew = selection ? exerciseCrew(config, selection.vehicleId) : null;
  const [slotId, setSlotId] = useState(crew?.slots[0]?.id ?? '');

  const slot = crew?.slots.find((candidate) => candidate.id === slotId) ?? null;
  const participant = participants.find((candidate) => candidate.memberId === memberId);
  // Der als Zugführer-Platz gewählte Platz verlangt ZF.
  const platoonSeat = slot !== null && isPlatoonSeat(config, vehicleId, slot.id);
  const required = slot ? (platoonSeat ? (['ZF'] as const) : config.matrix[slot.type]) : [];
  const missing = participant ? missingQualifications(participant.qualifications, required) : [];
  const occupiedBy = config.preAssignments.find(
    (pre) => pre.vehicleId === vehicleId && pre.slotId === slotId && pre.memberId !== memberId,
  );

  const changeVehicle = (id: string) => {
    setVehicleId(id);
    const next = vehicles.find((candidate) => candidate.vehicleId === id);
    setSlotId(next ? (exerciseCrew(config, id).slots[0]?.id ?? '') : '');
  };

  const valid = participant !== undefined && slot !== null;

  return (
    <Dialog
      title="Person fest zuteilen"
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>Abbrechen</Button>
          <Button
            variant="primary"
            disabled={!valid}
            onClick={() => onSave(addPreAssignment(config, { memberId, vehicleId, slotId }))}
          >
            Zuteilen
          </Button>
        </>
      }
    >
      <SelectField label="Person" value={memberId} onChange={setMemberId}>
        {participants.map((p) => (
          <option key={p.memberId} value={p.memberId}>
            {p.name}
          </option>
        ))}
      </SelectField>
      <SelectField label="Fahrzeug" value={vehicleId} onChange={changeVehicle}>
        {vehicles.map((s) => (
          <option key={s.vehicleId} value={s.vehicleId}>
            {getVehicle(s.vehicleId).name}
          </option>
        ))}
      </SelectField>
      <SelectField label="Position" value={slotId} onChange={setSlotId}>
        {crew?.slots.map((s) => (
          <option key={s.id} value={s.id}>
            {isPlatoonSeat(config, vehicleId, s.id) ? 'ZF – Zugführer' : `${s.short} – ${s.label}`}
          </option>
        ))}
      </SelectField>
      {missing.length > 0 && participant && (
        <Banner tone="warning">
          {platoonSeat && 'Das ist der Platz des Zugführers. '}
          {participant.name} hat heute kein {formatQualificationList(missing)}. Die Zuteilung ist
          trotzdem möglich und wird in der Einteilung markiert.
        </Banner>
      )}
      {occupiedBy && (
        <Banner tone="info">
          Die Position ist bereits vorab vergeben. Die bisherige Zuteilung wird ersetzt.
        </Banner>
      )}
    </Dialog>
  );
}
