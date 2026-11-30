import { useMemo, useState } from 'react';
import { FooterGroup, ScreenBody } from '../app/Layout';
import { useApp } from '../app/appContext';
import { Button } from '../components/Button';
import { Banner, Card, QualificationChip } from '../components/Controls';
import { Icon } from '../components/Icon';
import { activeSelections } from '../domain/exercise';
import { compareMembersByName, type Member } from '../domain/members';
import { QUALIFICATION_LABELS, QUALIFICATIONS } from '../domain/qualifications';
import { getVehicle } from '../domain/vehicles';
import { classNames } from '../lib/classNames';
import { selectParticipants } from '../state/draw';
import styles from './AttendanceScreen.module.css';

function MemberTile({ member }: { readonly member: Member }) {
  const { state, dispatch } = useApp();
  const present = state.session.presentIds.includes(member.id);
  const disabled = state.session.disabledToday[member.id] ?? [];
  const toggle = () => dispatch({ type: 'attendance/toggle', memberId: member.id });

  return (
    // Die ganze Kachel ist antippbar. Für Tastatur und Screenreader bleibt der Button das
    // Bedienelement; Tipps auf die Qualifikations-Chips (eigene Buttons) schalten nur diese um.
    <div
      className={classNames(styles.tile, present && styles.present)}
      onClick={(event) => {
        if (!(event.target as HTMLElement).closest('button')) toggle();
      }}
    >
      <button type="button" className={styles.toggle} aria-pressed={present} onClick={toggle}>
        <span className={styles.checkCircle}>
          {present && <Icon name="check" size={16} strokeWidth={3} />}
        </span>
        <span className={styles.name}>{member.name}</span>
      </button>
      {present ? (
        member.qualifications.length > 0 && (
          <div className={styles.chips}>
            {member.qualifications.map((qualification) => {
              const off = disabled.includes(qualification);
              return (
                <button
                  key={qualification}
                  type="button"
                  className={styles.chipButton}
                  aria-pressed={!off}
                  aria-label={`${QUALIFICATION_LABELS[qualification]}: ${member.name} heute ${off ? 'nicht tauglich' : 'tauglich'}`}
                  onClick={() =>
                    dispatch({
                      type: 'attendance/toggleQualification',
                      memberId: member.id,
                      qualification,
                    })
                  }
                >
                  <QualificationChip code={qualification} off={off} />
                </button>
              );
            })}
          </div>
        )
      ) : (
        <span className={styles.absentText}>nicht anwesend</span>
      )}
    </div>
  );
}

export function AttendanceScreen({ onOpenMembers }: { readonly onOpenMembers: () => void }) {
  const { state, dispatch } = useApp();
  const [search, setSearch] = useState('');

  const members = useMemo(() => [...state.members].sort(compareMembersByName), [state.members]);
  const visible = members.filter((member) =>
    member.name.toLocaleLowerCase('de').includes(search.trim().toLocaleLowerCase('de')),
  );
  const participants = useMemo(() => selectParticipants(state), [state]);
  const presentCount = participants.length;

  const counts = QUALIFICATIONS.map((qualification) => ({
    qualification,
    count: participants.filter((p) => p.qualifications.has(qualification)).length,
  }));
  const vehiclesNeedingMa =
    state.session.config.mode === 'vehicles'
      ? activeSelections(state.session.config).filter(
          (selection) => !getVehicle(selection.vehicleId).fillWithRemaining,
        ).length
      : 0;
  const maCount = counts.find((entry) => entry.qualification === 'MA')?.count ?? 0;

  const footer = (
    <>
      <Button disabled={presentCount === 0} onClick={() => dispatch({ type: 'attendance/clear' })}>
        Alle abwählen
      </Button>
      <FooterGroup>
        <Button
          variant="primary"
          size="large"
          disabled={presentCount === 0}
          onClick={() => dispatch({ type: 'session/goto', step: 'exercise' })}
        >
          Weiter: Übung einrichten
          <Icon name="arrowRight" size={18} strokeWidth={2.5} />
        </Button>
      </FooterGroup>
    </>
  );

  if (members.length === 0) {
    return (
      <ScreenBody>
        <div className={styles.empty}>
          <h1 className={styles.title}>Noch keine Mitglieder</h1>
          <p className={styles.lead}>
            Lege zuerst die Mitglieder mit ihren Qualifikationen an oder importiere eine CSV-Liste.
          </p>
          <Button variant="primary" icon="users" onClick={onOpenMembers}>
            Stammdaten öffnen
          </Button>
        </div>
      </ScreenBody>
    );
  }

  return (
    <ScreenBody footer={footer}>
      <div className={styles.layout}>
        <section className={styles.content} aria-labelledby="attendance-title">
          <div className={styles.titleRow}>
            <div>
              <h1 id="attendance-title" className={styles.title}>
                Wer ist heute da?
              </h1>
              <p className={styles.lead}>
                Antippen zum An- oder Abmelden. Ausbilder und Beobachter nicht antippen.
                Qualifikation antippen, wenn jemand heute nicht tauglich ist.
              </p>
            </div>
            <label className={styles.search}>
              <Icon name="search" size={18} />
              <span className="visually-hidden">Mitglied suchen</span>
              <input
                type="search"
                placeholder="Name suchen"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
          </div>
          <div className={styles.grid}>
            {visible.map((member) => (
              <MemberTile key={member.id} member={member} />
            ))}
          </div>
        </section>

        <aside className={styles.aside}>
          <Card title="Anwesend">
            <span className={styles.count}>
              {presentCount} <span className={styles.countOf}>von {members.length}</span>
            </span>
          </Card>
          <Card title="Heute verfügbar">
            {counts.map(({ qualification, count }) => (
              <div key={qualification} className={styles.qualRow}>
                <span className={styles.qualName}>
                  <span className={styles.qualCode}>{qualification}</span>
                  {QUALIFICATION_LABELS[qualification]}
                </span>
                <strong>{count}</strong>
              </div>
            ))}
          </Card>
          {presentCount > 0 && maCount < vehiclesNeedingMa && (
            <Banner tone="warning">
              Nur {maCount} {maCount === 1 ? 'Maschinist' : 'Maschinisten'} anwesend, aber{' '}
              {vehiclesNeedingMa} Fahrzeuge ausgewählt. Nicht jedes Fahrzeug bekommt einen
              Maschinisten.
            </Banner>
          )}
        </aside>
      </div>
    </ScreenBody>
  );
}
