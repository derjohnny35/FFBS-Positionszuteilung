import { Fragment, useMemo, useState } from 'react';
import { FooterGroup, ScreenBody } from '../app/Layout';
import { useApp } from '../app/appContext';
import { Button } from '../components/Button';
import { Banner, Card, SegmentedControl, Switch, SwitchRow } from '../components/Controls';
import { SelectField } from '../components/Dialog';
import { Icon } from '../components/Icon';
import {
  activeMachinistVehicles,
  activeSelections,
  canActivateVehicle,
  exceedsMachinists,
  exerciseCrew,
  applyTemplate,
  MAX_GROUPS,
  MIN_GROUPS,
  matchingTemplateId,
  moveVehicle,
  removePreAssignment,
  requiredPersonnel,
  isPlatoonSeat,
  seatOptions,
  setGroupCount,
  setPlatoonLeaderEnabled,
  setPlatoonLeaderSeat,
  type SeatRef,
  setVehicleActive,
  setVehicleCrew,
  TEMPLATES,
  type ExerciseConfig,
  type ExerciseMode,
  type VehicleSelection,
} from '../domain/exercise';
import { isAgtRequired, setAgtRequired } from '../domain/positions';
import { createSecureRandom } from '../domain/random';
import { getSlot, getVehicle, minimumCrew } from '../domain/vehicles';
import { classNames } from '../lib/classNames';
import { drawAllocation, selectParticipants } from '../state/draw';
import styles from './ExerciseScreen.module.css';
import { MatrixDialog } from './exercise/MatrixDialog';
import { PreAssignmentDialog } from './exercise/PreAssignmentDialog';

function VehicleRow({
  selection,
  index,
  count,
  priority,
  onChange,
  config,
  machinists,
}: {
  readonly selection: VehicleSelection;
  readonly index: number;
  readonly count: number;
  readonly priority: number | null;
  readonly config: ExerciseConfig;
  /** Anwesende Maschinisten (begrenzen die Zahl der LKW). */
  readonly machinists: number;
  readonly onChange: (config: ExerciseConfig) => void;
}) {
  const vehicle = getVehicle(selection.vehicleId);
  const blocked = !canActivateVehicle(config, vehicle.id, machinists);
  const note = vehicle.fillWithRemaining
    ? 'ohne Mindestbesetzung, nimmt die übrigen Personen auf'
    : `Minimum: ${minimumCrew(vehicle).label}`;

  return (
    <li className={classNames(styles.vehicle, !selection.active && styles.inactive)}>
      <div className={styles.order}>
        <button
          type="button"
          className={styles.orderButton}
          aria-label={`${vehicle.name} nach oben`}
          disabled={index === 0}
          onClick={() => onChange(moveVehicle(config, vehicle.id, -1))}
        >
          <Icon name="chevronUp" />
        </button>
        <button
          type="button"
          className={styles.orderButton}
          aria-label={`${vehicle.name} nach unten`}
          disabled={index === count - 1}
          onClick={() => onChange(moveVehicle(config, vehicle.id, 1))}
        >
          <Icon name="chevronDown" />
        </button>
      </div>
      {/* Das Kästchen mit der Priorität schaltet das Fahrzeug ebenfalls an und ab. */}
      <button
        type="button"
        className={classNames(styles.prio, priority === null && styles.prioOff)}
        aria-label={`${vehicle.name} auswählen`}
        aria-pressed={selection.active}
        disabled={blocked}
        onClick={() => onChange(setVehicleActive(config, vehicle.id, !selection.active))}
      >
        {priority ?? ''}
      </button>
      <span className={styles.vehicleName}>
        <strong>{vehicle.name}</strong>
        <span className={styles.callSign}>{vehicle.callSign}</span>
      </span>
      {selection.active ? (
        <div className={styles.crew}>
          {vehicle.crews.length > 1 && (
            <SegmentedControl
              label={`Besetzung ${vehicle.name}`}
              options={vehicle.crews.map((crew) => ({ value: crew.id, label: crew.label }))}
              value={selection.crewId}
              onChange={(crewId) => onChange(setVehicleCrew(config, vehicle.id, crewId))}
            />
          )}
          <span className={styles.note}>{note}</span>
        </div>
      ) : (
        <span className={styles.inactiveText}>
          {blocked ? 'Kein weiterer Maschinist anwesend' : 'Heute nicht besetzt'}
        </span>
      )}
      <Switch
        checked={selection.active}
        disabled={blocked}
        label={`${vehicle.name} besetzen`}
        onChange={(active) => onChange(setVehicleActive(config, vehicle.id, active))}
      />
    </li>
  );
}

