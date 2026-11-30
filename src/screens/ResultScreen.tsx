import { FooterGroup, ScreenBody } from '../app/Layout';
import { useApp } from '../app/appContext';
import { Button } from '../components/Button';
import { Banner } from '../components/Controls';
import { createSecureRandom } from '../domain/random';
import { drawAllocation } from '../state/draw';
import styles from './ResultScreen.module.css';
import { GroupResultView } from './result/GroupResultView';
import { VehicleResultView } from './result/VehicleResultView';

export function ResultScreen() {
  const { state, dispatch } = useApp();
  const { result, resultConfirmed } = state.session;
  if (!result) return null;

  const footer = (
    <>
      <Button icon="arrowLeft" onClick={() => dispatch({ type: 'session/goto', step: 'exercise' })}>
        Zurück
      </Button>
      <FooterGroup>
        <Button
          size="large"
          icon="refresh"
          onClick={() =>
            dispatch({ type: 'result/set', result: drawAllocation(state, createSecureRandom()) })
          }
        >
          Neu losen
        </Button>
        <Button
          variant="primary"
          size="large"
          icon="check"
          disabled={resultConfirmed}
          onClick={() => dispatch({ type: 'result/confirm' })}
        >
          {resultConfirmed ? 'Übernommen' : 'Einteilung übernehmen'}
        </Button>
      </FooterGroup>
    </>
  );

  return (
    <ScreenBody footer={footer}>
      <div className={styles.page}>
        {resultConfirmed && (
          <Banner tone="success">
            Einteilung übernommen. Sie bleibt angezeigt, bis neu gelost oder eine neue Übung
            begonnen wird.
          </Banner>
        )}
        {result.mode === 'vehicles' ? (
          <VehicleResultView result={result} />
        ) : (
          <GroupResultView result={result} />
        )}
      </div>
    </ScreenBody>
  );
}
