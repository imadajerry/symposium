import React from 'react';
import classNames from 'classnames';
import { Loader2 } from 'lucide-react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: React.ReactNode;
}

const base = 'border-ui border-line shadow-btn active:translate-x-px active:translate-y-px active:shadow-none';
const variants: Record<Variant, string> = {
  primary: `${base} bg-accent text-black hover:brightness-95`,
  secondary: `${base} bg-surface text-ink hover:bg-surface-muted`,
  danger: `${base} bg-coral text-black hover:brightness-95`,
  ghost: 'border-ui border-transparent text-ink-muted hover:bg-surface-muted hover:text-ink',
};
const sizes: Record<Size, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary', size = 'md', loading, icon, className, children, disabled, type = 'button', ...rest
}) => (
  <button
    type={type}
    disabled={disabled || loading}
    className={classNames(
      'inline-flex items-center justify-center rounded-ctl font-semibold transition',
      'disabled:opacity-60 disabled:cursor-not-allowed disabled:shadow-none',
      variants[variant], sizes[size], className,
    )}
    {...rest}
  >
    {loading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : icon}
    {children}
  </button>
);
