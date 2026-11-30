import { useEffect, useId, useRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { classNames } from '../lib/classNames';
import styles from './Dialog.module.css';
import { Icon, type IconName } from './Icon';

export interface DialogProps {
  readonly title: string;
  readonly children: ReactNode;
  /** Schaltflächen am Ende des Dialogs. */
  readonly actions: ReactNode;
  /** Schließen per Escape-Taste oder Tipp auf den Hintergrund. */
  readonly onClose: () => void;
  readonly icon?: IconName;
  readonly wide?: boolean;
}

/** Modaler Dialog. Der Fokus springt beim Öffnen auf das erste Bedienelement. */
export function Dialog({ title, children, actions, onClose, icon, wide = false }: DialogProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    const focusable = dialog?.querySelector<HTMLElement>(
      'input, select, textarea, button:not([disabled])',
    );
    (focusable ?? dialog)?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div
      className={styles.backdrop}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={classNames(styles.dialog, wide && styles.wide)}
      >
        <div className={styles.header}>
          {icon && (
            <span className={styles.iconBox}>
              <Icon name={icon} size={26} />
            </span>
          )}
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
        </div>
        <div className={styles.body}>{children}</div>
        <div className={styles.actions}>{actions}</div>
      </div>
    </div>
  );
}

export interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  readonly label: string;
}

/** Beschriftetes Eingabefeld für Dialoge. */
export function Field({ label, className, ...input }: FieldProps) {
  return (
    <label className={styles.field}>
      {label}
      <input className={classNames(styles.input, className)} {...input} />
    </label>
  );
}

export function SelectField({
  label,
  value,
  onChange,
  children,
}: {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly children: ReactNode;
}) {
  return (
    <label className={styles.field}>
      {label}
      <select className={styles.input} value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
    </label>
  );
}

export function FieldError({ children }: { readonly children: ReactNode }) {
  return (
    <p className={styles.error} role="alert">
      {children}
    </p>
  );
}
