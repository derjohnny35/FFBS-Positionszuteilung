import type { ReactNode } from 'react';
import { Badge } from '../../components/Controls';
import type { SlotTone } from '../../domain/vehicles';
import { classNames } from '../../lib/classNames';
import styles from '../ResultScreen.module.css';

/** Farbton eines Platzes: die der Positionen plus Grün für den Zugführer. */
export type SeatTone = SlotTone | 'platoon';

export interface SeatButtonProps {
  readonly short?: string;
  /** Name der Person oder `null` bei einem leeren Platz. */
  readonly name: string | null;
  readonly qualifications: string;
  readonly selected: boolean;
  /** Leerer Zusatzplatz außerhalb der Mindestbesetzung: wird ausgegraut. */
  readonly optional?: boolean;
  /** Dezente farbliche Hervorhebung der Position (nur bei besetzten Plätzen). */
  readonly tone?: SeatTone | null;
  readonly badges: ReactNode;
  readonly accessibleLabel: string;
  readonly onClick: () => void;
}

/** Ein antippbarer Eintrag (Platz auf dem Fahrzeug, Gruppenmitglied, Person ohne Position). */
export function SeatButton({
  short,
  name,
  qualifications,
  selected,
  optional = false,
  tone = null,
  badges,
  accessibleLabel,
  onClick,
}: SeatButtonProps) {
  return (
    <button
      type="button"
      className={classNames(
        styles.seat,
        tone && styles[`tone_${tone}`],
        optional && styles.seatOptional,
      )}
      data-optional={optional || undefined}
      data-tone={tone ?? undefined}
      aria-pressed={selected}
      aria-label={accessibleLabel}
      onClick={onClick}
    >
      {short && <span className={styles.short}>{short}</span>}
      {name === null ? (
        <span className={styles.emptySeat}>nicht besetzt</span>
      ) : (
        <span className={styles.person}>{name}</span>
      )}
      {selected ? <span className={styles.selectedHint}>Ausgewählt</span> : badges}
      {name !== null && <span className={styles.quals}>{qualifications || '–'}</span>}
    </button>
  );
}

export function Legend() {
  return (
    <div className={styles.legend}>
      <span className={styles.legendItem}>
        <Badge kind="fixed">vorab</Badge>fest zugeteilt
      </span>
      <span className={styles.legendItem}>
        <Badge kind="emergency">Notbesetzung</Badge>ohne nötige Qualifikation
      </span>
      <span className={styles.legendItem}>
        <Badge kind="manual">händisch</Badge>getauscht
      </span>
    </div>
  );
}
