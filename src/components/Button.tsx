import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { classNames } from '../lib/classNames';
import styles from './Button.module.css';
import { Icon, type IconName } from './Icon';

export type ButtonVariant = 'primary' | 'secondary' | 'dark' | 'ghost' | 'danger' | 'dashed';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: ButtonVariant;
  readonly size?: 'normal' | 'large';
  readonly icon?: IconName;
  /** Nur ein Icon anzeigen; `aria-label` ist dann Pflicht. */
  readonly iconOnly?: boolean;
  readonly children?: ReactNode;
}

export function Button({
  variant = 'secondary',
  size = 'normal',
  icon,
  iconOnly = false,
  className,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={classNames(
        styles.button,
        styles[variant],
        size === 'large' && styles.large,
        iconOnly && styles.iconOnly,
        className,
      )}
      {...rest}
    >
      {icon && <Icon name={icon} size={size === 'large' ? 20 : 18} strokeWidth={2.2} />}
      {!iconOnly && children}
    </button>
  );
}
