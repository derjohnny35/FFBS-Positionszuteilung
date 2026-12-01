import { useMemo, useState } from 'react';
import { useApp } from '../../app/appContext';
import { Badge, SegmentedControl } from '../../components/Controls';
import { MAX_GROUPS, MIN_GROUPS, setGroupCount } from '../../domain/exercise';
import {
  BALANCED_QUALIFICATIONS,
  groupSummary,
  swapGroupMembers,
  type GroupResult,
} from '../../domain/groups';
import { compareMembersByName } from '../../domain/members';
import { indexParticipants } from '../../domain/participants';
import { createSecureRandom } from '../../domain/random';
import { drawAllocation, selectParticipants } from '../../state/draw';
import styles from '../ResultScreen.module.css';
import { formatQualifications } from './formatQualifications';
import { SeatButton } from './SeatButton';

export function GroupResultView({ result }: { readonly result: GroupResult }) {
  const { state, dispatch } = useApp();
  const participants = useMemo(() => indexParticipants(selectParticipants(state)), [state]);
  const [selected, setSelected] = useState<string | null>(null);
  const nameOf = (memberId: string) => participants.get(memberId)?.name ?? 'Unbekannte Person';

  const tap = (memberId: string) => {
    if (selected === null) setSelected(memberId);
    else {
      if (selected !== memberId) {
        dispatch({ type: 'result/update', result: swapGroupMembers(result, selected, memberId) });
      }
      setSelected(null);
    }
  };

  /** Neue Gruppenanzahl: Konfiguration ändern und sofort neu losen. */
  const changeGroupCount = (groupCount: number) => {
    const config = setGroupCount(state.session.config, groupCount);
    const next = { ...state, session: { ...state.session, config } };
    dispatch({ type: 'config/set', config });
    dispatch({ type: 'result/set', result: drawAllocation(next, createSecureRandom()) });
  };

  return (
    <>
      <div className={styles.titleRow}>
        <div>
          <h1 className={styles.title}>Gruppen für die Stationsausbildung</h1>
          <p className={styles.lead}>
            Qualifikationen sind möglichst gleich verteilt, sonst entscheidet das Los. Zwei Personen
            aus verschiedenen Gruppen antippen zum Tauschen.
          </p>
        </div>
        <SegmentedControl
          label="Anzahl Gruppen"
          options={Array.from({ length: MAX_GROUPS - MIN_GROUPS + 1 }, (_, i) => ({
            value: MIN_GROUPS + i,
            label: String(MIN_GROUPS + i),
          }))}
          value={result.groups.length}
          onChange={changeGroupCount}
        />
      </div>

      <div className={styles.cards}>
        {result.groups.map((group, index) => {
          const summary = groupSummary(group, participants);
          const members = [...group.members].sort((a, b) =>
            compareMembersByName({ name: nameOf(a.memberId) }, { name: nameOf(b.memberId) }),
          );
          return (
            <section key={index} className={styles.card} aria-label={`Gruppe ${index + 1}`}>
              <div className={styles.cardHeader}>
                <div className={styles.cardTitle}>
                  <h2>Gruppe {index + 1}</h2>
                  <span className={styles.callSign}>{group.members.length} Personen</span>
                </div>
                <div className={styles.summary}>
                  {BALANCED_QUALIFICATIONS.map((qualification) => (
                    <span key={qualification} className={styles.summaryChip}>
                      {qualification} {summary[qualification]}
                    </span>
                  ))}
                </div>
              </div>
              <ul className={styles.list}>
                {members.map((member) => (
                  <li key={member.memberId}>
                    <SeatButton
                      name={nameOf(member.memberId)}
                      qualifications={formatQualifications(
                        participants.get(member.memberId),
                        state.session.qualificationsToday[member.memberId],
                      )}
                      selected={selected === member.memberId}
                      tone={
                        participants.get(member.memberId)?.qualifications.has('GF')
                          ? 'leader'
                          : null
                      }
                      accessibleLabel={`Gruppe ${index + 1}: ${nameOf(member.memberId)}`}
                      onClick={() => tap(member.memberId)}
                      badges={member.origin === 'manual' && <Badge kind="manual">händisch</Badge>}
                    />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}