function RequirementsCard({
  config,
  onChange,
}: {
  readonly config: ExerciseConfig;
  readonly onChange: (config: ExerciseConfig) => void;
}) {
  const [matrixOpen, setMatrixOpen] = useState(false);
  return (
    <Card title="Anforderungen dieser Übung">
      <div>
        <SwitchRow
          label="Mit Atemschutz"
          hint="Angriffstrupp braucht AGT"
          checked={isAgtRequired(config.matrix, 'attackTeam')}
          onChange={(on) =>
            onChange({ ...config, matrix: setAgtRequired(config.matrix, 'attackTeam', on) })
          }
        />
        <SwitchRow
          label="Wassertrupp braucht AGT"
          hint="z. B. als Sicherheitstrupp"
          checked={isAgtRequired(config.matrix, 'waterTeam')}
          onChange={(on) =>
            onChange({ ...config, matrix: setAgtRequired(config.matrix, 'waterTeam', on) })
          }
        />
        <SwitchRow
          label="Notbesetzung TF"
          hint="Truppmann auf TF-Position, falls sonst leer"
          checked={config.emergency.truppmannOnTf}
          onChange={(on) =>
            onChange({ ...config, emergency: { ...config.emergency, truppmannOnTf: on } })
          }
        />
        <SwitchRow
          label="Notbesetzung AGT"
          hint="Nicht-AGT auf AGT-Position, falls sonst leer"
          checked={config.emergency.nonAgtOnAgt}
          onChange={(on) =>
            onChange({ ...config, emergency: { ...config.emergency, nonAgtOnAgt: on } })
          }
        />
      </div>
      <Button onClick={() => setMatrixOpen(true)}>Positions-Matrix anpassen</Button>
      {matrixOpen && (
        <MatrixDialog
          matrix={config.matrix}
          onChange={(matrix) => onChange({ ...config, matrix })}
          onClose={() => setMatrixOpen(false)}
        />
      )}
    </Card>
  );
}

function PreAssignmentsCard({
  config,
  onChange,
}: {
  readonly config: ExerciseConfig;
  readonly onChange: (config: ExerciseConfig) => void;
}) {
  const { state } = useApp();
  const [adding, setAdding] = useState(false);
  const nameOf = (memberId: string) =>
    state.members.find((member) => member.id === memberId)?.name ?? 'Unbekannt';

  return (
    <Card title="Vorab fest zugeteilt">
      {config.preAssignments.map((pre) => {
        const vehicle = getVehicle(pre.vehicleId);
        const selection = config.vehicles.find((s) => s.vehicleId === pre.vehicleId);
        const slot = selection ? getSlot(exerciseCrew(config, pre.vehicleId), pre.slotId) : null;
        return (
          <div key={pre.memberId} className={styles.pre}>
            <Icon name="pin" size={18} />
            <span className={styles.preText}>
              <span className={styles.preName}>{nameOf(pre.memberId)}</span>
              <span className={styles.preWhere}>
                {vehicle.name} ·{' '}
                {isPlatoonSeat(config, pre.vehicleId, pre.slotId)
                  ? 'Zugführer'
                  : (slot?.label ?? pre.slotId)}
              </span>
            </span>
            <Button
              variant="ghost"
              icon="close"
              iconOnly
              aria-label={`Zuteilung von ${nameOf(pre.memberId)} entfernen`}
              onClick={() => onChange(removePreAssignment(config, pre.memberId))}
            />
          </div>
        );
      })}
      <Button
        variant="dashed"
        icon="plus"
        disabled={state.session.presentIds.length === 0 || activeSelections(config).length === 0}
        onClick={() => setAdding(true)}
      >
        Person fest zuteilen
      </Button>
      {adding && (
        <PreAssignmentDialog
          config={config}
          onSave={(updated) => {
            onChange(updated);
            setAdding(false);
          }}
          onClose={() => setAdding(false)}
        />
      )}
    </Card>
  );
}

