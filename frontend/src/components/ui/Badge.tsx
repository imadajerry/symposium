import React from 'react';
import classNames from 'classnames';

type Tone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger';

const tones: Record<Tone, string> = {
  neutral: 'bg-surface-muted text-ink',
  brand: 'bg-sky text-black',
  success: 'bg-mint text-black',
  warning: 'bg-accent text-black',
  danger: 'bg-coral text-black',
};

export const Badge: React.FC<{ tone?: Tone; className?: string; children: React.ReactNode }> = ({
  tone = 'neutral', className, children,
}) => (
  <span className={classNames('inline-flex items-center rounded-full border-ui border-line px-2 py-0.5 text-xs font-semibold', tones[tone], className)}>
    {children}
  </span>
);
