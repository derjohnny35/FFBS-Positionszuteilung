import { useMemo, useState } from 'react';
import { useApp } from '../../app/appContext';
import { Button } from '../../components/Button';
import { Badge, Banner } from '../../components/Controls';
import { Dialog } from '../../components/Dialog';
import { assignmentCrew, isPlatoonLeaderSeat, type VehicleResult } from '../../domain/allocation';
import { seatGaps, seatLabel, vehicleNotices } from '../../domain/notices';
import { indexParticipants } from '../../domain/participants';
import { formatQualificationList } from '../../domain/qualifications';
import {
  moveToUnassigned,
  sameRef,
  swapConflicts,
  swapPositions,
  type PlacementConflict,
  type PositionRef,
} from '../../domain/swap';
import { getSlot, getVehicle, minimumCrew } from '../../domain/vehicles';
import { classNames } from '../../lib/classNames';
import { selectParticipants } from '../../state/draw';
import styles from '../ResultScreen.module.css';
import { formatQualifications } from './formatQualifications';
import { Legend, SeatButton } from './SeatButton';

interface PendingSwap {
  readonly a: PositionRef;
  readonly b: PositionRef;
  readonly conflicts: readonly PlacementConflict[];
}

export function VehicleResultView({ result }: { readonly result: VehicleResult }) {
  const { state, dispatch } = useApp();
  const { matrix } = state.session.config;
  const participants = useMemo(() => indexParticipants(selectParticipants(state)), [state]);
  const notices = useMemo(
    () => vehicleNotices(result, participants, matrix),
    [result, participants, matrix],
  );
  const [selected, setSelected] = useState<PositionRef | null>(null);
  const [pending, setPending] = useState<PendingSwap | null>(null);

  const nameOf = (memberId: string) => participants.get(memberId)?.name ?? 'Unbekannte Person';
  const qualificationsOf = (memberId: string) =>
    formatQualifications(participants.get(memberId), state.session.qualificationsToday[memberId]);

  const update = (next: VehicleResult) => dispatch({ type: 'result/update', result: next });

  const tap = (ref: PositionRef) => {
    if (!selected) {
      setSelected(ref);
      return;
    }
    if (sameRef(selected, ref)) {
      setSelected(null);
      return;
    }
    const conflicts = swapConflicts(result, selected, ref, participants, matrix);
    if (conflicts.length > 0) {
      setPending({ a: selected, b: ref, conflicts });
    } else {
      update(swapPositions(result, selected, ref));
    }
    setSelected(null);
  };

  const isSelected = (ref: PositionRef) => selected !== null && sameRef(selected, ref);

  return (
    <>
      <div className={styles.titleRow}>
        <div>
          <h1 className={styles.title}>Einteilung</h1>
          <p className={styles.lead}>
            Zwei Positionen nacheinander antippen, um die Personen zu tauschen.
          </p>
        </div>
        <Legend />
      </div>

      {notices.length > 0 && (
        <div className={styles.notices} aria-label="Hinweise">
          {notices.map((notice, index) => (
            <Banner key={`${index}-${notice.message}`} tone={notice.level}>
              {notice.message}
            </Banner>
          ))}
        </div>
      )}

      <div className={styles.cards}>
        {result.vehicles.map((assignment, index) => {
          const vehicle = getVehicle(assignment.vehicleId);
          const crew = assignmentCrew(result, assignment);
          const free = assignment.seats.filter((seat) => seat.memberId === null).length;
          const required = new Set(minimumCrew(vehicle).slots.map((slot) => slot.id));
          return (
            <section key={vehicle.id} className={styles.card} aria-label={vehicle.name}>
              <div className={styles.cardHeader}>
                <div className={styles.cardTitle}>
                  <span className={styles.prio}>{index + 1}</span>
                  <h2>{vehicle.name}</h2>
                  <span className={styles.callSign}>{vehicle.callSign}</span>
                </div>
                <span className={styles.crewLabel}>
                  {crew.label}
                  {free > 0 && !vehicle.fillWithRemaining && ` · ${free} frei`}
                </span>
              </div>
              <ul className={styles.list}>
                {assignment.seats.map((seat) => {
                  const slot = getSlot(crew, seat.slotId);
                  const ref: PositionRef = { kind: 'seat', vehicleId: vehicle.id, slotId: slot.id };
                  const gaps = seatGaps(result, vehicle.id, seat, participants, matrix);
                  const name = seat.memberId === null ? null : nameOf(seat.memberId);
                  const label = seatLabel(result, vehicle.id, slot);
                  const platoonLeader = isPlatoonLeaderSeat(result, vehicle.id, slot.id);
                  return (
                    <li key={slot.id}>
                      <SeatButton
                        short={label.short}
                        name={name}
                        qualifications={seat.memberId ? qualificationsOf(seat.memberId) : ''}
                        selected={isSelected(ref)}
                        tone={seat.memberId === null ? null : platoonLeader ? 'platoon' : slot.tone}
                        optional={
                          seat.memberId === null &&
                          !vehicle.fillWithRemaining &&
                          !required.has(slot.id)
                        }
                        accessibleLabel={`${vehicle.name}, ${label.label}: ${name ?? 'nicht besetzt'}`}
                        onClick={() => tap(ref)}
                        badges={
                          <>
                            {seat.origin === 'fixed' && <Badge kind="fixed">vorab</Badge>}
                            {seat.origin === 'manual' && <Badge kind="manual">händisch</Badge>}
                            {gaps.length > 0 &&
                              (seat.origin === 'drawn' ? (
                                <Badge kind="emergency">Notbesetzung</Badge>
                              ) : (
                                <Badge kind="gap">ohne {formatQualificationList(gaps)}</Badge>
                              ))}
                          </>
                        }
                      />
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}

        <section className={styles.card} aria-label="Ohne Position">
          <div className={classNames(styles.cardHeader, styles.unassignedHeader)}>
            <div className={styles.cardTitle}>
              <h2>Ohne Position</h2>
            </div>
            <span className={styles.crewLabel}>{result.unassigned.length}</span>
          </div>
          <ul className={styles.list}>
            {result.unassigned.length === 0 && (
              <li className={styles.emptyList}>Alle Anwesenden haben eine Position.</li>
            )}
            {result.unassigned.map((memberId) => {
              const ref: PositionRef = { kind: 'unassigned', memberId };
              return (
                <li key={memberId}>
                  <SeatButton
                    name={nameOf(memberId)}
                    qualifications={qualificationsOf(memberId)}
                    selected={isSelected(ref)}
                    accessibleLabel={`Ohne Position: ${nameOf(memberId)}`}
                    onClick={() => tap(ref)}
                    badges={null}
                  />
                </li>
              );
            })}
          </ul>
          {selected?.kind === 'seat' && (
            <Button
              variant="dashed"
              className={styles.dropTarget}
              onClick={() => {
                update(moveToUnassigned(result, selected));
                setSelected(null);
              }}
            >
              Ausgewählte Person hierher verschieben
            </Button>
          )}
        </section>
      </div>

      {pending && (
        <Dialog
          title="Qualifikation fehlt"
          icon="warning"
          onClose={() => setPending(null)}
          actions={
            <>
              <Button size="large" onClick={() => setPending(null)}>
                Zurückziehen
              </Button>
              <Button
                variant="primary"
                size="large"
                onClick={() => {
                  update(swapPositions(result, pending.a, pending.b));
                  setPending(null);
                }}
              >
                Trotzdem tauschen
              </Button>
            </>
          }
        >
          <ul className={styles.conflicts}>
            {pending.conflicts.map((conflict) => {
              const vehicle = getVehicle(conflict.vehicleId);
              const assignment = result.vehicles.find((v) => v.vehicleId === conflict.vehicleId);
              const slot = assignment
                ? getSlot(assignmentCrew(result, assignment), conflict.slotId)
                : null;
              return (
                <li key={conflict.memberId}>
                  <strong>{conflict.name}</strong> hat kein{' '}
                  {formatQualificationList(conflict.missing)}, die Position{' '}
                  {slot ? seatLabel(result, vehicle.id, slot).label : ''} auf dem {vehicle.name}{' '}
                  erfordert es.
                </li>
              );
            })}
          </ul>
          <p>Getauschte Positionen werden als händisch markiert.</p>
        </Dialog>
      )}
    </>
  );
}
