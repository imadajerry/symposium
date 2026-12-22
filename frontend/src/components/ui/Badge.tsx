import React from 'react';
import classNames from 'classnames';

type Tone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger';

const tones: Record<Tone, string> = {
  neutral: 'bg-surface-muted text-ink-muted',
  brand: 'bg-brand-50 text-brand-700',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
};

export const Badge: React.FC<{ tone?: Tone; className?: string; children: React.ReactNode }> = ({
  tone = 'neutral', className, children,
}) => (
  <span className={classNames('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium', tones[tone], className)}>
    {children}
  </span>
);
