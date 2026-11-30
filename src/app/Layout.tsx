import { Fragment, type ReactNode } from 'react';
import { Icon } from '../components/Icon';
import { classNames } from '../lib/classNames';
import type { Step } from '../state/appState';
import { APP_VERSION } from '../version';
import styles from './Layout.module.css';

const STEPS: readonly { readonly step: Step; readonly label: string }[] = [
  { step: 'attendance', label: 'Anwesenheit' },
  { step: 'exercise', label: 'Übung' },
  { step: 'result', label: 'Einteilung' },
];

export interface StepNavProps {
  readonly current: Step;
  readonly canOpen: (step: Step) => boolean;
  readonly onOpen: (step: Step) => void;
}

export function StepNav({ current, canOpen, onOpen }: StepNavProps) {
  const currentIndex = STEPS.findIndex((entry) => entry.step === current);
  return (
    <nav aria-label="Schritte" className={styles.steps}>
      {STEPS.map(({ step, label }, index) => (
        <Fragment key={step}>
          {index > 0 && <span className={styles.stepLine} aria-hidden="true" />}
          <button
            type="button"
            className={classNames(styles.step, index < currentIndex && styles.stepDone)}
            aria-current={step === current ? 'step' : undefined}
            disabled={!canOpen(step)}
            onClick={() => onOpen(step)}
          >
            <span className={styles.stepNumber}>
              {index < currentIndex ? <Icon name="check" size={12} strokeWidth={3.5} /> : index + 1}
            </span>
            <span className={styles.stepLabel}>{label}</span>
          </button>
        </Fragment>
      ))}
    </nav>
  );
}

export interface AppHeaderProps {
  readonly subtitle: string;
  readonly center?: ReactNode;
  readonly actions?: ReactNode;
  /** Ersetzt das Logo, z. B. durch eine Zurück-Schaltfläche. */
  readonly leading?: ReactNode;
  readonly title?: string;
}

export function AppHeader({
  subtitle,
  center,
  actions,
  leading,
  title = 'Positions-Generator',
}: AppHeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.brand}>
        {leading ?? (
          <span className={styles.logo}>
            <Icon name="shield" />
          </span>
        )}
        <span className={styles.brandText}>
          <span className={styles.appName}>
            {title} <span className={styles.version}>v{APP_VERSION}</span>
          </span>
          <span className={styles.subtitle}>{subtitle}</span>
        </span>
      </div>
      {center}
      <div className={styles.headerActions}>{actions}</div>
    </header>
  );
}

export function HeaderButton({
  label,
  icon,
  onClick,
  showLabel = false,
}: {
  readonly label: string;
  readonly icon: Parameters<typeof Icon>[0]['name'];
  readonly onClick: () => void;
  readonly showLabel?: boolean;
}) {
  return (
    <button
      type="button"
      className={styles.headerButton}
      aria-label={showLabel ? undefined : label}
      onClick={onClick}
    >
      <Icon name={icon} size={22} />
      {showLabel && <span>{label}</span>}
    </button>
  );
}

export function ScreenBody({
  children,
  footer,
}: {
  readonly children: ReactNode;
  readonly footer?: ReactNode;
}) {
  return (
    <>
      <main className={styles.main}>{children}</main>
      {footer && <footer className={styles.footer}>{footer}</footer>}
    </>
  );
}

export function FooterGroup({ children }: { readonly children: ReactNode }) {
  return <div className={styles.footerGroup}>{children}</div>;
}

export function AppFrame({ children }: { readonly children: ReactNode }) {
  return <div className={styles.app}>{children}</div>;
}

export function TopNotice({ children }: { readonly children: ReactNode }) {
  return <div className={styles.notice}>{children}</div>;
}
