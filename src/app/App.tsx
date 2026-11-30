import { useState } from 'react';
import { Button } from '../components/Button';
import { Banner } from '../components/Controls';
import { Dialog } from '../components/Dialog';
import { AttendanceScreen } from '../screens/AttendanceScreen';
import { ExerciseScreen } from '../screens/ExerciseScreen';
import { MembersScreen } from '../screens/MembersScreen';
import { ResultScreen } from '../screens/ResultScreen';
import type { Step } from '../state/appState';
import { useApp } from './appContext';
import { AppFrame, AppHeader, HeaderButton, StepNav, TopNotice } from './Layout';

type View = 'exercise' | 'members';

function todayLabel(): string {
  return `Übung am ${new Date().toLocaleDateString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })}`;
}

export function App() {
  const { state, dispatch, storageProblem, dismissStorageProblem } = useApp();
  const [view, setView] = useState<View>('exercise');
  const [confirmNew, setConfirmNew] = useState(false);
  const { step, presentIds, result } = state.session;

  const canOpen = (target: Step) =>
    target === 'attendance' ||
    (target === 'exercise' && presentIds.length > 0) ||
    (target === 'result' && result !== null);

  const problem = storageProblem && (
    <TopNotice>
      <Banner
        tone="error"
        action={
          <Button variant="ghost" onClick={dismissStorageProblem}>
            OK
          </Button>
        }
      >
        {storageProblem}
      </Banner>
    </TopNotice>
  );

  if (view === 'members') {
    return (
      <AppFrame>
        <AppHeader
          title="Stammdaten"
          subtitle="Alle Daten liegen nur auf diesem iPad."
          leading={
            <HeaderButton
              label="Zurück zur Übung"
              icon="arrowLeft"
              onClick={() => setView('exercise')}
            />
          }
        />
        {problem}
        <MembersScreen />
      </AppFrame>
    );
  }

  return (
    <AppFrame>
      <AppHeader
        subtitle={todayLabel()}
        center={
          <StepNav
            current={step}
            canOpen={canOpen}
            onOpen={(target) => dispatch({ type: 'session/goto', step: target })}
          />
        }
        actions={
          <>
            <HeaderButton
              label="Neue Übung"
              icon="newDocument"
              showLabel
              onClick={() => setConfirmNew(true)}
            />
            <HeaderButton label="Stammdaten" icon="users" onClick={() => setView('members')} />
          </>
        }
      />
      {problem}
      {step === 'attendance' && <AttendanceScreen onOpenMembers={() => setView('members')} />}
      {step === 'exercise' && <ExerciseScreen />}
      {step === 'result' && <ResultScreen />}

      {confirmNew && (
        <Dialog
          title="Neue Übung beginnen?"
          onClose={() => setConfirmNew(false)}
          actions={
            <>
              <Button onClick={() => setConfirmNew(false)}>Abbrechen</Button>
              <Button
                variant="primary"
                onClick={() => {
                  dispatch({ type: 'session/new' });
                  setConfirmNew(false);
                }}
              >
                Neue Übung
              </Button>
            </>
          }
        >
          <p>
            Anwesenheit, Übungseinstellungen und die aktuelle Einteilung werden verworfen. Die
            Stammdaten bleiben erhalten.
          </p>
        </Dialog>
      )}
    </AppFrame>
  );
}