function PlatoonLeaderCard({
  config,
  onChange,
}: {
  readonly config: ExerciseConfig;
  readonly onChange: (config: ExerciseConfig) => void;
}) {
  const { state } = useApp();
  const options = seatOptions(config);
  const seat = config.platoonLeaderSeat;
  const zfPresent = selectParticipants(state).some((p) => p.qualifications.has('ZF'));
  const keyOf = (ref: SeatRef) => `${ref.vehicleId}/${ref.slotId}`;

  return (
    <Card title="Zugführer">
      <SwitchRow
        label="Zugführer auslosen"
        hint="ein anwesender ZF kommt auf den gewählten Platz"
        checked={seat !== null}
        disabled={options.length === 0}
        onChange={(on) => onChange(setPlatoonLeaderEnabled(config, on))}
      />
      {seat !== null && (
        <>
          <SelectField
            label="Platz des Zugführers"
            value={keyOf(seat)}
            onChange={(value) => {
              const option = options.find((candidate) => keyOf(candidate) === value);
              if (option) onChange(setPlatoonLeaderSeat(config, option));
            }}
          >
            {options.map((option, index) => {
              // Trennstrich zwischen den typischen ZF-Plätzen und allen übrigen.
              const previous = options[index - 1];
              const separator = previous?.preferred === true && !option.preferred;
              return (
                <Fragment key={keyOf(option)}>
                  {separator && (
                    <option disabled value="" aria-hidden="true">
                      ────────────────
                    </option>
                  )}
                  <option value={keyOf(option)}>{option.label}</option>
                </Fragment>
              );
            })}
          </SelectField>
          {!zfPresent && (
            <Banner tone="info">
              Heute ist kein ZF anwesend. Der Platz wird dann normal besetzt.
            </Banner>
          )}
        </>
      )}
    </Card>
  );
}

const MODE_OPTIONS = [
  { value: 'vehicles' as const, label: 'Fahrzeuge' },
  { value: 'groups' as const, label: 'Gruppen (Stationen)' },
];

