import { useMemo, useState } from 'react';
import { FooterGroup, ScreenBody } from '../app/Layout';
import { useApp } from '../app/appContext';
import { Button } from '../components/Button';
import { Banner, Card, QualificationChip, type ChipState } from '../components/Controls';
import { Icon } from '../components/Icon';
import { activeSelections } from '../domain/exercise';
import { compareMembersByName, type Member } from '../domain/members';
import { availableQualifications, NO_CHANGE } from '../domain/participants';
import {
  QUALIFICATION_LABELS,
  QUALIFICATIONS,
  withoutImpliedQualifications,
  type Qualification,
} from '../domain/qualifications';
import { getVehicle } from '../domain/vehicles';
import { classNames } from '../lib/classNames';
import { selectParticipants } from '../state/draw';
import styles from './AttendanceScreen.module.css';
import { QualificationsTodayDialog } from './attendance/QualificationsTodayDialog';

function MemberTile({ member, onEdit }: { readonly member: Member; readonly onEdit: () => void }) {
  const { state, dispatch } = useApp();
  const present = state.session.presentIds.includes(member.id);
  const change = state.session.qualificationsToday[member.id] ?? NO_CHANGE;
  const toggle = () => dispatch({ type: 'attendance/toggle', memberId: member.id });

  const allChips = QUALIFICATIONS.flatMap(
    (qualification): { code: Qualification; chip: ChipState }[] => {
      if (change.added.includes(qualification)) return [{ code: qualification, chip: 'added' }];
      if (!member.qualifications.includes(qualification)) return [];
      return [
        { code: qualification, chip: change.removed.includes(qualification) ? 'off' : 'normal' },
      ];
    },
  );
  // Nur die höchste Führungsqualifikation zeigen (ZF statt „ZF GF TF“).
  const shown = withoutImpliedQualifications(
    allChips.filter(({ chip }) => chip !== 'off').map(({ code }) => code),
  );
  const chips = allChips.filter(({ code, chip }) => chip === 'off' || shown.includes(code));

  return (
    // Die ganze Kachel ist antippbar. Für Tastatur und Screenreader bleibt der Button das
    // Bedienelement; der Stift öffnet die Qualifikationen für heute.
    <div
      className={classNames(styles.tile, present && styles.present)}
      onClick={(event) => {
        if (!(event.target as HTMLElement).closest('button')) toggle();
      }}
    >
      <div className={styles.tileRow}>
        <button type="button" className={styles.toggle} aria-pressed={present} onClick={toggle}>
          <span className={styles.checkCircle}>
            {present && <Icon name="check" size={16} strokeWidth={3} />}
          </span>
          <span className={styles.name}>{member.name}</span>
        </button>
        {present && (
          <button
            type="button"
            className={styles.editButton}
            aria-label={`Qualifikationen von ${member.name} für heute ändern`}
            onClick={onEdit}
          >
            <Icon name="edit" size={18} />
          </button>
        )}
      </div>
      {present ? (
        chips.length > 0 && (
          <div className={styles.chips}>
            {chips.map(({ code, chip }) => (
              <QualificationChip key={code} code={code} state={chip} />
            ))}
          </div>
        )
      ) : (
        <span className={styles.absentText}>nicht anwesend{member.inactive && ' · inaktiv'}</span>
      )}
    </div>
  );
}

export function AttendanceScreen({ onOpenMembers }: { readonly onOpenMembers: () => void }) {
  const { state, dispatch } = useApp();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Member | null>(null);
  const [showInactive, setShowInactive] = useState(false);

  const members = useMemo(() => [...state.members].sort(compareMembersByName), [state.members]);
  const inactiveCount = members.filter((member) => member.inactive).length;
  const activeCount = members.length - inactiveCount;
  // Inaktive nur auf Wunsch – oder wenn sie bereits als anwesend markiert sind.
  const visible = members.filter(
    (member) =>
      (!member.inactive || showInactive || state.session.presentIds.includes(member.id)) &&
      member.name.toLocaleLowerCase('de').includes(search.trim().toLocaleLowerCase('de')),
  );
  const participants = useMemo(() => selectParticipants(state), [state]);
  const presentCount = participants.length;

  // Führungskräfte zählen nur auf ihrer höchsten Stufe (ZF nicht als GF, GF nicht als TF).
  const available = availableQualifications(participants);
  const counts = QUALIFICATIONS.map((qualification) => ({
    qualification,
    count: available[qualification],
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
                Antippen zum An- oder Abmelden. Ausbilder und Beobachter nicht antippen. Über den
                Stift lassen sich Qualifikationen nur für heute ändern.
              </p>
            </div>
            <div className={styles.tools}>
              {inactiveCount > 0 && (
                <Button aria-pressed={showInactive} onClick={() => setShowInactive((v) => !v)}>
                  {showInactive ? 'Inaktive ausblenden' : `Inaktive anzeigen (${inactiveCount})`}
                </Button>
              )}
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
          </div>
          <div className={styles.grid}>
            {visible.map((member) => (
              <MemberTile key={member.id} member={member} onEdit={() => setEditing(member)} />
            ))}
          </div>
        </section>

        <aside className={styles.aside}>
          <Card title="Anwesend">
            <span className={styles.count}>
              {presentCount} <span className={styles.countOf}>von {activeCount}</span>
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
              {vehiclesNeedingMa} Fahrzeuge ausgewählt. Bitte in „Übung einrichten“ Fahrzeuge
              abwählen.
            </Banner>
          )}
        </aside>
      </div>
      {editing && (
        <QualificationsTodayDialog
          member={editing}
          change={state.session.qualificationsToday[editing.id] ?? NO_CHANGE}
          onClose={() => setEditing(null)}
          onSave={(change) => {
            dispatch({ type: 'attendance/setQualificationsToday', memberId: editing.id, change });
            setEditing(null);
          }}
        />
      )}
    </ScreenBody>
  );
}
