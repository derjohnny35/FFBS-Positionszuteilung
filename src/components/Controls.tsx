import type { ReactNode } from 'react';
import { classNames } from '../lib/classNames';
import styles from './Controls.module.css';
import { Icon } from './Icon';

export interface SwitchProps {
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
  readonly label: string;
  readonly disabled?: boolean;
}

/** Ein/Aus-Schalter (barrierefrei als `role="switch"`). */
export function Switch({ checked, onChange, label, disabled = false }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={styles.switch}
      onClick={() => onChange(!checked)}
    >
      <span className={styles.knob} />
    </button>
  );
}

export interface SwitchRowProps extends SwitchProps {
  readonly hint?: string;
}

/** Schalter mit sichtbarer Beschriftung und optionalem Hinweis. */
export function SwitchRow({ hint, ...props }: SwitchRowProps) {
  return (
    <div className={styles.switchRow}>
      <span className={styles.switchText}>
        <span className={styles.switchLabel}>{props.label}</span>
        {hint && <span className={styles.switchHint}>{hint}</span>}
      </span>
      <Switch {...props} />
    </div>
  );
}

export interface SegmentOption<T extends string | number> {
  readonly value: T;
  readonly label: string;
}

export interface SegmentedControlProps<T extends string | number> {
  readonly label: string;
  readonly options: readonly SegmentOption<T>[];
  readonly value: T;
  readonly onChange: (value: T) => void;
  readonly className?: string;
}

export function SegmentedControl<T extends string | number>({
  label,
  options,
  value,
  onChange,
  className,
}: SegmentedControlProps<T>) {
  return (
    <div role="group" aria-label={label} className={classNames(styles.segmented, className)}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          className={styles.segment}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** `off`: heute nicht tauglich; `added`: heute zusätzlich (z. B. Praxis vor dem Lehrgang). */
export type ChipState = 'normal' | 'off' | 'added';

export function QualificationChip({
  code,
  state = 'normal',
}: {
  readonly code: string;
  readonly state?: ChipState;
}) {
  return (
    <span
      className={classNames(
        styles.chip,
        state === 'off' && styles.chipOff,
        state === 'added' && styles.chipAdded,
      )}
    >
      <span className={styles.chipCode}>{code}</span>
      {state === 'off' && <span>heute nicht</span>}
      {state === 'added' && <span>heute</span>}
    </span>
  );
}

export type BadgeKind = 'fixed' | 'emergency' | 'manual' | 'gap' | 'leader';

export function Badge({
  kind,
  children,
}: {
  readonly kind: BadgeKind;
  readonly children: ReactNode;
}) {
  return <span className={classNames(styles.badge, styles[`badge_${kind}`])}>{children}</span>;
}

export type BannerTone = 'warning' | 'info' | 'error' | 'success';

const BANNER_ICONS = {
  warning: 'warning',
  info: 'info',
  error: 'warning',
  success: 'check',
} as const;

export function Banner({
  tone,
  children,
  action,
}: {
  readonly tone: BannerTone;
  readonly children: ReactNode;
  readonly action?: ReactNode;
}) {
  return (
    <div
      className={classNames(styles.banner, styles[`banner_${tone}`])}
      role={tone === 'error' ? 'alert' : 'status'}
    >
      <Icon name={BANNER_ICONS[tone]} />
      <div className={styles.bannerBody}>{children}</div>
      {action}
    </div>
  );
}

export function Card({
  title,
  children,
  className,
}: {
  readonly title?: string;
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <section className={classNames(styles.card, className)} aria-label={title}>
      {title && <h2 className={styles.cardTitle}>{title}</h2>}
      {children}
    </section>
  );
}