export function ExerciseScreen() {
  const { state, dispatch } = useApp();
  const { config, presentIds } = state.session;
  const setConfig = (next: ExerciseConfig) => dispatch({ type: 'config/set', config: next });

  const active = useMemo(() => activeSelections(config), [config]);
  const required = requiredPersonnel(config);
  const present = presentIds.length;
  const templateId = matchingTemplateId(config);

  const machinists = useMemo(
    () => selectParticipants(state).filter((p) => p.qualifications.has('MA')).length,
    [state],
  );
  const tooManyVehicles = exceedsMachinists(config, machinists);
  const canDraw =
    present > 0 && !tooManyVehicles && (config.mode === 'groups' || active.length > 0);
  const draw = () =>
    dispatch({ type: 'result/set', result: drawAllocation(state, createSecureRandom()) });

  const footer = (
    <>
      <Button
        icon="arrowLeft"
        onClick={() => dispatch({ type: 'session/goto', step: 'attendance' })}
      >
        Zurück
      </Button>
      <FooterGroup>
        <Button variant="primary" size="large" icon="dice" disabled={!canDraw} onClick={draw}>
          Einteilung auslosen
        </Button>
      </FooterGroup>
    </>
  );

  return (
    <ScreenBody footer={footer}>
      <div className={styles.layout}>
        <section className={styles.content} aria-labelledby="exercise-title">
          <div className={styles.titleRow}>
            <h1 id="exercise-title" className={styles.title}>
              Übung einrichten
            </h1>
            <SegmentedControl<ExerciseMode>
              label="Modus"
              options={MODE_OPTIONS}
              value={config.mode}
              onChange={(mode) => setConfig({ ...config, mode })}
            />
          </div>

          {config.mode === 'vehicles' ? (
            <>
              <div className={styles.templates}>
                <span className={styles.templatesLabel}>Vorlage</span>
                {TEMPLATES.map((template) => (
                  <Button
                    key={template.id}
                    className={styles.template}
                    aria-pressed={templateId === template.id}
                    onClick={() => setConfig(applyTemplate(config, template.id))}
                  >
                    {template.label}
                  </Button>
                ))}
                <span className={styles.templateHint}>
                  setzt die Reihenfolge, danach frei änderbar
                </span>
              </div>

              <ol className={styles.vehicles} aria-label="Fahrzeuge nach Priorität">
                {config.vehicles.map((selection, index) => (
                  <VehicleRow
                    key={selection.vehicleId}
                    selection={selection}
                    index={index}
                    count={config.vehicles.length}
                    priority={selection.active ? active.indexOf(selection) + 1 : null}
                    config={config}
                    machinists={machinists}
                    onChange={setConfig}
                  />
                ))}
              </ol>

              {tooManyVehicles && (
                <Banner tone="error">
                  Nur {machinists} {machinists === 1 ? 'Maschinist' : 'Maschinisten'} anwesend, aber{' '}
                  {activeMachinistVehicles(config)} Fahrzeuge ausgewählt. Bitte Fahrzeuge abwählen –
                  vorher kann nicht gelost werden.
                </Banner>
              )}
              {active.length === 0 ? (
                <Banner tone="warning">Bitte mindestens ein Fahrzeug auswählen.</Banner>
              ) : (
                <Banner tone={present < required ? 'warning' : 'info'}>
                  <strong>
                    Bedarf {required}, anwesend {present}.
                  </strong>{' '}
                  {present < required
                    ? 'Fahrzeuge werden nach Priorität besetzt und bei Bedarf verkleinert.'
                    : 'Das Personal reicht für die gewählten Besetzungen, sofern die Qualifikationen passen.'}
                </Banner>
              )}
            </>
          ) : (
            <Card title="Gruppen">
              <SegmentedControl
                label="Anzahl Gruppen"
                options={Array.from({ length: MAX_GROUPS - MIN_GROUPS + 1 }, (_, i) => ({
                  value: MIN_GROUPS + i,
                  label: `${MIN_GROUPS + i} Gruppen`,
                }))}
                value={config.groupCount}
                onChange={(groupCount) => setConfig(setGroupCount(config, groupCount))}
              />
              <p className={styles.groupInfo}>
                {present} Anwesende werden auf {config.groupCount} gleich starke Gruppen verteilt
                (je {Math.floor(present / config.groupCount)}
                {present % config.groupCount > 0
                  ? `–${Math.ceil(present / config.groupCount)}`
                  : ''}{' '}
                Personen). GF, MA, TF und AGT werden möglichst gleichmäßig verteilt, sonst
                entscheidet das Los. Je Gruppe wird eine Führungskraft (GF/ZF) als verantwortlich
                ausgelost.
              </p>
            </Card>
          )}
        </section>

        {config.mode === 'vehicles' && (
          <aside className={styles.aside}>
            <RequirementsCard config={config} onChange={setConfig} />
            <PlatoonLeaderCard config={config} onChange={setConfig} />
            <PreAssignmentsCard config={config} onChange={setConfig} />
          </aside>
        )}
      </div>
    </ScreenBody>
  );
}
