import React from 'react';
import classNames from 'classnames';

export const ProgressBar: React.FC<{ value: number; tone?: 'ink' | 'brand' | 'success' | 'warning' | 'danger'; className?: string }> = ({
  value, tone = 'ink', className,
}) => {
  const fill = { ink: 'bg-ink', brand: 'bg-sky', success: 'bg-mint', warning: 'bg-accent', danger: 'bg-coral' }[tone];
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className={classNames('h-3 rounded-full border-ui border-line bg-surface overflow-hidden', className)} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className={classNames('h-full border-r-ui border-line', fill)} style={{ width: `${pct}%` }} />
    </div>
  );
};
